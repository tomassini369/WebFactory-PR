import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {preview} from 'vite'
const port=Number(process.env.QA_PORT||5378)
const origin=process.env.QA_ORIGIN||'http://127.0.0.1:'+port
const server=process.env.QA_ORIGIN?null:await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const engine=process.env.QA_ENGINE||'chromium'
const browser=await (engine==='webkit'?webkit:chromium).launch({
 ...(engine==='chromium'&&process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:{}),
 ...(process.env.QA_ORIGIN&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})
})
try{
 for(const width of (process.env.QA_WIDTHS||'320,375,390,430,768,1024,1440').split(',').map(Number)){
  const page=await browser.newPage({viewport:{width,height:844},serviceWorkers:'block'})
  page.setDefaultTimeout(12000)
  const errors=[],writes=[]
  let user='a'
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(({width,lang,theme})=>{
   localStorage.setItem('webfactory-language',lang||(width===390?'es':'en'))
   localStorage.setItem('webfactory-theme-v2',theme||(width===320||width===1024?'light':'dark'))
  },{width,lang:process.env.QA_LANG,theme:process.env.QA_THEME})
  await page.route('**/qa-pilot-fixture.mp4',r=>r.fulfill({status:204}));
  await page.route('**/assets/icon-180.png',r=>r.fulfill({path:'assets/icon-180.png'}))
  await page.route('**/.netlify/**',r=>{
   const name=new URL(r.request().url()).pathname.split('/').pop()
   const json=data=>r.fulfill({json:{ok:true,...data}})
   if(name==='portal-session')return json({user:{id:user,email:'qa@example.invalid',roles:[],mfa:{required:false}}})
   if(!['GET','OPTIONS','HEAD'].includes(r.request().method())&&name!=='portal-session'&&!(name==='marketplace-credentials'&&r.request().postDataJSON()?.action==='status'))writes.push(name)
   if(name==='marketplace-profile')return json({profile:{name:'QA',municipality:'',favorites:[],following:[],needsAcceptance:false,restricted:false,revision:1}})
   if(name==='marketplace-ads'){
    if(user==='down')return json({campaigns:[],offer:null,linkedPromotionUnavailable:true})
    if(user==='empty')return json({campaigns:[],offer:null})
    if(user==='c')return json({campaigns:[],linkedPromotion:{id:'pilot',title:'WebFactoryPR Lanzamiento Piloto',municipalities:['San Juan'],media:[{type:'video/mp4',url:'/qa-pilot-fixture.mp4'}],body:'Pilot description'},offer:null})
    const today=new Date(Date.now()-14400000).toISOString().slice(0,10)
    return json({linkedPromotionUnavailable:user==='other-down',linkedPromotion:user==='a'?{id:'pilot',title:'WebFactoryPR Lanzamiento Piloto',municipalities:['San Juan'],media:[{type:'image/png',url:'/assets/icon-180.png'}],body:'Pilot description'}:null,campaigns:[{id:'fixture',title:'Faro Norte',destination:'https://example.com/test',status:'paid',endsAt:Date.now()-1000,days:{[today]:{views:1284,clicks:86,likes:32,saves:17,shares:9}},media:[{type:'image/png',url:'/assets/icon-180.png'}]}],offer:null})
   }
   return json({entries:[],truncated:false,offers:[],conversations:[]})
  })
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('dialog[open],.mk-bottom-nav')].every(el=>el.scrollWidth<=el.clientWidth+1)))
  await page.goto(origin+'/cuenta#mi-perfil',{waitUntil:'domcontentloaded'})
  await page.getByRole('link',{name:/^(Editar cuenta|Edit account)$/}).click();await page.locator('#perfil a[href="#publicidad"]').click()
  await page.locator('.mc-campaign-performance circle').first().waitFor()
  assert.ok(await page.evaluate(()=>Array.from(document.querySelectorAll(".mc-campaign-days>span")).every((day,i)=>{
   const a=day.getBoundingClientRect(),b=document.querySelectorAll(".mc-campaign-performance circle")[i].getBoundingClientRect()
   return Math.abs((a.left+a.right-b.left-b.right)/2)<1
  })))
  await fit()
  assert.equal(await page.locator('.mc-campaign-metrics strong').nth(1).innerText(),'86')
  await page.locator('.mc-campaign-performance select').selectOption('prev')
  assert.equal(await page.locator('.mc-campaign-metrics strong').nth(1).innerText(),'0')
  await page.locator('.mc-campaign-performance select').selectOption('now')
  const metrics=page.locator('.mc-campaign-metrics button')
  for(const [index,value] of [[2,'32'],[3,'17'],[4,'9']]){
   await metrics.nth(index).click()
   assert.equal(await metrics.nth(index).getAttribute('aria-pressed'),'true')
   assert.equal(await metrics.nth(index).locator('strong').innerText(),value)
   assert.ok((await page.locator('.mc-campaign-performance circle title').allTextContents()).some(t=>t.endsWith(' · '+value)))
  }
  await metrics.first().click()
  const pilot=page.getByText('WebFactoryPR Lanzamiento Piloto',{exact:true})
  await pilot.click()
  await page.getByText('Pilot description').waitFor()
  await fit()
  await page.locator('.mc-full .mc-campaign-close').click()
  const expired=page.locator('.mc-campaign-row').filter({hasText:'Faro Norte'})
  await expired.getByRole('button',{name:/Republish|Volver a publicar/}).click()
  const form=page.locator('.mc-campaign-center dialog:not(.mc-full)')
  await form.locator('input[type=url][pattern]').waitFor()
  assert.equal(await form.locator('input[type=url][pattern]').inputValue(),'https://example.com/test')
  await form.locator('.mc-campaign-close').click()
  await page.locator('.mc-campaign-create').click()
  const editor=form
  await editor.locator('input:not([type])').first().fill('Café de Arecibo')
  await editor.locator('input[type=file]').setInputFiles('assets/icon-180.png')
  await editor.getByRole('button',{name:/Usar original|Use original/}).click()
  await fit()
  if(width===390)await page.screenshot({path:'/tmp/ad-form.png'})
  assert.equal(await editor.locator('input[type=checkbox]').count(),0)
  await editor.getByRole('button',{name:/Guardar borrador|Save draft/}).click()
  await page.locator('.mc-campaign-item').getByText('Café de Arecibo',{exact:true}).waitFor()
  await page.reload({waitUntil:'domcontentloaded'})
  await page.locator('.mc-campaign-item').getByText('Café de Arecibo',{exact:true}).waitFor()
  await fit()
  await page.waitForFunction(()=>document.querySelector('button.mc-campaign-item img')?.naturalWidth>0)
  if(width===390||width===320||width===1440)await page.screenshot({path:'/tmp/ad-'+width+'.png'})
  await page.waitForFunction(()=>document.querySelector('button.mc-campaign-item img')?.naturalWidth>0)
  await page.locator('.mc-campaign-row').filter({hasText:'Café de Arecibo'}).getByRole('button',{name:/^Edit(ar)?$/}).click()
  assert.equal(await editor.locator('input:not([type])').first().inputValue(),'Café de Arecibo')
  await editor.locator('input:not([type])').first().fill('Updated')
  await editor.getByRole('button',{name:/Guardar borrador|Save draft/}).click()
  await page.locator('button.mc-campaign-item').getByText('Updated',{exact:true}).waitFor()
  await page.locator('.mc-campaign-line button[aria-expanded]').click()
  await page.locator('.mc-campaign-center>select').selectOption('draft')
  assert.equal(await page.locator('.mc-campaign-item').count(),1)
  user='b'
  await page.reload({waitUntil:'domcontentloaded'})
  await page.locator('.mc-campaign-performance circle').first().waitFor()
  assert.ok(await page.evaluate(()=>Array.from(document.querySelectorAll(".mc-campaign-days>span")).every((day,i)=>{
   const a=day.getBoundingClientRect(),b=document.querySelectorAll(".mc-campaign-performance circle")[i].getBoundingClientRect()
   return Math.abs((a.left+a.right-b.left-b.right)/2)<1
  })))
  assert.equal(await page.getByText('Updated',{exact:true}).count(),0)
  assert.equal(await pilot.count(),0)
  user='c'
  await page.reload({waitUntil:'domcontentloaded'})
  await pilot.waitFor()
  await page.locator('.mc-campaign-create').waitFor()
  await fit()
  assert.equal(await page.locator('.mc-campaign-metrics strong').first().innerText(),'—')
  await pilot.click()
  const video=page.locator('.mc-campaign-center .mp-gallery video')
  await video.waitFor()
  assert.equal(await video.getAttribute('src'),'/qa-pilot-fixture.mp4')
  user='other-down'
  await page.reload({waitUntil:'domcontentloaded'})
  const unavailable=page.getByText(/El anuncio piloto no está disponible por el momento|The pilot ad is temporarily unavailable/)
  await unavailable.waitFor()
  await page.locator('button.mc-campaign-item strong').filter({hasText:'Faro Norte'}).waitFor()
  assert.equal(await page.locator('.mc-campaign-metrics strong').nth(1).innerText(),'86')
  user='down'
  await page.reload({waitUntil:'domcontentloaded'})
  await unavailable.waitFor()
  await page.locator('.mc-campaign-create').waitFor()
  assert.deepEqual(await page.locator('.mc-campaign-metrics strong').allInnerTexts(),Array(5).fill('—'))
  assert.equal(await page.locator('.mc-campaign-empty').count(),0)
  user='empty'
  await page.reload({waitUntil:'domcontentloaded'})
  await page.locator('.mc-campaign-empty').waitFor()
  await page.locator('.mc-campaign-performance select').selectOption('prev')
  await page.locator('.mc-campaign-metrics button').last().click()
  assert.deepEqual(await page.locator('.mc-campaign-metrics strong').allInnerTexts(),Array(5).fill('0'))
  await page.locator('.mc-campaign-line button[aria-expanded]').click()
  assert.deepEqual(await page.locator('.mc-campaign-center>select option').evaluateAll(nodes=>nodes.map(n=>n.value)),['all','paused','draft','published','expired'])
  await page.locator('.mc-campaign-center>select').selectOption('published')
  await page.locator('.mc-campaign-refresh').waitFor()
  await page.locator('.mc-campaign-create').click()
  await editor.waitFor()
  await fit()
  assert.deepEqual(errors,[])
  assert.deepEqual(writes,[])
  console.log('PASS advertising navigation, periods, drafts, filters, account separation',width)
  await page.close()
 }
}finally{await browser.close();await server?.close()}
