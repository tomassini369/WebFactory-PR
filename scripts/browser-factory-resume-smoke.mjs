import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import {installFactoryFixture,fixtureBusiness} from './qa-factory-conversation.mjs'
import {png} from './fixtures/factory-media.mjs'
const base=process.env.QA_BASE||'http://127.0.0.1:5444'
const browser=await (process.env.QA_ENGINE==='webkit'?webkit:chromium).launch(process.env.QA_CHROME?{executablePath:process.env.QA_CHROME}:{})
try{
 const page=await browser.newPage({viewport:{width:1440,height:920},serviceWorkers:'block'})
 page.setDefaultTimeout(17000)
 await page.addInitScript(()=>localStorage.setItem('webfactory-language','en'))
 await page.goto(base+'/templates/mesa-viva?estilo=clasico')
 await page.locator('.wf-food-scene').waitFor()
 assert.equal(await page.locator('.wf-food-scene img').count(),5)
 const proposals=[],orders=[]
 await installFactoryFixture(page,async body=>{
  proposals.push(body)
  return {reply:'Animated menu ready',business:{...fixtureBusiness('Test Kitchen','Restaurant'),slug:'test-kitchen'},
   design:{templateSlug:'mesa-viva',pageStyle:'classic'},features:{cart:true,bookings:false,form:true},
   payments:{methods:{inPerson:true},productPayment:'in_person',bookingPayment:'in_person'},
   policies:{privacy:'Fixture privacy',terms:'Fixture terms',refund:'Fixture return'}}
 })
 await page.route('**/.netlify/functions/factory-photo',route=>route.fulfill({status:401,json:{}}))
 await page.route('**/.netlify/functions/upload-builder-asset',async route=>{
  const data=route.request().postDataBuffer().toString('latin1')
  const id=/name="draftId"\r\n\r\n([a-zA-Z0-9-]+)/.exec(data)?.[1]
  assert.ok(id)
  await route.fulfill({json:{ok:true,assetKey:'drafts/'+id+'/test.png',contentType:'image/png',fileName:'test.png',size:128}})
 })
 await page.route('**/.netlify/functions/request-saas-site',async route=>{
  const order=route.request().postDataJSON()
  orders.push(order)
  await route.fulfill(orders.length===1?{status:409,json:{ok:false,message:'Retry test'}}:
   {json:{ok:true,siteId:'s-test',portalUrl:base+'/client-admin?onboarding=1',publicUrl:base+'/sites/test-kitchen'}})
 })
 await page.route('**/client-admin?onboarding=1',route=>route.fulfill({contentType:'text/html',body:'<h1>Setup</h1>'}))
 await page.goto(base+'/builder')
 const prompt=page.locator('vs-prompt'),input=prompt.locator('textarea')
 await input.fill('Animated restaurant')
 await prompt.locator('input[type=file]').setInputFiles({name:'test.png',mimeType:'image/png',buffer:png})
 await page.locator('.factory-composer small[role=status]').filter({hasText:'Saved'}).waitFor()
 await page.reload()
 await page.waitForFunction(()=>document.querySelector('vs-prompt')?.files?.length===1)
 assert.equal(await input.inputValue(),'Animated restaurant')
 await input.press('Enter')
 await page.getByText('Animated menu ready',{exact:true}).waitFor()
 await page.locator('.wf-motion-controls select').last().selectOption({index:1})
 await page.getByRole('button',{name:'Review and finish'}).click()
 const checks=page.locator('.factory-review .wf-review-check input')
 const accept=async()=>{for(let i=0;i<3;i++)await checks.nth(i).check()}
 const submit=page.getByRole('button',{name:'Create my account',exact:true})
 await accept();await submit.click()
 await page.getByText('Retry test',{exact:true}).waitFor()
 const key=await page.evaluate(()=>sessionStorage.getItem('wf-factory-session-v1'))
 assert.ok(key)
 await page.reload()
 await checks.first().waitFor()
 assert.equal(await checks.first().isChecked(),false)
 await accept();await submit.click()
 await page.waitForURL('**/client-admin?onboarding=1')
 await page.getByRole('heading',{name:'Setup',exact:true}).waitFor()
 assert.equal(orders.length,2)
 assert.equal(orders[0].draftId,orders[1].draftId)
 for(const order of orders){
  assert.deepEqual(order.orderData.business.motionAssetKeys,{burger:'drafts/'+order.draftId+'/test.png'})
  assert.equal(order.orderData.design.templateSlug,'mesa-viva')
  assert.ok(!JSON.stringify(order).includes('blob:'))
 }
 assert.equal(proposals.length,1)
 assert.equal(await page.evaluate(()=>sessionStorage.getItem('wf-factory-session-v1')),null)
 assert.equal(await page.evaluate(id=>new Promise(resolve=>{
  const req=indexedDB.open('wf-factory-session')
  req.onsuccess=()=>{const get=req.result.transaction('drafts').objectStore('drafts').get(id);get.onsuccess=()=>resolve(!!get.result)}
 }),key),false)
 console.log('PASS template, retry, reload, renewed consent, media and cleanup')
}finally{await browser.close()}
