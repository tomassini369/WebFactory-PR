import assert from 'node:assert/strict'
import {preview} from 'vite'
import {chromium,webkit} from 'playwright'
const port=Number(process.env.QA_PORT||5391),engine=process.env.QA_ENGINE==='webkit'?webkit:chromium
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}}),browser=await engine.launch(engine===chromium&&process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
try{
for(const width of (process.env.QA_WIDTHS||'320,375,390,430,768,1024,1440').split(',').map(Number))for(const theme of ['light','dark'])for(const lang of ['es','en']){
 const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'no-preference',serviceWorkers:'block'});await context.addInitScript(({theme,lang})=>{localStorage.setItem('webfactory-theme-v2',theme);localStorage.setItem('webfactory-language',lang)},{theme,lang})
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));let release=()=>{},gate,requests=0
 await page.route('**/.netlify/identity/settings',r=>r.fulfill({json:{disable_signup:false,external:{email:true}}}))
 await page.route('**/.netlify/functions/**',async r=>{const name=new URL(r.request().url()).pathname.split('/').pop();if(name==='portal-session')return r.fulfill({json:{ok:true,user:null}});if(name==='portal-login'){requests++;await gate;return r.fulfill({status:requests===1?401:503,json:{ok:false}})}if(name==='portal-recovery')return r.fulfill({json:{ok:true}});if(name==='marketplace-directory')return r.fulfill({json:{ok:true,entries:[],truncated:false}});if(name==='marketplace-ads')return r.fulfill({json:{ok:true,ads:[]}});throw Error('Unexpected request '+name)})
 try{for(const route of ['client-admin','webfactory-admin','cuenta']){
 requests=0;await page.goto(`http://127.0.0.1:${port}/${route}`);const form=page.locator('.wf-login-form');await form.waitFor();const email=form.locator('input[type=email]'),password=form.locator('input[type=password]'),button=form.locator(':scope>button');await email.fill('fixture@example.invalid');await password.fill('isolated fixture password');await email.focus();assert.equal(await form.locator('.input-line').count(),0);assert.notEqual(await email.evaluate(e=>getComputedStyle(e).outlineStyle),'none');await page.mouse.move(0,0);await page.evaluate(()=>document.activeElement?.blur());const idleBackground=await button.evaluate(e=>getComputedStyle(e).backgroundColor);assert.equal(idleBackground,'rgb(23, 23, 23)');
 for(const failure of [401,503]){
  gate=new Promise(r=>release=r);
  await Promise.all([page.waitForRequest(r=>new URL(r.url()).pathname.endsWith('/portal-login')),button.click()]);
  const progress=button.getByRole('status');await progress.waitFor();
  assert.equal(await button.getAttribute('aria-busy'),'true');assert(await button.isDisabled());
  assert.equal(await button.evaluate(e=>getComputedStyle(e).backgroundColor),idleBackground);
  assert.equal(await button.evaluate(e=>getComputedStyle(e).color),'rgb(255, 255, 255)');
  assert.equal(await progress.getAttribute('aria-live'),'polite');
  const dot=await progress.evaluate(e=>{const style=getComputedStyle(e,'::before');return {content:style.content,background:style.backgroundColor,shadow:style.boxShadow,animation:style.animationName}});
  assert.equal(dot.content,'""');assert.equal(dot.background,'rgb(255, 255, 255)');
  assert.notEqual(dot.shadow,'none');assert.equal(dot.shadow.split(/,(?![^(]*\))/).length,2,'Two shadows and the dot form the three-dot indicator');
  assert.equal(dot.animation,'wf-three-dots');
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await progress.evaluate(e=>getComputedStyle(e,'::before').animationName),'none');
  await page.emulateMedia({reducedMotion:'no-preference'});
  const response=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/portal-login'));release();
  assert.equal((await response).status(),failure);
  await page.locator('[role=alert]').waitFor();
  await page.waitForFunction(()=>document.querySelector('.wf-login-form>button')?.getAttribute('aria-busy')==='false');
  assert(await button.isEnabled());assert.equal(await page.locator('.mk-account-aside,.ca-dashboard,.wfa-dashboard').count(),0);
 }
 assert.equal(requests,2,'No automatic retry of password requests');assert.deepEqual(errors,[]);console.log('PASS shared focus, monochrome busy animation, reduced motion, 401/503 fail closed and retry',route,width,theme,lang)
 }}finally{release();await context.close()}
}
}finally{await browser.close();await server.close()}
