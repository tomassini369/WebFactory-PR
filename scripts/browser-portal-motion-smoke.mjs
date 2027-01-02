// The portal must keep drawing with movement on, as on a phone: opens it again and again, uses the
// menu and a lesson, and counts frames. If it freezes, it repeats without each effect to name the cause.
import './qa-report-error.mjs'
import {commercialCapabilities} from '../netlify/lib/commercial-access.mjs'
import assert from 'node:assert/strict'
import {preview} from 'vite'
import {chromium,webkit} from 'playwright'
import {selectPortalSection,setPortalLanguage} from './qa-workspace-navigation.mjs'
const port=Number(process.env.QA_PORT||5297),engine=process.env.QA_ENGINE||'chromium',isWebKit=engine==='webkit',rounds=Number(process.env.QA_ROUNDS||15)
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}}),origin=`http://127.0.0.1:${port}`
const executablePath=isWebKit?process.env.QA_WEBKIT_PATH:process.env.QA_CHROMIUM_PATH
const launch=()=>(isWebKit?webkit:chromium).launch({...(executablePath?{executablePath}:{}),...(isWebKit?{}:{args:['--no-sandbox']})})
const site={siteId:'motion-qa',slug:'motion-qa',status:'published',revision:1,business:{name:'MOTION QA',nameEn:'MOTION QA',nameEs:'MOTION QA',category:'Retail',locations:[]},design:{primary:'#153324',secondary:'#146b45',style:'Modern'},catalog:[],employees:[],hours:{},paymentRules:{methods:{inPerson:true}},googleCalendar:{},settings:{locale:'en',timezone:'America/Puerto_Rico'}}
const user={id:'motion-qa',email:'motion@example.invalid',user_metadata:{full_name:'Motion QA'},app_metadata:{},mfa:{required:false}}
const effects={
 'the photo entrance':'.g-bg__img{animation:none!important}',
 'frosted glass':'*,*::before,*::after{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}',
 'every animation':'*,*::before,*::after{animation:none!important;transition:none!important}',
}
const within=(promise,time)=>Promise.race([promise,new Promise(resolve=>setTimeout(resolve,time,null))])
/** Frames drawn in two seconds; null when the page does not even answer. */
const frames=page=>within(page.evaluate(()=>new Promise(done=>{let count=0;const next=()=>{count++;requestAnimationFrame(next)};requestAnimationFrame(next);setTimeout(()=>done(count),2000)})).catch(()=>null),12000)
async function open(browser,css=''){
 const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'no-preference',serviceWorkers:'block',...(isWebKit?{hasTouch:true}:{})}),page=await context.newPage();page.setDefaultTimeout(15000)
 await page.addInitScript(css=>{
  localStorage.setItem('webfactory-theme-v3-business','dark');localStorage.setItem('wf-training-voice','off')
  if(!css)return
  const sheet=()=>{const made=new CSSStyleSheet();made.replaceSync(css);return made},attach=Element.prototype.attachShadow
  document.adoptedStyleSheets=[sheet()];Element.prototype.attachShadow=function(options){const root=attach.call(this,options);root.adoptedStyleSheets=[...root.adoptedStyleSheets,sheet()];return root}
 },css)
 await page.route('**/.netlify/functions/**',route=>{
  const url=new URL(route.request().url()),name=url.pathname.split('/').at(-1);let body={ok:true}
  if(name==='portal-session')body={ok:true,user}
  if(name==='client-admin')body=url.searchParams.has('siteId')?{ok:true,site,membership:{role:'owner',permissions:{},capabilities:commercialCapabilities({role:'owner',permissions:{}})},posOperations:{revision:1,profile:'retail',cashierEnabled:true,displayEnabled:true}}:{ok:true,sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name,status:'published'}]}
  if(name==='client-commerce-admin')body={ok:true,orders:[],bookings:[]}
  return route.fulfill({json:body})
 })
 const seen=[],look=async place=>{
  let count=await frames(page);seen.push(place+' '+(count??'no answer'))
  // A cold first paint on a busy runner is slow once and then runs freely; a frozen page stays frozen.
  // So a slow, still answering page is measured again and has to be clearly moving, not just above the minimum.
  if(count!==null&&count<4){const again=await frames(page);seen.push(place+' again '+(again??'no answer'));count=again>=20?again:0}
  if(!(count>=4))throw new Error('The portal stopped drawing: '+seen.join(', '))}
 try{
  await page.goto(origin+'/client-admin');await page.locator('.wf-original-workspace .g-stage').waitFor();await look('home')
  await setPortalLanguage(page,'en');await selectPortalSection(page,'Learn and practice');await look('library')
  await page.locator('[data-training-course="catalog"] button').click();await page.locator('.wf-practice-portal').waitFor();await page.locator('.wf-training-mode').click();await look('lesson')
  await page.locator('.gd-menu-toggle[data-training-current]').click();await page.locator('.gd-navigation[open]').waitFor();await look('menu')
  return ''
 }catch(error){return `${seen.join(', ')} · ${String(error.message).split('\n')[0]}`}finally{await within(context.close().catch(()=>{}),10000)}
}
async function repeat(css){
 const browser=await launch();try{const failures=[];let slow='';for(let round=1;round<=rounds;round++){const began=Date.now(),failure=await open(browser,css);if(failure)failures.push(`round ${round} (${Date.now()-began} ms): ${failure}`);if(failures.length>=3)break;slow=`${Date.now()-began} ms`}return {failures,slow}}finally{await within(browser.close().catch(()=>{}),15000)}
}
try{
 const {failures,slow}=await repeat('')
 if(failures.length){
  const report=[];for(const [name,css] of Object.entries(effects)){const result=await repeat(css);report.push(`without ${name}: ${result.failures.length?result.failures.join(' | '):'never stops'}`)}
  assert.fail(`The portal stopped drawing with movement on. ${failures.join(' | ')}\n${report.join('\n')}`)
 }
 console.log(`PASS the portal keeps drawing with movement on, ${rounds} times`,engine,'last round',slow)
}finally{await new Promise(resolve=>server.httpServer.close(resolve))}
