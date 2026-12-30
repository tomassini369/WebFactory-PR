import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {preview,createServer} from 'vite'
import sharp from 'sharp'
import {chromium,webkit} from 'playwright'
import {createPortalProfileHandler} from '../netlify/functions/portal-profile.mjs'
import {createDashboardAppearanceHandler} from '../netlify/functions/dashboard-appearance.mjs'
import {siteRoleCapabilities} from '../netlify/lib/client-auth.mjs'
import {selectPortalSection,setPortalLanguage} from './qa-workspace-navigation.mjs'
const port=Number(process.env.QA_PORT||5356),origin=process.env.QA_ORIGIN||`http://127.0.0.1:${port}`
const server=process.env.QA_DEV==='1'?await createServer({server:{host:'127.0.0.1',port,strictPort:true}}):await preview({preview:{host:'127.0.0.1',port,strictPort:true}});if(process.env.QA_DEV==='1')await server.listen()
const isWebKit=process.env.QA_ENGINE==='webkit';const launchBrowser=()=> (isWebKit?webkit:chromium).launch(isWebKit?(process.env.QA_WEBKIT_PATH?{executablePath:process.env.QA_WEBKIT_PATH}:{}):{...(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH}:{}),args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']})
let browser=await launchBrowser()
const output='/tmp/portal-profile-qa';await mkdir(output,{recursive:true})
const user={id:'glassy-user',email:'glassy@example.invalid',user_metadata:{},app_metadata:{roles:['admin']},mfa:{required:false}}
const site={siteId:'glassy-site',slug:'glassy-site',status:'published',revision:1,business:{name:'Glassy fixture · QA',category:'Barber',email:'fixture@example.invalid'},design:{primary:'#0B1529',secondary:'#3C86F6',style:'Modern'},catalog:[],employees:[],hours:{},members:[],settings:{locale:'en',timezone:'America/Puerto_Rico',currency:'USD'},paymentRules:{},googleCalendar:{},features:{},servicePlan:{code:'complimentary',billingModel:'complimentary'}}
const admin={generatedAt:new Date().toISOString(),administrator:{name:'Isolated admin QA',email:user.email},summary:{clients:0,publishedSites:0,connectedStripe:0,blockers:0},capacity:{level:'healthy',safeClientCapacity:20,activeClients:0,estimatedOpenings:20,utilizationPercent:0,model:'Isolated fixture'},integrations:{configured:0,total:0,configuration:[]},operations:{transactionStatuses:{},pendingTransactions:[],stripeWebhookEvents:0,clientWebhookEvents:0},clients:[],subscriptionBilling:{missing:[],ready:false},resources:{netlify:{plan:'QA',utilizationPercent:null,dashboardUrl:'/',source:'Fixture'},storage:{},runtime:{}}}
let role='owner';const records=new Map(),versions=new Map();const storage={get:async k=>structuredClone(records.get(k)||null),getWithMetadata:async k=>records.has(k)?{data:structuredClone(records.get(k)),etag:String(versions.get(k))}:null,getMetadata:async k=>records.has(k)?{etag:String(versions.get(k))}:null,setJSON:async(k,v,o)=>{if(o.onlyIfNew&&records.has(k)||o.onlyIfMatch&&o.onlyIfMatch!==String(versions.get(k)))return {modified:false};records.set(k,structuredClone(v));versions.set(k,(versions.get(k)||0)+1);return {modified:true}}}
const appearance=createDashboardAppearanceHandler({store:()=>storage,siteAccess:async()=>({user}),platformAccess:async()=>user})
const profileHandler=createPortalProfileHandler({store:()=>storage,siteAccess:async()=>({user}),platformAccess:async()=>user})
async function intercept(page,profileState={}){await page.route('**/.netlify/functions/**',async route=>{const req=route.request(),url=new URL(req.url()),name=url.pathname.split('/').at(-1)
 if(['dashboard-appearance','portal-profile'].includes(name)){
  const response=await (name==='portal-profile'?profileHandler:appearance)(new Request(req.url(),{method:req.method(),headers:await req.allHeaders(),...(!['GET','HEAD'].includes(req.method())?{body:req.postDataBuffer()}: {})}))
  const result={status:response.status,headers:{...Object.fromEntries(response.headers),etag:'W/"cdn-rewritten-validator"'},body:Buffer.from(await response.arrayBuffer())}
  if(name==='portal-profile'&&req.method()==='GET'&&!url.searchParams.has('asset')&&result.status===200){
   if(profileState.replay&&!profileState.replayed){profileState.replayed=true;return route.fulfill(profileState.replay)}
   profileState.snapshot=result
  }
  return route.fulfill(result)
 }
 if(name==='client-customer-display')return route.fulfill({json:{ok:true,paired:false,sequence:0}});
 if(name==='marketplace-credentials'){
  assert.equal(req.method(),'POST')
  assert.deepEqual(req.postDataJSON(),{action:'status'},'Profile checks cannot change credentials')
  return route.fulfill({json:{ok:true,verified:true}})
 }
 if(req.method()!=='GET'&&name!=='portal-session')throw Error('Unexpected operational mutation '+name)
 let data={ok:true,records:[],customers:[],receipts:[],movements:[],adjustments:[],analytics:{},offers:[],campaigns:[],claims:[],cases:[],reviews:[]}
 if(name==='portal-session')data={ok:true,user}
 if(name==='client-admin')data=url.searchParams.has('siteId')?{ok:true,site,membership:{role,capabilities:siteRoleCapabilities(role)},posOperations:{cashierEnabled:true,displayEnabled:true,profile:'auto',revision:0}}:{ok:true,sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name,status:'published'}]}
 if(name==='client-commerce-admin')data={ok:true,orders:[{transactionId:'qa-paid',kind:'order',amountTotal:5500,paymentStatus:'paid',status:'confirmed',createdAt:new Date().toISOString(),customer:{name:'Isolated fixture'}}],bookings:[]}
 if(name==='webfactory-admin-overview')data={ok:true,...admin}
 if(name==='webfactory-admin-revenue')data={ok:true,revenue:{available:false,reason:'temporarily_unavailable'}}
 if(name==='client-inventory-health')data={ok:true,checkedAt:new Date().toISOString(),heldCount:0,reviewCount:0,hiddenReviewCount:0,reservations:[],journal:{operationCount:0,reservationCount:0,bytes:0,nearCapacity:false,atCapacity:false},pos:{pointerCount:0,cleanupEligibleCount:0,reviewCount:0,hiddenCount:0,rows:[]}}
 return route.fulfill({json:data})
})}
const noOverflow=async(page)=>{const info=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,offenders:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1&&e.getBoundingClientRect().width>0).slice(0,12).map(e=>({tag:e.tagName,cls:e.className,right:e.getBoundingClientRect().right,width:e.getBoundingClientRect().width}))}));if(info.scroll>info.width+1){console.error('OVERFLOW',JSON.stringify(info));await page.screenshot({path:output+'/overflow.png',fullPage:true})}assert(info.scroll<=info.width+1,'No page overflow')}

const stripe=async color=>sharp({create:{width:400,height:600,channels:3,background:color}}).png().toBuffer();
const photo=await sharp({create:{width:1200,height:600,channels:3,background:'#ff0000'}}).composite([{input:await stripe('#00ff00'),left:400,top:0},{input:await stripe('#0000ff'),left:800,top:0}]).png().toBuffer();
const section=async(page,es,name)=>page.locator('.gd-profile-sections').getByRole('button',{name,exact:true}).click();
const openProfile=async(page,es)=>{await page.locator('.gd-root').waitFor();await selectPortalSection(page,es?'Mi perfil':'My profile')};
const profileWrite=(page,method)=>page.waitForResponse(r=>r.url().includes('/portal-profile')&&r.request().method()===method);
try{
 for(const width of (process.env.QA_WIDTHS||'320,375,390,430,768,1024,1440').split(',').map(Number))for(const theme of ['light','dark'])for(const lang of ['es','en']){
  user.id=`profile-${width}-${theme}-${lang}`;records.clear();versions.clear();role='owner';
  const es=lang==='es',context=await browser.newContext({viewport:{width,height:850},reducedMotion:'reduce',serviceWorkers:'block'}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(({lang,theme})=>{localStorage.setItem('webfactory-language',lang);for(const area of ['business','platform'])localStorage.setItem('webfactory-theme-v3-'+area,theme)},{lang,theme});await intercept(page);
  for(const path of ['/client-admin','/webfactory-admin']){
   await page.goto(origin+path);await page.locator('.gd-root').waitFor();await openProfile(page,es);await page.locator('.gd-profile-editor input[type=file]').waitFor();await page.waitForFunction(()=>document.querySelector('.gd-profile-editor fieldset')?.disabled===false);
   const name=page.getByRole('textbox',{name:es?'Nombre':'Name',exact:true});await name.fill('Personal QA');await page.getByRole('textbox',{name:es?'Teléfono personal':'Personal phone',exact:true}).fill('787-555-0101');let write=profileWrite(page,'PUT');await page.getByRole('button',{name:es?'Guardar perfil':'Save profile',exact:true}).click();assert.equal((await write).status(),200);
   assert.equal(await page.locator('.gd-account,.gd-topbar .gd-profile-avatar,.gd-topbar .gd-account-image,.g-topbar .g-avatar').count(),0,'No duplicate header avatar');
   const focused=width===390&&theme==='light'&&lang==='es'&&path==='/client-admin';
   if(focused){const before=[...records.entries()].find(([key])=>key.startsWith('profiles/'))[1].revision;await page.locator('.gd-profile-editor input[type=file]').setInputFiles({name:'photo.png',mimeType:'image/png',buffer:photo});await page.locator('.gd-photo-crop').getByRole('button',{name:'Cancelar',exact:true}).click();await page.locator('.gd-photo-crop').waitFor({state:'detached'});assert.equal([...records.entries()].find(([key])=>key.startsWith('profiles/'))[1].revision,before,'Cancel does not write a photo')}
   await page.locator('.gd-profile-editor input[type=file]').setInputFiles({name:'photo.png',mimeType:'image/png',buffer:photo});await page.locator('.gd-crop-viewport img').waitFor();
// The enclosing fieldset disables these inputs until the source image loads.
// input.disabled alone ignores inherited disabled state in WebKit.
   await page.locator('.gd-photo-crop input[type=range]:enabled').first().waitFor({state:'visible'});
   if(focused){await page.locator('.gd-crop-viewport').scrollIntoViewIfNeeded();const b=await page.locator('.gd-crop-viewport').boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2+25,b.y+b.height/2,{steps:4});await page.mouse.up();assert(Number(await page.getByRole('slider',{name:'Horizontal',exact:true}).inputValue())<50,'Dragging moves the framing')}
   for(const name of [es?'Acercamiento':'Zoom','Horizontal']){
     const control=page.getByRole('slider',{name,exact:true});
     await control.press('End');
     assert.equal(await control.inputValue(),await control.getAttribute('max'),name+' reached its maximum before saving');
   }
   if(focused){await page.route('**/.netlify/functions/portal-profile*',async route=>route.request().method()==='POST'?route.fulfill({status:503,json:{ok:false}}):route.fallback(),{times:1});write=profileWrite(page,'POST');await page.getByRole('button',{name:'Guardar foto',exact:true}).click();assert.equal((await write).status(),503);assert(await page.locator('.gd-photo-crop').isVisible());assert(![...records.entries()].find(([key])=>key.startsWith('profiles/'))[1].image,'A failed upload preserves the saved photo')}
   write=profileWrite(page,'POST');await page.getByRole('button',{name:es?'Guardar foto':'Save photo',exact:true}).click();assert.equal((await write).status(),200);await page.locator('.gd-photo-crop').waitFor({state:'detached'});await page.locator('.gd-profile-editor .gd-profile-avatar img').waitFor();assert(await page.locator('.gd-profile-editor .gd-profile-avatar img').evaluate(i=>i.complete&&i.naturalWidth>0));
   const record=[...records.entries()].find(([key])=>key.startsWith('profiles/'))[1],pixel=await sharp(Buffer.from(record.image,'base64')).resize(1,1).removeAlpha().raw().toBuffer();assert(pixel[0]<10&&pixel[1]<10&&pixel[2]>240,'Saved crop matches the blue area selected in the preview');
   if(path==='/client-admin'){await selectPortalSection(page,es?'Resumen':'Overview');assert.equal(await page.locator('.pc__id h2').innerText(),'Personal QA','The ZIP home card shows the saved personal name, not the business name');assert.equal(await page.locator('.pc__id p').innerText(),es?'Dueño':'Owner')}
   await page.reload();
   if(path==='/client-admin'){const card=page.locator('.pc__top'),avatar=card.locator('.pc__avatar');await avatar.locator('img').waitFor();await avatar.locator('img').evaluate(img=>img.decode());const frame=await avatar.evaluate(el=>{const r=el.getBoundingClientRect();return {width:r.width,height:r.height,radius:getComputedStyle(el.querySelector('img')).borderRadius,fit:getComputedStyle(el.querySelector('img')).objectFit}});assert(Math.abs(frame.width-frame.height)<1&&frame.width>=44,'The home card photo remains square before the round crop');assert.equal(frame.radius,'50%');assert.equal(frame.fit,'cover');await card.getByRole('button',{name:es?'Mi perfil':'My profile',exact:true}).click()}else await openProfile(page,es);await page.waitForFunction(()=>document.querySelector('.gd-profile-editor fieldset')?.disabled===false);assert.equal(await name.inputValue(),'Personal QA');await page.locator('.gd-profile-editor .gd-profile-avatar img').waitFor();const frame=await page.locator('.gd-profile-editor .gd-profile-avatar').evaluate(el=>{const r=el.getBoundingClientRect(),css=getComputedStyle(el);return {width:r.width,height:r.height,cssWidth:css.width,cssHeight:css.height,radius:css.borderRadius,overflow:css.overflow}});assert(Math.abs(parseFloat(frame.cssWidth)-80)<0.5&&Math.abs(parseFloat(frame.cssHeight)-80)<0.5,'Editor avatar keeps its 80px design size before zoom');assert(Math.abs(frame.width-frame.height)<1&&frame.width>=44,'Workspace zoom keeps the profile editor photo square and readable');assert.equal(frame.radius,'50%');assert.equal(frame.overflow,'hidden');assert(await page.getByRole('textbox',{name:es?'Correo de acceso':'Sign-in email',exact:true}).getAttribute('readonly')!==null);
   if(focused){const before=[...records.entries()].find(([key])=>key.startsWith('profiles/'))[1].revision;await page.getByRole('button',{name:'Ajustar encuadre',exact:true}).click();await page.locator('.gd-photo-crop').waitFor();await page.locator('.gd-photo-crop').getByRole('button',{name:'Cancelar',exact:true}).click();assert.equal([...records.entries()].find(([key])=>key.startsWith('profiles/'))[1].revision,before)}
   await noOverflow(page);if(width===390)await page.screenshot({path:output+'/'+path.slice(1)+'-'+theme+'-'+lang+'.png',fullPage:true});
   await section(page,es,es?'Mi acceso':'My access');assert.equal(await page.locator('.gd-personal-profile select').count(),0);assert.match(await page.locator('.gd-personal-profile').innerText(),path==='/client-admin'?/Dueño|Owner/:/Administración de plataforma|Platform administration/);if(path==='/client-admin')assert.match(await page.locator('.gd-personal-profile').innerText(),/Glassy fixture/);
   await section(page,es,es?'Seguridad':'Security');await page.locator('#password-security-title').waitFor();assert.equal(await page.locator('#password-security-title').count(),1);
   if(path==='/client-admin')await selectPortalSection(page,es?'Personalización':'Personalization');else await section(page,es,es?'Preferencias':'Preferences');await page.locator('.gd-appearance').waitFor();assert.equal(await page.locator('.gd-appearance').count(),1);assert.equal(await page.getByRole('combobox',{name:es?'Idioma':'Language',exact:true}).inputValue(),lang);assert.equal(await page.getByRole('combobox',{name:path==='/client-admin'?(es?'Modo de apariencia':'Appearance mode'):(es?'Tema':'Theme'),exact:true}).inputValue(),theme);
   if(path==='/client-admin')await openProfile(page,es);await section(page,es,es?'Datos personales':'Personal details');write=profileWrite(page,'DELETE');await page.getByRole('button',{name:es?'Eliminar foto':'Remove photo',exact:true}).click();assert.equal((await write).status(),200);await page.waitForFunction(()=>!document.querySelector('.gd-profile-editor .gd-profile-avatar img'));assert.equal(await name.inputValue(),'Personal QA');
  }
  assert.deepEqual(errors,[]);await context.close();console.log(`PASS personal profile upload/reload/remove, own access, canonical preferences/security ${width} ${theme} ${lang}`);
 }
 // Keep the employee session independent of the owner/admin viewport matrix.
 await browser.close();
 browser=await launchBrowser();
 user.id='profile-errors';records.clear();versions.clear();role='employee';
 const context=await browser.newContext({viewport:{width:390,height:850},reducedMotion:'reduce',serviceWorkers:'block'}),page=await context.newPage();await page.addInitScript(()=>localStorage.setItem('webfactory-language','es'));const firstState={};await intercept(page,firstState);
 await page.goto(origin+'/client-admin');await openProfile(page,true);await page.waitForFunction(()=>document.querySelector('.gd-profile-editor input[autocomplete=name]')?.matches(':enabled')===true);
 const name=page.getByRole('textbox',{name:'Nombre',exact:true});await name.fill('Empleado personal');let write=profileWrite(page,'PUT');await page.getByRole('button',{name:'Guardar perfil',exact:true}).click();assert.equal((await write).status(),200);
 await section(page,true,'Mi acceso');assert.match(await page.locator('.gd-personal-profile').innerText(),/Empleado/);await selectPortalSection(page,'Personalización');
 write=profileWrite(page,'PUT');await page.getByRole('combobox',{name:'Idioma',exact:true}).selectOption('en');assert.equal((await write).status(),200);
 write=profileWrite(page,'PUT');await setPortalLanguage(page,'es');assert.equal((await write).status(),200);
 const nextTheme=await page.getByRole('combobox',{name:'Modo de apariencia',exact:true}).inputValue()==='dark'?'light':'dark';write=profileWrite(page,'PUT');await page.getByRole('combobox',{name:'Modo de apariencia',exact:true}).selectOption(nextTheme);assert.equal((await write).status(),200);
 await page.reload();await page.locator('.gd-root').waitFor();await selectPortalSection(page,'Personalización');assert.equal(await page.getByRole('combobox',{name:'Idioma',exact:true}).inputValue(),'es');assert.equal(await page.getByRole('combobox',{name:'Modo de apariencia',exact:true}).inputValue(),nextTheme);await openProfile(page,true);
 const personal=page.locator('.gd-profile-sections').getByRole('button',{name:'Datos personales',exact:true});
 await personal.waitFor();
 if(await personal.getAttribute('aria-current')!=='page')await personal.click();
 await page.waitForFunction(()=>document.querySelector('.gd-profile-editor input[autocomplete=name]')?.matches(':enabled')===true);
 assert.equal(await personal.getAttribute('aria-current'),'page');
 // Replay the genuine snapshot already loaded by a stale editor without
 // depending on which of two foreground windows a headless engine keeps visible.
 assert(firstState.snapshot,'First editor loaded a profile snapshot');const stale={replay:firstState.snapshot};
 await name.fill('Nombre actualizado');write=profileWrite(page,'PUT');await page.getByRole('button',{name:'Guardar perfil',exact:true}).click();assert.equal((await write).status(),200);
 // Keep the stale editor independent of the first window's lifecycle.
 const secondBrowser=await launchBrowser();
 try{
  const second=await secondBrowser.newPage({viewport:{width:390,height:850},reducedMotion:'reduce',serviceWorkers:'block'});await second.bringToFront();await second.addInitScript(()=>localStorage.setItem('webfactory-language','es'));await intercept(second,stale);await second.goto(origin+'/client-admin');await openProfile(second,true);await second.waitForFunction(()=>document.querySelector('.gd-profile-editor input[autocomplete=name]')?.matches(':enabled')===true);
  const staleName=second.getByRole('textbox',{name:'Nombre',exact:true});assert(stale.replayed,'Second editor loaded the older response');assert.equal(await staleName.inputValue(),'Empleado personal');
  await staleName.fill('Nombre obsoleto');write=profileWrite(second,'PUT');await second.getByRole('button',{name:'Guardar perfil',exact:true}).click();assert.equal((await write).status(),409);assert.equal(await staleName.inputValue(),'Nombre obsoleto');second.once('dialog',d=>d.accept());await second.getByRole('button',{name:'Recargar perfil',exact:true}).click();await second.waitForFunction(()=>document.querySelector('.gd-profile-editor input[autocomplete=name]').value==='Nombre actualizado');
 }finally{await secondBrowser.close();await page.bringToFront()}

 await page.route('**/.netlify/functions/portal-profile*',async route=>route.request().method()==='PUT'?route.fulfill({status:503,json:{ok:false}}):route.fallback(),{times:1});await name.fill('Borrador conservado');write=profileWrite(page,'PUT');await page.getByRole('button',{name:'Guardar perfil',exact:true}).click();assert.equal((await write).status(),503);assert.equal(await name.inputValue(),'Borrador conservado');
 write=profileWrite(page,'PUT');await page.getByRole('button',{name:'Guardar perfil',exact:true}).click();assert.equal((await write).status(),200);
 await context.close();console.log('PASS employee own profile, header preference sync, reload, stale tab protection and failed-save retry');
 console.log('PASS profile fixture mutations only; no real identity, business or payment writes');
}finally{await browser.close();await server.close()}
