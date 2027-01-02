import {middayZone} from './qa-midday-zone.mjs'
import './qa-report-error.mjs'
import {assertLoginProgress} from './qa-login-progress.mjs'
import assert from 'node:assert/strict'
import {preview} from 'vite'
import {chromium,webkit} from 'playwright'
const port=Number(process.env.QA_PORT||5391),engine=process.env.QA_ENGINE==='webkit'?webkit:chromium
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}}),browser=await engine.launch(engine===chromium&&process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
try{
for(const width of (process.env.QA_WIDTHS||'320,375,390,430,768,1024,1440').split(',').map(Number))for(const theme of ['light','dark'])for(const lang of ['es','en']){
 const context=await browser.newContext({timezoneId:middayZone,viewport:{width,height:900},reducedMotion:'no-preference',serviceWorkers:'block'});await context.addInitScript(({theme,lang})=>{for(const area of ['business','platform'])localStorage.setItem('webfactory-theme-v3-'+area,theme);const now=new Date(),hour=now.getHours(),boundary=new Date(now);if(hour>=19)boundary.setDate(boundary.getDate()+1);boundary.setHours(hour>=6&&hour<19?19:6,0,0,0);localStorage.setItem('webfactory-theme-v3-market',theme+':'+boundary.getTime());localStorage.setItem('webfactory-language',lang)},{theme,lang})
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));let release=()=>{},gate,requests=0
 await page.route('**/.netlify/identity/settings',r=>r.fulfill({json:{disable_signup:false,external:{email:true}}}))
 await page.route('**/.netlify/functions/**',async r=>{const name=new URL(r.request().url()).pathname.split('/').pop();if(name==='portal-session')return r.fulfill({json:{ok:true,user:null}});if(name==='portal-login'){requests++;await gate;return r.fulfill({status:requests===1?401:503,json:{ok:false}})}if(name==='portal-recovery')return r.fulfill({json:{ok:true}});if(name==='marketplace-directory')return r.fulfill({json:{ok:true,entries:[],truncated:false}});if(name==='marketplace-ads')return r.fulfill({json:{ok:true,ads:[]}});throw Error('Unexpected request '+name)})
 try{for(const route of ['client-admin','webfactory-admin','cuenta']){
 requests=0;await page.goto(`http://127.0.0.1:${port}/${route}`);const form=page.locator('.wf-login-form:not([inert]):visible');await form.waitFor();assert.equal(await page.locator('html').getAttribute('data-wf-theme'),theme);const email=form.locator('input[type=email]'),password=form.locator('input[type=password]'),button=form.locator(':scope>button');await email.fill('fixture@example.invalid');await password.fill('isolated fixture password');await email.focus();assert.equal(await form.locator('.input-line').count(),0);assert.notEqual(await email.evaluate(e=>getComputedStyle(e).outlineStyle),'none');await page.mouse.move(0,0);await page.evaluate(()=>document.activeElement?.blur());const idleBackground=await button.evaluate(e=>getComputedStyle(e).backgroundColor);const idleInk=await button.evaluate(e=>getComputedStyle(e).color);const market=route==='cuenta';assert.equal(idleBackground,market?'rgb(255, 154, 69)':theme==='dark'?'rgb(250, 250, 250)':'rgb(23, 23, 23)');assert.equal(idleInk,market?'rgb(42, 18, 0)':theme==='dark'?'rgb(24, 24, 24)':'rgb(255, 255, 255)');
 for(const failure of [401,503]){
  if(route==='cuenta'&&failure===503){
   assert.equal(await password.inputValue(),'','A rejected consumer password must be cleared');
   await password.fill('isolated fixture password');
  }
  gate=new Promise(r=>release=r);
  assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).scrollBehavior),'auto','The page must not slide under a press');
  await page.evaluate(()=>{window.qaPress=[];for(const name of ['mousedown','mouseup','click'])addEventListener(name,event=>window.qaPress?.push([name,event.target.tagName,Math.round(event.clientY),scrollY].join(' ')),{capture:true,once:true})});
  let pressed=false;
  await Promise.all([page.waitForRequest(r=>new URL(r.url()).pathname.endsWith('/portal-login')),button.click().then(()=>{pressed=true})]).catch(async error=>{
   // Tells a lost press from an emptied form or a browser that stopped drawing.
   const state=await page.evaluate(async()=>{const form=document.querySelector('.wf-login-form:not([inert])'),started=performance.now();let frames=0;const tick=()=>{frames++;requestAnimationFrame(tick)};requestAnimationFrame(tick);await new Promise(resolve=>setTimeout(resolve,1000));return {press:window.qaPress,frames,elapsed:Math.round(performance.now()-started),visible:document.visibilityState,valid:form?.checkValidity(),filled:[...form?.querySelectorAll('input')||[]].map(input=>input.name+':'+input.value.length),button:form?.querySelector(':scope>button')?.outerHTML.slice(0,200),alerts:[...document.querySelectorAll('[role=alert]')].map(node=>node.textContent)}}).catch(reason=>String(reason));
   throw new Error(`Sign-in was not sent (${route} ${width} ${theme} ${lang}, expecting ${failure}): `+JSON.stringify({pressed,requests,state}),{cause:error});
  });
  assert.equal(await button.getAttribute('aria-busy'),'true');assert(await button.isDisabled());
  assert.equal(await button.evaluate(e=>getComputedStyle(e).backgroundColor),idleBackground);
  assert.equal(await button.evaluate(e=>getComputedStyle(e).color),idleInk);
  await assertLoginProgress(page,button);
  const response=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/portal-login'));release();
  assert.equal((await response).status(),failure);
  await page.locator('[role=alert]').waitFor();
  await form.locator(':scope>button[aria-busy="false"]').waitFor();
  assert.equal(await page.locator('.mk-resend').count(),route==='cuenta'&&failure===401?1:0,'Only a refused consumer sign-in offers the confirmation link');
  assert(await button.isEnabled());assert.equal(await page.locator('.mac-pending,.ca-dashboard,.wfa-dashboard').count(),0);
 }
 assert.equal(requests,2,'No automatic retry of password requests');assert.deepEqual(errors,[]);console.log('PASS shared focus, each portal\'s own busy animation, reduced motion, 401/503 fail closed and retry',route,width,theme,lang)
 }}finally{release();await context.close()}
}
}finally{await browser.close();await server.close()}
