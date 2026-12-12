import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {preview} from 'vite'
const origin=process.env.QA_ORIGIN||'http://127.0.0.1:5378'
const server=process.env.QA_ORIGIN?null:await preview({preview:{host:'127.0.0.1',port:5378,strictPort:true}})
const browser=await chromium.launch({executablePath:process.env.QA_CHROMIUM_PATH})
try{
 for(const width of (process.env.QA_WIDTHS||'320,375,390,430,768,1024,1440').split(',').map(Number)){
  const page=await browser.newPage({viewport:{width,height:844},serviceWorkers:'block'})
  page.setDefaultTimeout(12000)
  const errors=[],writes=[]
  let user='a'
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(width=>{
   localStorage.setItem('webfactory-language',width===390?'es':'en')
   localStorage.setItem('webfactory-theme-v2',width===320||width===1024?'light':'dark')
  },width)
  await page.route('**/assets/icon-180.png',r=>r.fulfill({path:'assets/icon-180.png'}))
  await page.route('**/.netlify/**',r=>{
   const name=new URL(r.request().url()).pathname.split('/').pop()
   const json=data=>r.fulfill({json:{ok:true,...data}})
   if(name==='portal-session')return json({user:{id:user,email:'qa@example.invalid',roles:[],mfa:{required:false}}})
   if(!['GET','OPTIONS','HEAD'].includes(r.request().method())&&name!=='portal-session')writes.push(name)
   if(name==='marketplace-profile')return json({profile:{name:'QA',municipality:'',favorites:[],following:[],needsAcceptance:false,restricted:false,revision:1}})
   if(name==='marketplace-ads'){
    if(user==='empty')return json({campaigns:[],offer:null})
    if(user==='c')return json({campaigns:[],linkedPromotion:{id:'pilot',title:'WebFactoryPR Lanzamiento Piloto',municipalities:['San Juan'],media:[],body:'Pilot description'},offer:null})
    const today=new Date(Date.now()-14400000).toISOString().slice(0,10)
    return json({linkedPromotion:user==='a'?{id:'pilot',title:'WebFactoryPR Lanzamiento Piloto',municipalities:['San Juan'],media:[{type:'image/png',url:'/assets/icon-180.png'}],body:'Pilot description'}:null,campaigns:[{id:'fixture',title:'Faro Norte',status:'paid',endsAt:Date.now()-1000,days:{[today]:{views:1284,clicks:86}},media:[{type:'image/png',url:'/assets/icon-180.png'}]}],offer:null})
   }
   return json({entries:[],truncated:false,offers:[],conversations:[]})
  })
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('dialog[open],.mc-tabs')].every(el=>el.scrollWidth<=el.clientWidth+1)))
  await page.goto(origin+'/cuenta#mi-perfil',{waitUntil:'domcontentloaded'})
  await page.locator('.mc-tabs a[href="#publicidad"]').click()
  await page.locator('.mc-campaign-performance circle').first().waitFor()
  assert.ok(await page.evaluate(()=>Array.from(document.querySelectorAll(".mc-campaign-days>span")).every((day,i)=>{
   const a=day.getBoundingClientRect(),b=document.querySelectorAll(".mc-campaign-performance circle")[i].getBoundingClientRect()
   return Math.abs((a.left+a.right-b.left-b.right)/2)<1
  })))
  await fit()
  assert.equal(await page.locator('.mc-campaign-metrics strong').last().innerText(),'86')
  await page.locator('.mc-campaign-performance select').selectOption('prev')
  assert.equal(await page.locator('.mc-campaign-metrics strong').last().innerText(),'0')
  await page.locator('.mc-campaign-performance select').selectOption('now')
  const pilot=page.getByText('WebFactoryPR Lanzamiento Piloto',{exact:true})
  await pilot.click()
  await page.getByText('Pilot description').waitFor()
  await pilot.click()
  await page.locator('.mc-campaign-create').click()
  const editor=page.locator('.mc-campaign-center dialog')
  await editor.locator('input:not([type])').first().fill('Café de Arecibo')
  await editor.locator('input[type=file]').setInputFiles('assets/icon-180.png')
  await editor.getByRole('button',{name:/Usar original|Use original/}).click()
  await fit()
  if(width===390)await page.screenshot({path:'/tmp/ad-form.png'})
  assert.equal(await editor.locator('input[type=checkbox]').count(),0)
  await editor.getByRole('button',{name:/Guardar borrador|Save draft/}).click()
  await page.locator('button.mc-campaign-item').waitFor()
  await page.reload({waitUntil:'domcontentloaded'})
  await page.locator('button.mc-campaign-item').waitFor()
  await fit()
  await page.waitForFunction(()=>document.querySelector('summary.mc-campaign-item img')?.naturalWidth>0)
  if(width===390||width===320||width===1440)await page.screenshot({path:'/tmp/ad-'+width+'.png'})
  await page.waitForFunction(()=>document.querySelector('button.mc-campaign-item img')?.naturalWidth>0)
  await page.locator('button.mc-campaign-item').click()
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
  assert.equal(await page.locator('button.mc-campaign-item').count(),0)
  assert.equal(await pilot.count(),0)
  user='c'
  await page.reload({waitUntil:'domcontentloaded'})
  await pilot.waitFor()
  await page.locator('.mc-campaign-create').waitFor()
  await fit()
  assert.equal(await page.locator('.mc-campaign-metrics strong').first().innerText(),'—')
  user='empty'
  await page.reload({waitUntil:'domcontentloaded'})
  await page.locator('.mc-campaign-empty').waitFor()
  await page.locator('.mc-campaign-performance select').selectOption('prev')
  await page.locator('.mc-campaign-metrics button').last().click()
  assert.deepEqual(await page.locator('.mc-campaign-metrics strong').allInnerTexts(),['0','0'])
  await page.locator('.mc-campaign-line button[aria-expanded]').click()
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
