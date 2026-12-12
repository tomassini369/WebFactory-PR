import assert from 'node:assert/strict'
import {preview} from 'vite'
import {chromium,webkit} from 'playwright'
const engine=process.env.QA_ENGINE||'chromium',widths=(process.env.QA_WIDTHS||'320,375,390,430,768,1024,1440').split(',').map(Number)
const port=Number(process.env.QA_PORT||5348)
const server=process.env.QA_ORIGIN?null:await preview({preview:{host:'127.0.0.1',port,strictPort:true}}),origin=process.env.QA_ORIGIN||`http://127.0.0.1:${port}`
const launch=engine==='webkit'?(process.env.QA_WEBKIT_PATH?{executablePath:process.env.QA_WEBKIT_PATH}:{}):(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:{})
const browser=await(engine==='webkit'?webkit:chromium).launch({...launch,...(process.env.QA_ORIGIN&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})})
const overflow=async page=>{
 const excess=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
 assert(excess<=1,'No horizontal overflow')
}
try{
 for(const width of widths)for(const theme of ['light','dark'])for(const lang of ['es','en']){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block',...(engine==='webkit'?{hasTouch:true}:{})})
  await context.addInitScript(({lang,theme})=>{if(window.top===window){localStorage.setItem('webfactory-language',lang);localStorage.setItem('webfactory-theme-v2',theme)}},{lang,theme})
  const page=await context.newPage()
  page.setDefaultTimeout(5000)
  const writes=[]
  await page.route('**/.netlify/identity/settings',r=>r.fulfill({json:{disable_signup:false,autoconfirm:false,external:{email:true}}}))
  await page.route('**/.netlify/functions/**',r=>{
   const endpoint=new URL(r.request().url()).pathname.split('/').pop()
   if(r.request().method()==='POST')writes.push(endpoint)
   return r.fulfill({json:{ok:true,user:null}})
  })
  await page.goto(origin+'/cuenta?modo=crear')
  const form=page.locator('.mk-auth-form')
  const field=name=>form.locator('input[name="'+name+'"]')
  const address='consumer@example.invalid'
  for(const [name,value] of Object.entries({name:'QA',surname:'Consumer',email:address,repeatEmail:'other@example.invalid',password:'QA fixture password',repeatPassword:'Different fixture'})){
   await field(name).fill(value)
  }
  for(const input of ['password','repeatPassword']){
   const toggle=form.locator('button[aria-controls="'+await field(input).getAttribute('id')+'"]')
   for(const type of ['text','password']){
    await toggle.click()
    assert.equal(await field(input).getAttribute('type'),type)
   }
  }
  for(const box of await form.getByRole('checkbox').all())await box.check()
  for(const pattern of [/correos|Email addresses/,/contraseñas|Passwords/]){
   await form.locator(':scope > button').click()
   await page.getByRole('alert').filter({hasText:pattern}).waitFor()
   assert(!writes.includes('marketplace-register'))
   await field('repeatEmail').fill(address)
  }
  await overflow(page)
  await page.locator('.mk-auth-links button').first().click()
  assert.equal(await field('password').inputValue(),'')
  await page.locator('a[href="/cuenta?modo=recuperar"]').click()
  await field('email').fill(address)
  assert.equal(await field('password').count(),0)
  await form.getByRole('button').click()
  await page.locator('.mk-auth-card [role=status]').waitFor()
  assert.equal(writes.filter(x=>x==='portal-recovery').length,1)
  await overflow(page)
  await context.close()
  console.log('PASS',width,theme,lang)
 }
}finally{await browser.close();server?.httpServer.close()}
