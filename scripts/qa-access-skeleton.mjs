import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {preview} from 'vite'

const port=5373
const origin=process.env.QA_ORIGIN||'http://127.0.0.1:'+port
const server=process.env.QA_ORIGIN?null:await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const browser=await chromium.launch({executablePath:process.env.QA_CHROMIUM_PATH})
const gate=()=>Promise.withResolvers()
try{
 for(const width of (process.env.QA_WIDTHS||'320,375,390,430,768,1024,1440').split(',').map(Number)){
  const reduced=width===320||width===1024
  const ctx=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',reducedMotion:reduced?'reduce':'no-preference'})
  const page=await ctx.newPage()
  page.setDefaultTimeout(15000)
  const session=gate(),profile=gate(),seen=gate()
  let signedIn=true,checking=false
  await page.addInitScript(width=>{
   localStorage.setItem('webfactory-language',width===390?'es':'en')
   localStorage.setItem('webfactory-theme-v2',width===390?'light':'dark')
   window.flashes=[]
   function frame(){
    if(location.hash==='#mi-perfil'){
     for(const el of document.querySelectorAll('.mk-auth-card,.mk-account-aside,.mk-login,.mk-phone-account,.wf-login-form')){
      if(el.getBoundingClientRect().width&&getComputedStyle(el).visibility==='visible'&&!el.href?.endsWith('#mi-perfil'))window.flashes.push(el.className)
     }
    }
    requestAnimationFrame(frame)
   }
   requestAnimationFrame(frame)
  },width)
  await page.route('**/.netlify/**',async r=>{
   const name=new URL(r.request().url()).pathname.split('/').pop()
   const json=data=>r.fulfill({json:{ok:true,...data}})
   if(name==='portal-session'){
    if(checking)await session.promise
    return json({user:signedIn?{id:'fixture',email:'fixture@example.invalid',roles:[],mfa:{required:false}}:null})
   }
   if(name==='marketplace-profile'){
    if(checking){seen.resolve();await profile.promise}
    return json({profile:{name:'QA',municipality:'',favorites:[],following:[],needsAcceptance:false,restricted:false,revision:1}})
   }
   return json({entries:[],offers:[],conversations:[]})
  })
  try{
   await page.goto(origin+'/',{waitUntil:'domcontentloaded'})
   const link=page.locator('.mk-header a[href="/cuenta#mi-perfil"]:visible').first()
   await link.waitFor()
   checking=true
   await link.click()
   const skeleton=page.locator('.wf-profile-skeleton')
   await skeleton.waitFor()
   const check=async()=>{
    assert.equal(await page.locator('.mk-auth-card,.mk-account-aside').count(),0)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
    const animation=await skeleton.locator('.wf-cover-placeholder').evaluate(e=>getComputedStyle(e).animationName)
    assert.equal(animation,reduced?'none':'wf-access-pulse')
   }
   await check()
   session.resolve()
   await Promise.race([seen.promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('Profile timeout')),15000).unref())])
   await check()
   if(width===390)await page.screenshot({path:'/tmp/profile-loading.png'})
   profile.resolve()
   await page.locator('.mc-profile-summary').waitFor()
   assert.deepEqual(await page.evaluate(()=>window.flashes),[])
   assert.equal(await skeleton.count(),0)
   signedIn=false
   await page.reload({waitUntil:'domcontentloaded'})
   await page.locator('.mk-auth-form input[type=email]').waitFor()
   assert.equal(await skeleton.count(),0)
   console.log('PASS profile return, no login flash, signed-out fallback',width)
  }finally{session.resolve();profile.resolve();await ctx.close()}
 }
}finally{await browser.close();await server?.close()}
