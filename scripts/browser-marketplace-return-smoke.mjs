import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {preview} from 'vite'
import {chromium,webkit} from 'playwright'
const engine=process.env.QA_ENGINE||'chromium',server=process.env.QA_ORIGIN?null:await preview({preview:{host:'127.0.0.1',port:5343,strictPort:true}}),origin=process.env.QA_ORIGIN||'http://127.0.0.1:5343'
const launch=engine==='webkit'?(process.env.QA_WEBKIT_PATH?{executablePath:process.env.QA_WEBKIT_PATH}:{}):(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:{})
const browser=await(engine==='webkit'?webkit:chromium).launch({...launch,...(process.env.QA_ORIGIN&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
// WebKit may expose the DOM before the route's CSS and compositing settle.
// Require the menu to be attached, inert and fully hidden; do not skip the
// visibility assertion or accept a permanently visible menu.
async function verifyClosedDropdown(page,menu,width){
 await menu.waitFor({state:'attached'})
 assert.equal(await menu.getAttribute('inert'),'')
 assert.equal(await menu.getAttribute('aria-hidden'),'true')
 try{
  await page.waitForFunction(()=>{
   const el=document.querySelector('.wf-public-dropdown')
   if(!el)return false
   const s=getComputedStyle(el)
   return s.visibility==='hidden'&&s.opacity==='0'&&s.pointerEvents==='none'
  },null,{timeout:5000})
  await menu.waitFor({state:'hidden',timeout:5000})
 }catch(error){
  const state=await menu.evaluate(el=>{const s=getComputedStyle(el);return {visibility:s.visibility,opacity:s.opacity,pointerEvents:s.pointerEvents,ariaHidden:el.getAttribute('aria-hidden'),inert:el.hasAttribute('inert')}})
  throw new Error(`Closed dropdown did not settle: ${engine} ${width}px ${new URL(page.url()).pathname} ${JSON.stringify(state)}`,{cause:error})
 }
 assert.equal(await menu.isVisible(),false)
}
async function verifyDropdown(page,width){
 if(new URL(page.url()).pathname==='/')await page.locator('.mk-root:not([data-skeleton]) .wf-public-menu > button').waitFor({state:'visible'})
 const trigger=page.locator('.wf-public-menu > button'),menu=page.locator('.wf-public-dropdown')
 await trigger.waitFor({state:'visible'})
 // Returning from the dedicated landing starts a fresh Marketplace document.
 // The intro can expose the header while still making it inert.
 await page.waitForFunction(()=>{const el=document.querySelector('.wf-public-menu > button');return el&&!el.closest('[inert]')})
 assert.equal(await trigger.getAttribute('aria-expanded'),'false')
 await verifyClosedDropdown(page,menu,width)
 assert.equal(await trigger.locator('.wf-menu-burger > span').count(),3)
 assert.ok(await trigger.evaluate(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return s.borderTopWidth==='0px'&&s.backgroundColor==='rgba(0, 0, 0, 0)'&&s.boxShadow==='none'&&r.width>=44&&r.height>=44}),'Shared borderless menu trigger')
 if(width===390)await page.emulateMedia({reducedMotion:'no-preference'})
 await trigger.press('Enter')
 await menu.waitFor({state:'visible'})
 await page.waitForFunction(()=>{const menu=document.querySelector('.wf-public-dropdown');return menu&&getComputedStyle(menu).opacity==='1'})
 await page.waitForFunction(()=>{const first=document.querySelector('.wf-menu-burger > span');return first&&Math.abs(new DOMMatrix(getComputedStyle(first).transform).b-Math.SQRT1_2)<.01})
 assert.equal(await menu.getAttribute('inert'),null)
 // WebKit can report the panel's transformed bounds before layout settles.
 await page.evaluate(()=>document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))))
 const bounds=await menu.evaluate(el=>{
  const r=el.getBoundingClientRect()
  return {left:r.left,right:r.right,viewport:innerWidth,scroll:el.scrollWidth,client:el.clientWidth}
 })
 assert.ok(bounds.left>=0&&bounds.right<=bounds.viewport+1&&bounds.scroll<=bounds.client+1,
  'Shared dropdown fits viewport '+engine+' '+new URL(page.url()).pathname+' '+JSON.stringify(bounds))
 const language=menu.locator('.wf-menu-language')
 assert.ok(await language.evaluate(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el,'::after');return r.width===76&&r.height>=44&&r.height-parseFloat(s.top)-parseFloat(s.bottom)===36}),'Compact language track')
 await language.click()
 await page.waitForFunction(()=>document.documentElement.lang==='en')
 await language.click()
 await page.waitForFunction(()=>document.documentElement.lang==='es')
 await page.keyboard.press('Escape')
 await page.locator('.wf-public-menu > button[aria-expanded=false]').waitFor({state:'attached'})
 assert.equal(await trigger.getAttribute('aria-expanded'),'false')
 await verifyClosedDropdown(page,menu,width)
 assert.ok(await trigger.evaluate(el=>document.activeElement===el),'Focus returns to trigger')
 await page.emulateMedia({reducedMotion:'reduce'})
}
try{for(const width of (process.env.QA_WIDTHS||'320,375,390,430,768,1024,1440').split(',').map(Number)){
 const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'});await context.addInitScript(()=>{if(window.top===window)localStorage.setItem('webfactory-language','es')});const page=await context.newPage();
 await page.route('**/.netlify/functions/**',r=>r.fulfill({json:{ok:true,user:null,entries:[],truncated:false}}));
 // The Builder returns to its parent page, /crear; /crear returns to the Marketplace.
 for(const [path,parent] of [['/crear','/'],['/builder','/crear']]){await page.goto(origin+path,{waitUntil:'domcontentloaded'});await verifyDropdown(page,width);const trigger=page.locator('.wf-public-menu > button');await trigger.waitFor();assert.equal(await trigger.getAttribute('aria-expanded'),'false');await trigger.click();const icon=page.locator(`.wf-public-dropdown a[href="${parent}"]`);await icon.waitFor();if(path==='/builder'){const readBy=Date.now()+5000;let label=await icon.innerText();while(!label&&Date.now()<readBy){await new Promise(resolve=>setTimeout(resolve,50));label=await icon.innerText()}assert.equal(label,'Volver a la página','The opened menu shows its return label');assert.equal(await icon.locator('svg').count(),1)}assert(await icon.isVisible());assert.equal(await icon.getAttribute('href'),parent);const size=()=>icon.evaluate(e=>{const {width,height}=e.getBoundingClientRect();return {width,height}});const deadline=Date.now()+5000;let box=await size();while((box.width<44||box.height<44)&&Date.now()<deadline){await new Promise(resolve=>setTimeout(resolve,50));box=await size()}assert(box.width>=44&&box.height>=44,`Marketplace return ${path} at ${width}px is ${box.width}×${box.height}px (minimum 44×44)`);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No page overflow at '+width+' '+path);await icon.click();await page.locator(parent==='/'?'.mk-root':'.wf-h-header').waitFor();assert.equal(new URL(page.url()).pathname.replace(/(.)\/$/,'$1'),parent);await verifyDropdown(page,width)}
 console.log('PASS Marketplace header navigation, original landing and creation menu',width,engine);await context.close()
}}finally{await browser.close();if(server)await new Promise(resolve=>server.httpServer.close(resolve))}
