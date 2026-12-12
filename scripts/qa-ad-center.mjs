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
    const today=new Date(Date.now()-14400000).toISOString().slice(0,10)
    return json({campaigns:[{id:'fixture',title:'Faro Norte',status:'paid',endsAt:Date.now()-1000,days:{[today]:{views:1284,clicks:86}},media:[{type:'image/png',url:'/assets/icon-180.png'}]}],offer:null})
   }
   return json({entries:[],truncated:false,offers:[],conversations:[]})
  })
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('dialog[open],.mc-tabs')].every(el=>el.scrollWidth<=el.clientWidth+1)))
  await page.goto(origin+'/cuenta#mi-perfil',{waitUntil:'domcontentloaded'})
  await page.locator('.mc-tabs a[href="#publicidad"]').click()
  await page.locator('.ad-performance').waitFor()
  assert.ok(await page.evaluate(()=>Array.from(document.querySelectorAll(".ad-days>span")).every((day,i)=>{
   const a=day.getBoundingClientRect(),b=document.querySelectorAll(".ad-performance circle")[i].getBoundingClientRect()
   return Math.abs((a.left+a.right-b.left-b.right)/2)<1
  })))
  await fit()
  assert.equal(await page.locator('.ad-metrics strong').last().innerText(),'86')
  await page.locator('.ad-performance select').selectOption('prev')
  assert.equal(await page.locator('.ad-metrics strong').last().innerText(),'0')
  await page.locator('.ad-performance select').selectOption('now')
  await page.locator('.ad-create').click()
  const editor=page.locator('.ad-center dialog')
  await editor.locator('input:not([type])').first().fill('Café de Arecibo')
  await editor.locator('input[type=file]').setInputFiles('assets/icon-180.png')
  await editor.getByRole('button',{name:/Usar original|Use original/}).click()
  await fit()
  if(width===390)await page.screenshot({path:'/tmp/ad-form.png'})
  assert.equal(await editor.locator('input[type=checkbox]').count(),0)
  await editor.getByRole('button',{name:/Guardar borrador|Save draft/}).click()
  await page.locator('button.ad-item').waitFor()
  await page.reload({waitUntil:'domcontentloaded'})
  await page.locator('button.ad-item').waitFor()
  await fit()
  await page.waitForFunction(()=>document.querySelector('summary.ad-item img')?.naturalWidth>0)
  if(width===390||width===320||width===1440)await page.screenshot({path:'/tmp/ad-'+width+'.png'})
  await page.waitForFunction(()=>document.querySelector('button.ad-item img')?.naturalWidth>0)
  await page.locator('button.ad-item').click()
  assert.equal(await editor.locator('input:not([type])').first().inputValue(),'Café de Arecibo')
  await editor.locator('input:not([type])').first().fill('Updated')
  await editor.getByRole('button',{name:/Guardar borrador|Save draft/}).click()
  await page.getByText('Updated',{exact:true}).waitFor()
  await page.locator('.ad-line button[aria-expanded]').click()
  await page.locator('.ad-center>select').selectOption('draft')
  assert.equal(await page.locator('.ad-item').count(),1)
  user='b'
  await page.reload({waitUntil:'domcontentloaded'})
  await page.locator('.ad-performance').waitFor()
  assert.ok(await page.evaluate(()=>Array.from(document.querySelectorAll(".ad-days>span")).every((day,i)=>{
   const a=day.getBoundingClientRect(),b=document.querySelectorAll(".ad-performance circle")[i].getBoundingClientRect()
   return Math.abs((a.left+a.right-b.left-b.right)/2)<1
  })))
  assert.equal(await page.locator('button.ad-item').count(),0)
  assert.deepEqual(errors,[])
  assert.deepEqual(writes,[])
  console.log('PASS advertising navigation, periods, drafts, filters, account separation',width)
  await page.close()
 }
}finally{await browser.close();await server?.close()}
