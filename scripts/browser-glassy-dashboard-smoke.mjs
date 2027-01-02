import './qa-report-error.mjs'
import {verifyNeutralGlass} from './qa-neutral-reading.mjs'
import {exerciseGlassOptics} from './qa-glass-optics.mjs'
import {openAppearanceDetails} from './qa-appearance-disclosures.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {preview,createServer} from 'vite'
import sharp from 'sharp'
import {chromium,webkit} from 'playwright'
import {createDashboardAppearanceHandler} from '../netlify/functions/dashboard-appearance.mjs'
import {siteRoleCapabilities} from '../netlify/lib/client-auth.mjs'
import {selectPortalSection,setPortalLanguage,setPortalTheme,withWorkspaceMenu,posPart} from './qa-workspace-navigation.mjs'
const port=Number(process.env.QA_PORT||5335),origin=process.env.QA_ORIGIN||`http://127.0.0.1:${port}`
const server=process.env.QA_DEV==='1'?await createServer({server:{host:'127.0.0.1',port,strictPort:true}}):await preview({preview:{host:'127.0.0.1',port,strictPort:true}});if(process.env.QA_DEV==='1')await server.listen()
const isWebKit=process.env.QA_ENGINE==='webkit';const launchBrowser=()=> (isWebKit?webkit:chromium).launch({...((process.env.QA_ORIGIN&&process.env.HTTPS_PROXY)?{proxy:{server:process.env.HTTPS_PROXY}}:{}),...(isWebKit?(process.env.QA_WEBKIT_PATH?{executablePath:process.env.QA_WEBKIT_PATH}:{}):{...(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH}:{}),args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu',...(process.env.QA_HEADER_ONLY==='1'&&process.env.QA_CHROMIUM_PATH?['--single-process']:[])]})})
let browser=await launchBrowser()
const output='/tmp/glassy-dashboard-qa';await mkdir(output,{recursive:true})
const user={id:'glassy-user',email:'glassy@example.invalid',user_metadata:{},app_metadata:{roles:['admin']},mfa:{required:false}}
const site={siteId:'glassy-site',slug:'glassy-site',status:'published',revision:1,business:{name:'Glassy fixture · QA',category:'Barber',email:'fixture@example.invalid'},design:{primary:'#0B1529',secondary:'#3C86F6',style:'Modern'},catalog:[],employees:[],hours:{},members:[],settings:{locale:'en',timezone:'America/Puerto_Rico',currency:'USD'},paymentRules:{},googleCalendar:{},features:{},servicePlan:{code:'complimentary',billingModel:'complimentary'}}
const admin={generatedAt:new Date().toISOString(),administrator:{name:'Isolated admin QA',email:user.email},summary:{clients:1,publishedSites:0,connectedStripe:0,blockers:0},capacity:{level:'healthy',safeClientCapacity:20,activeClients:0,estimatedOpenings:20,utilizationPercent:0,model:'Isolated fixture'},integrations:{configured:0,total:0,configuration:[]},operations:{transactionStatuses:{},pendingTransactions:[],stripeWebhookEvents:0,clientWebhookEvents:0},clients:[{siteId:'qa-store',status:'draft',slug:'qa-store',businessName:'Estudio La Montaña',ownerEmail:'test'.repeat(12)+'@example.invalid',billingStatus:'active',stripeStatus:'pending',updatedAt:new Date().toISOString(),employees:1,catalogItems:2,billingModel:'subscription',subscriptionStatus:'active'}],subscriptionBilling:{missing:[],ready:false},resources:{netlify:{plan:'QA',utilizationPercent:null,dashboardUrl:'/',source:'Fixture'},storage:{},runtime:{}}}
let role='owner';const records=new Map(),versions=new Map();const storage={get:async k=>structuredClone(records.get(k)||null),getWithMetadata:async k=>records.has(k)?{data:structuredClone(records.get(k)),etag:String(versions.get(k))}:null,getMetadata:async k=>records.has(k)?{etag:String(versions.get(k))}:null,setJSON:async(k,v,o)=>{if(o.onlyIfNew&&records.has(k)||o.onlyIfMatch&&o.onlyIfMatch!==String(versions.get(k)))return {modified:false};records.set(k,structuredClone(v));versions.set(k,(versions.get(k)||0)+1);return {modified:true}}}
const appearance=createDashboardAppearanceHandler({store:()=>storage,siteAccess:async()=>({user}),platformAccess:async()=>user})
async function intercept(page){await page.route('**/.netlify/functions/**',async route=>{const req=route.request(),url=new URL(req.url()),name=url.pathname.split('/').at(-1)
 if(name==='dashboard-appearance'){
  let body=req.postDataBuffer()
  // WebKit routing omits File-backed POST bytes. Read that selected browser File,
  // never a canned replacement or a real network/storage fallback.
  if(req.method()==='POST'&&body===null){
   assert(isWebKit,'Only WebKit may omit a File body');assert.equal(req.headers()['content-type'],'image/png')
   body=Buffer.from(await page.locator('.gd-appearance input[type=file]').evaluate(async input=>{if(!input.files?.[0])throw Error('No selected upload fixture');return [...new Uint8Array(await input.files[0].arrayBuffer())]}))
   assert(body.length>0,'The selected image must contain actual bytes')
  }
  const response=await appearance(new Request(req.url(),{method:req.method(),headers:await req.allHeaders(),...(!['GET','HEAD'].includes(req.method())?{body}: {})}));return route.fulfill({status:response.status,headers:{...Object.fromEntries(response.headers),etag:'W/"cdn-rewritten-validator"'},body:Buffer.from(await response.arrayBuffer())})
 }
 // Personal profile persistence is exercised by browser-portal-profile-smoke.
 if(name==='portal-profile'){assert(['GET','PUT'].includes(req.method()));return route.fulfill({json:{ok:true,profile:{name:'',phone:'',language:null,theme:null},hasPhoto:false,revision:0,version:'isolated-profile-fixture'}})}
 if(name==='client-customer-display')return route.fulfill({json:{ok:true,paired:false,sequence:0}});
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
const workspaceReady=page=>page.locator('.wf-original-workspace .g-stage').waitFor({timeout:12000})
async function checkModuleSearch(page,lang){
 const toggle=page.locator('.gd-menu-toggle')
 await toggle.click()
 const dialog=page.locator('dialog.gd-navigation')
 const search=dialog.getByRole('searchbox')
 if(await page.locator('.wf-original-workspace').getAttribute('data-theme')==='light'){
   const lines=toggle.locator('.wf-menu-burger > span')
   assert.deepEqual(await lines.evaluateAll(nodes=>nodes.map(el=>getComputedStyle(el).backgroundColor)),Array(3).fill('rgb(255, 255, 255)'))
 }
 await page.evaluate(()=>document.fonts.ready)
 const personal=dialog.getByRole('button',{name:lang==='es'?'Personalización':'Personalization',exact:true})
 assert(await personal.evaluate(el=>{
   const range=document.createRange()
   range.selectNodeContents(el.lastChild)
   return range.getClientRects().length===1 && el.scrollWidth<=el.clientWidth+1
 }),'Personalization fits on one line in the unfiltered menu')
 const modules=await dialog.locator('section button').allTextContents()
 assert.equal(new Set(modules).size,modules.length,'Each visible module appears once')
 await search.fill(lang==='es'?'mi cuenta':'my account')
 assert.equal(await dialog.locator('section').count(),1)
 await dialog.getByRole('button',{name:lang==='es'?'Mi perfil':'My profile',exact:true}).waitFor()
 await search.fill(lang==='es'?'personalizacion':'personalization')
 await dialog.getByRole('button',{name:lang==='es'?'Personalización':'Personalization',exact:true}).waitFor()
 await search.fill('zz-no-match-zz')
 await dialog.getByRole('status').filter({hasText:/No matching modules|Ningún módulo coincide/}).waitFor()
 await search.fill('')
 assert(await dialog.locator('section button').count()>1)
 assert(await search.evaluate(el=>el.getBoundingClientRect().height>=44))
 await page.keyboard.press('Escape')
 await dialog.waitFor({state:'hidden'})
}
const appearanceSection=async page=>{
 const es=(await page.locator('html').getAttribute('lang')||'').startsWith('es')
 await selectPortalSection(page,es?'Personalización':'Personalization')
}
const openReports=async(page,lang)=>{
 const name=lang==='es'?'Resumen':'Overview'
 await selectPortalSection(page,name)
 await page.locator('.g-pagehead__actions').getByRole('button',{name,exact:true}).click()
 await workspaceReady(page)
}
const noOverflow=async(page)=>{const info=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,offenders:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1&&e.getBoundingClientRect().width>0).slice(0,12).map(e=>({tag:e.tagName,cls:e.className,right:e.getBoundingClientRect().right,width:e.getBoundingClientRect().width}))}));if(info.scroll>info.width+1){console.error('OVERFLOW',JSON.stringify(info));await page.screenshot({path:output+'/overflow.png',fullPage:true})}assert(info.scroll<=info.width+1,'No page overflow')}

async function checkWorkspaceTargets(page) {
 const grid=page.locator('.pb__cards')
 const cards=grid.locator('button.pcard')
 assert.equal(await cards.count(),3,'Owner and admin fixtures have three available indicators')
 assert.equal(await grid.locator('button').count(),3,'One navigation target per indicator')
 assert(await grid.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Indicators must fit without horizontal scrolling')
 assert(await cards.evaluateAll(nodes=>nodes.every(el=>el.scrollWidth<=el.clientWidth+1&&el.querySelector('.pcard__count')?.textContent.trim())),'Show complete counts or an empty state')
 const boxes=await page.locator('.g-dock__item, .pc__top > button, .pc__contacts button, .g-pagehead button, .pb button').evaluateAll(nodes=>nodes.map(node=>{
  const {width,height,left,top,right,bottom}=node.getBoundingClientRect()
  return {label:node.getAttribute('aria-label')||node.textContent,width,height,left,top,right,bottom,dock:node.matches('.g-dock__item')}
 }))
 assert(boxes.some(box=>box.dock),'Quick navigation must be present')
 for(const box of boxes){
  const message=JSON.stringify({viewport:page.viewportSize(),box})
  assert(box.width>=43.5&&box.height>=43.5,'Small dashboard control '+message)
  assert(box.left>=-0.5&&box.right<=page.viewportSize().width+0.5,'Clipped dashboard control '+message)
  if(box.dock)assert(box.top>=0&&box.bottom<=page.viewportSize().height,'Dock outside viewport '+message)
 }
}

async function checkCalendarAndDetails(page) {
 const grid=page.locator('.cc .g-month')
 const days=grid.locator('button[data-day]')
 assert.equal(await grid.locator('button[tabindex="0"]').count(),1)
 assert.equal(await grid.locator('[aria-current="date"]').count(),1)
 assert(await page.locator('.di__text strong').evaluateAll(items=>items.length===5&&items.every(e=>e.scrollWidth<=e.clientWidth+1)),'All profile values fit')
 assert(await page.locator('.cc__nav button,.cc .g-ibtn,.ib .g-ibtn,.di__main').evaluateAll(nodes=>nodes.every(e=>{
  const rect=e.getBoundingClientRect()
  return rect.width>=43.5&&rect.height>=43.5&&rect.left>=-1&&rect.right<=innerWidth+1
 })),'Calendar and detail controls remain reachable')
 const first=days.first()
 await first.focus()
 await page.keyboard.press('ArrowDown')
 assert(await days.nth(7).evaluate(e=>e.matches(':focus')),'ArrowDown moves one week')
 await page.keyboard.press('ArrowRight')
 await page.keyboard.press('Enter')
 assert.equal(await days.nth(8).getAttribute('aria-selected'),'true')
 assert.match(await page.locator('.ib__date').getAttribute('datetime'),/-09$/)
 await page.locator('.cc__nav button').last().click()
 assert.equal(await page.locator('.ib__date').count(),0,'Changing month clears the activity filter')
 await page.locator('.cc .g-panel__actions button').click()
 assert.equal(await grid.locator('[aria-current="date"]').getAttribute('aria-selected'),'true')
 await page.locator('.ib .g-panel__title button').click()
 assert.equal(await grid.locator('[aria-selected="true"]').count(),0)
}

async function checkChartContrast(page,theme){
 const colors=await page.locator('.gd-revenue').evaluate(el=>({glass:getComputedStyle(el,'::before').backgroundColor,surface:getComputedStyle(el.querySelector('.wf-data-chart-detail')).backgroundColor,ink:getComputedStyle(el.querySelector('.wf-data-chart-detail>span')).color}));
 const rgba=s=>{const values=s.match(/[\d.]+/g).map(Number);return [...values.slice(0,3),values[3]??1]};
 const blend=(a,b)=>a.slice(0,3).map((x,i)=>x*a[3]+b[i]*(1-a[3]));
 const background=blend(rgba(colors.surface),blend(rgba(colors.glass),Array(3).fill(theme==='dark'?163:0)));const ink=blend(rgba(colors.ink),background);
 const lum=rgb=>rgb.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
 const ratio=(Math.max(lum(ink),lum(background))+.05)/(Math.min(lum(ink),lum(background))+.05);assert(ratio>=4.5,`Chart description contrast ${theme}: ${ratio.toFixed(2)}`);
}

try{
 if(process.env.QA_CONTRAST_ONLY==='1')await verifyNeutralGlass({browser,origin,intercept,appearance,site});else{
 if(process.env.QA_INTERACTION_ONLY==='1')for(const width of (process.env.QA_INTERACTION_WIDTHS||'320,375,390,430,768,900,901,1024,1280,1440').split(',').map(Number))for(const theme of ['light','dark']){
  console.log('CHECK',width,theme);role='owner';const context=await browser.newContext({viewport:{width,height:width<=430?480:720},reducedMotion:'reduce',serviceWorkers:'block'}),page=await context.newPage();let dialogs=0;page.on('pageerror',e=>console.error('PAGEERROR',e.message));page.on('console',m=>{if(m.type()==='error')console.error('CONSOLE',m.text())});page.on('requestfailed',r=>console.error('FAILED',r.url(),r.failure()));page.on('dialog',async dialog=>{dialogs++;await dialog.dismiss()});await page.addInitScript(t=>localStorage.setItem('webfactory-theme-v2',t),theme);await intercept(page);
  await page.goto(origin+'/client-admin');await workspaceReady(page);await setPortalLanguage(page,'es');await appearanceSection(page);await page.waitForFunction(()=>!document.querySelector('.gd-appearance>fieldset').disabled);await page.locator('.gd-wallpaper-choice').nth(1).click();const save=page.getByRole('button',{name:'Aplicar y guardar',exact:true});await save.evaluate(e=>e.scrollIntoView({block:'end'}));
  const box=await save.boundingBox(),point={x:box.x+box.width/2,y:box.y+box.height/2};const hit=await page.evaluate(p=>{
   let node=document.elementFromPoint(p.x,p.y)
   while(node?.shadowRoot){const inner=node.shadowRoot.elementFromPoint(p.x,p.y);if(!inner||inner===node)break;node=inner}
   return node?.closest('button')?.textContent?.trim()
  },point);assert.equal(hit,'Aplicar y guardar','The dock must never cover the save action');await page.mouse.click(point.x,point.y);await page.getByRole('status').filter({hasText:'Apariencia guardada.'}).waitFor();assert.equal(dialogs,0,'Saving cannot invoke a leave-draft confirmation');await selectPortalSection(page,'Resumen');await page.locator('.pv-grid .pc').waitFor();assert.equal(dialogs,0,'An acknowledged save clears the leave warning');
  await selectPortalSection(page,'POS');await page.locator('.pos-workspace').waitFor();await posPart(page,'tools');await page.getByRole('button',{name:'Personalizar apariencia del POS',exact:true}).click();await page.locator('.gd-appearance').waitFor();await openAppearanceDetails(page,'.gd-appearance');await page.getByLabel('Relieve de tarjetas',{exact:true}).selectOption('raised');await page.getByLabel('Relieve de botones',{exact:true}).selectOption('flat');await page.getByRole('button',{name:'Aplicar y guardar',exact:true}).click();await page.getByRole('status').filter({hasText:'Apariencia guardada.'}).waitFor();await selectPortalSection(page,'POS');assert.equal(await page.locator('.pos-workspace').getAttribute('data-card-depth'),'raised');assert.equal(await page.locator('.pos-workspace').getAttribute('data-button-depth'),'flat');await selectPortalSection(page,'Resumen');assert.equal(dialogs,0,'Cashier visual save also clears its draft guard');
  await openReports(page,'es');const panel=page.locator('.gd-revenue');await panel.locator('select').selectOption('booking');await checkChartContrast(page,theme);await panel.getByRole('button',{name:'Ampliar tarjeta',exact:true}).click();await page.getByRole('dialog',{name:'Panel ampliado',exact:true}).waitFor();const bounds=await panel.boundingBox();assert(bounds.y>=11&&bounds.y+bounds.height<=(await page.evaluate(()=>innerHeight))+1,'Expanded card stays inside the viewport after dashboard scrolling');assert(await panel.evaluate(e=>e.matches(':popover-open')),'Expanded card escapes ancestor clipping in the top layer');assert(await panel.evaluate(e=>getComputedStyle(e).backgroundColor!=='rgba(0, 0, 0, 0)'&&getComputedStyle(e).backdropFilter!=='none'),'Expanded glass stays on the scrollport instead of scrolling away');if(width===390&&theme==='dark')await page.screenshot({path:output+'/expanded-mobile-top.png'});await panel.evaluate(e=>e.scrollTop=e.scrollHeight);if(width===390&&theme==='dark')await page.screenshot({path:output+'/expanded-mobile-scrolled.png'});const close=panel.getByRole('button',{name:'Cerrar tarjeta ampliada',exact:true});const closeBox=await close.boundingBox();assert(closeBox.y>=bounds.y&&closeBox.y+closeBox.height<=bounds.y+bounds.height,'Close stays visible after expanded content scrolls');assert(await close.evaluate(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===e}),'Visible close action is not clipped or covered');assert.equal(await page.locator('.wf-portal-panel:visible').count(),1,'Only the selected card remains visible');assert(await page.locator('.g-bg').isVisible(),'Wallpaper remains visible');assert.equal(await page.locator('.g-dock').isVisible(),false);assert.equal(await page.locator('.g-topbar').evaluate(e=>getComputedStyle(e).opacity),'0','Brand and navigation cannot show through the expanded card');if(width===1440&&theme==='dark')await page.screenshot({path:output+'/isolated-card.png',fullPage:false});assert.equal(await page.getByRole('button',{name:'Ocultar',exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'Scroll',exact:true}).count(),0);await page.keyboard.press('Tab');assert(await panel.evaluate(e=>e.contains(document.activeElement)),'Focus stays inside expanded card');await page.keyboard.press('Escape');await panel.getByRole('button',{name:'Ampliar tarjeta',exact:true}).waitFor();assert.equal(await panel.locator('select').inputValue(),'booking','Expand/close preserves the card state');assert((await page.locator('.wf-portal-panel:visible').count())>=5);assert(await page.locator('.g-dock').isVisible());await noOverflow(page);for(const card of await page.locator('.wf-operational-reports .wf-portal-panel').all()){await card.getByRole('button',{name:'Ampliar tarjeta',exact:true}).click();await card.getByRole('button',{name:'Cerrar tarjeta ampliada',exact:true}).click();await card.getByRole('button',{name:'Ampliar tarjeta',exact:true}).waitFor();}assert(await page.locator('.g-dock').isVisible(),'Closing every card restores navigation');
  // A rejected write must keep the unsaved guard active.
  await appearanceSection(page);await page.waitForFunction(()=>!document.querySelector('.gd-appearance>fieldset').disabled);await page.route('**/.netlify/functions/dashboard-appearance*',async route=>route.request().method()==='PUT'?route.fulfill({status:503,json:{ok:false}}):route.fallback());await page.locator('.gd-wallpaper-choice').nth(2).click();await page.getByRole('button',{name:'Aplicar y guardar',exact:true}).click();await page.locator('.gd-feedback').waitFor();await selectPortalSection(page,'Resumen');assert.equal(dialogs,1,'Failed saves retain the draft warning');assert(await page.locator('.gd-appearance').isVisible());await context.close();console.log(`PASS manual save hit-testing, saved/failed draft guards and isolated expansion ${width} ${theme}`)
 }
 for(const width of (process.env.QA_INTERACTION_ONLY==='1'?[]:(process.env.QA_WIDTHS||'320,375,390,430,768,1024,1440').split(',').map(Number)))for(const theme of (process.env.QA_THEMES||'light,dark').split(','))for(const lang of (process.env.QA_LANGS||'es,en').split(',')){
  role='owner';const context=await browser.newContext({viewport:{width,height:950},reducedMotion:'reduce',serviceWorkers:'block'}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')console.error('BROWSER',m.text())});await page.addInitScript(t=>localStorage.setItem('webfactory-theme-v2',t),theme);await intercept(page)
  for(const path of ['/client-admin','/webfactory-admin']){
   await page.goto(origin+path);try{await workspaceReady(page)}catch(error){console.error('BOOTSTRAP',path,errors,await page.locator('body').innerText());await page.screenshot({path:output+'/failed.png',fullPage:true});throw error};await setPortalLanguage(page,lang);await noOverflow(page);assert.equal(await page.locator('.sidebar-primary-navigation,.wf-experience').count(),0)
   await withWorkspaceMenu(page,async scope=>{
    assert.equal(await scope.locator('.wf-header-preferences .wf-public-menu-preference').count(),2,'One locale and appearance switch in workspace menu')
    const widths=await scope.locator('.wf-menu-language,.wf-mode-pair>span').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().width))
    assert.equal(widths.length,2)
    assert.ok(widths.every(width=>Math.abs(width-76)<.5),'Workspace preferences use the same 76px compact tracks: '+widths.join(', '))
    const language=scope.getByRole('switch',{name:/English language|Idioma inglés/})
    assert.equal(await language.isChecked(),lang==='en')
   })
   if(process.env.QA_HEADER_ONLY==='1'){
    await setPortalLanguage(page,lang==='en'?'es':'en');await setPortalLanguage(page,lang)
    const original=await page.locator('html').getAttribute('data-wf-theme')
    await setPortalTheme(page,original==='dark'?'light':'dark');await setPortalTheme(page,original)
    console.log('Shared workspace header preferences verified',path,width,theme,lang);continue
   }
   await checkWorkspaceTargets(page)
   await checkCalendarAndDetails(page)
   await checkModuleSearch(page,lang)
   const bars=page.locator('.pcard .g-progress')
   assert.equal(await bars.count(),3)
   assert(await bars.evaluateAll(nodes=>nodes.every(bar=>{
    const fill=bar.querySelector('.g-progress__fill')
    const percent=100*fill.getBoundingClientRect().width/bar.getBoundingClientRect().width
    return Math.abs(percent-Number(bar.getAttribute('aria-valuenow')))<0.5 &&
     getComputedStyle(fill).animationDuration==='0s' && getComputedStyle(fill).transitionDelay==='0s'
   })),'Reduced motion displays each indicator at its final value without delay')
   if(path==='/webfactory-admin' && [320,768,1440].includes(width)){
    await selectPortalSection(page,lang==='es'?'Clientes':'Clients')
    const search=page.locator('.wf-directory .wfa-search')
    await search.fill('zz-no-results')
    await page.locator('.wf-directory .wfa-empty').waitFor()
    await search.fill('montana')
    const table=page.locator('.wf-directory .wf-stores')
    await table.locator('tbody tr').waitFor()
    assert.equal(await table.locator('tbody td').count(),6)
    assert(await table.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Client details fit their panel')
    await noOverflow(page)
    await selectPortalSection(page,lang==='es'?'Resumen':'Overview')
   }
   assert.equal(await page.locator('.g-bg__img').evaluate(e=>getComputedStyle(e).backgroundImage.includes('/dashboard/room.webp')),true)
   assert.equal((await page.request.get(origin+'/dashboard/room.webp',{maxRetries:1})).status(),200)
   if(path==='/client-admin'){
    const calendar=page.locator('.cc .g-month')
    const days=await calendar.getByRole('columnheader').allTextContents()
    const expected=Array.from({length:7},(_,i)=>new Intl.DateTimeFormat(lang==='es'?'es-PR':'en-US',{weekday:'short',timeZone:'UTC'}).format(Date.UTC(2024,0,7+i)).replace('.',''))
    assert.deepEqual(days,expected,'The dashboard calendar runs Sunday through Saturday')
    await openReports(page,lang)
    await page.locator('.bcc-metrics').waitFor();assert.match(await page.locator('.bcc-metrics').innerText(),/55[.,]00/)
    const geometry=await page.locator('.wf-operational-reports').evaluate(el=>({aligned:[...el.children].every(card=>{const r=card.getBoundingClientRect(),p=el.getBoundingClientRect();return r.left>=p.left-1&&r.right<=p.right+1}),gap:getComputedStyle(el).rowGap}))
    assert(geometry.aligned&&parseFloat(geometry.gap)>0,'Operational cards have a consistent gap and fit their grid')
   }
   const customize=lang==='es'?'Personalización':'Personalization';await selectPortalSection(page,customize);await page.locator('.gd-wallpaper-choice').first().waitFor();await page.locator('.gd-appearance>fieldset:not(.gd-palette-section)').waitFor({state:'visible'});await page.waitForFunction(()=>!document.querySelector('.gd-appearance>fieldset').disabled)
   await noOverflow(page);if([390,1440].includes(width)&&lang==='es')await page.screenshot({path:`${output}/unified-${path.slice(1)}-${width}-${theme}-${process.env.QA_ENGINE||'chromium'}.png`,fullPage:true});assert.equal(await page.locator('.gd-wallpaper-choice').count(),3);assert.equal(await page.locator('.gd-appearance .wf-design-picker select').count(),1);assert.equal(await page.locator('.gd-appearance .wf-appearance-group').count(),3);await openAppearanceDetails(page,'.gd-appearance')
   if(path==='/client-admin'&&width===390&&theme==='dark'&&lang==='es'){
    assert.equal(await page.locator('.gd-palette-grid .gd-palette-choice').count(),23,'Shared palette catalogue has 23 choices');
    assert.notEqual(await page.locator('.gd-root').getAttribute('data-palette-active'),'true');
    await page.getByRole('button',{name:'Paleta Ocean Blue',exact:true}).click();
    assert.equal(await page.locator('.gd-root').getAttribute('data-palette-active'),'true');
    const colors=await page.locator('.gd-root').evaluate(el=>Array.from({length:6},(_,i)=>el.style.getPropertyValue(`--wf-theme-${i+1}`).toUpperCase()));
    assert.deepEqual(colors,['#021024','#052659','#16498A','#5483B3','#7DA0CA','#C1E8FF']);
    await page.getByRole('button',{name:'Aplicar y guardar',exact:true}).click();
    await page.getByRole('status').filter({hasText:'Apariencia guardada.'}).waitFor();
    await page.reload();await workspaceReady(page);
    await selectPortalSection(page,'Personalización');
    await openAppearanceDetails(page,'.gd-appearance');await page.locator('.gd-palette-grid').waitFor();await page.waitForFunction(()=>!document.querySelector('.gd-appearance>fieldset').disabled);
    assert.equal(await page.getByRole('button',{name:'Paleta Ocean Blue',exact:true}).getAttribute('aria-pressed'),'true');
    await page.getByRole('button',{name:'Usar mis colores actuales',exact:true}).click();
    await page.getByRole('checkbox',{name:'Mantener imagen original, sin oscurecimiento',exact:true}).check();
    const distortion=page.getByRole('slider',{name:'Distorsión del cristal',exact:true});assert.equal(await distortion.inputValue(),'10');assert(await distortion.isDisabled());
    await page.getByRole('combobox',{name:/^Apariencia del cristal/}).selectOption('liquid');
    await distortion.press('Home');assert.equal(await distortion.inputValue(),'0');await page.waitForFunction(()=>[...document.querySelectorAll('.wf-licensed-liquid-glass')].length>0&&[...document.querySelectorAll('.wf-licensed-liquid-glass')].every(el=>el.dataset.fluidDistortion==='0'));
    await distortion.press('End');assert.equal(await distortion.inputValue(),'50');await page.waitForFunction(()=>[...document.querySelectorAll('.wf-licensed-liquid-glass')].every(el=>el.dataset.fluidDistortion==='50'));
    assert.equal(await page.locator('.gd-root').getAttribute('data-background-natural'),'true');
    assert.equal(await page.locator('.gd-root').getAttribute('data-glass-style'),'liquid');
    await exerciseGlassOptics(page,'.gd-appearance',lang);
    await page.getByLabel('Nombre de mi diseño',{exact:true}).fill('QA Portal');await page.getByRole('button',{name:'Guardar como diseño propio',exact:true}).click();await page.getByRole('status').filter({hasText:'Diseños guardados. La apariencia activa no cambió.'}).waitFor();
    assert.equal(await page.getByLabel('Curvatura',{exact:true}).inputValue(),'1','Saving a design must preserve the unsaved optical draft');
    assert(await page.getByRole('button',{name:'Guardar como diseño propio',exact:true}).isDisabled(),'Duplicate configuration cannot be saved twice');
    await page.getByLabel('Curvatura',{exact:true}).press('Home');await page.getByRole('button',{name:'Deshacer',exact:true}).click();assert.equal(await page.getByLabel('Curvatura',{exact:true}).inputValue(),'1');await page.getByRole('button',{name:'Rehacer',exact:true}).click();assert.equal(await page.getByLabel('Curvatura',{exact:true}).inputValue(),'0');await page.getByRole('combobox',{name:'Diseño',exact:true}).selectOption({label:'QA Portal'});assert.equal(await page.getByLabel('Curvatura',{exact:true}).inputValue(),'1');

    await page.locator('.wf-licensed-liquid-glass').first().waitFor({state:'attached'});assert((await page.locator('.wf-licensed-liquid-glass').count())>0,'Real Liquid Glass package is rendered on dashboard panels');
    assert.equal(await page.locator('.gd-shade').evaluate(el=>getComputedStyle(el).opacity),'0');
    await page.getByRole('button',{name:'Aplicar y guardar',exact:true}).click();
    await page.getByRole('status').filter({hasText:'Apariencia guardada.'}).waitFor();
    await page.reload();await workspaceReady(page);
    // Dashboard shell mounts before its private appearance request completes.
    await page.waitForFunction(()=>document.querySelector('.gd-root')?.dataset.backgroundNatural==='true');
    assert.equal(await page.locator('.gd-root').getAttribute('data-background-natural'),'true');
    assert.equal(await page.locator('.gd-root').getAttribute('data-glass-style'),'liquid');
    await selectPortalSection(page,'Personalización');
    await page.waitForFunction(()=>!document.querySelector('.gd-appearance>fieldset').disabled);
    await page.waitForFunction(()=>[...document.querySelectorAll('.wf-licensed-liquid-glass')].length>0&&[...document.querySelectorAll('.wf-licensed-liquid-glass')].every(el=>el.dataset.fluidDistortion==='50'));
    await openAppearanceDetails(page,'.gd-appearance');assert.equal(await page.getByLabel('Curvatura',{exact:true}).inputValue(),'1');await page.getByRole('button',{name:'Eliminar diseño QA Portal',exact:true}).click();await page.getByRole('combobox',{name:'Diseño',exact:true}).locator('option').filter({hasText:'QA Portal'}).waitFor({state:'detached'});

   }
   if(width===1440&&theme==='dark'){await page.screenshot({path:`${output}/${path.slice(1)}-appearance-${lang}.png`,fullPage:true})}
   await page.locator('.gd-wallpaper-choice').nth(1).click();await page.getByRole('button',{name:lang==='es'?'Aplicar y guardar':'Apply and save',exact:true}).click();await page.getByRole('status').filter({hasText:lang==='es'?'Apariencia guardada.':'Appearance saved.'}).waitFor();await page.reload();await workspaceReady(page);await page.waitForFunction(()=>getComputedStyle(document.querySelector('.wf-original-workspace').shadowRoot.querySelector('.g-bg__img')).backgroundImage.includes('portal-violet'))
   await selectPortalSection(page,customize);await page.waitForFunction(()=>!document.querySelector('.gd-appearance>fieldset').disabled);await page.getByRole('button',{name:lang==='es'?'Restaurar':'Restore',exact:true}).click();await page.getByRole('button',{name:lang==='es'?'Aplicar y guardar':'Apply and save',exact:true}).click();await page.getByRole('status').filter({hasText:lang==='es'?'Apariencia guardada.':'Appearance saved.'}).waitFor()
   await selectPortalSection(page,lang==='es'?'Resumen':'Overview');await noOverflow(page)
   if([390,1440].includes(width)&&lang==='es')await page.screenshot({path:`${output}/${path.slice(1)}-${width}-${theme}.png`,fullPage:true})
  }
  assert.deepEqual(errors,[]);await context.close();console.log(`PASS glass dashboard + private preference persistence both portals ${width} ${theme} ${lang}`)
 }
 // The normal dashboard run covers private appearance in each browser.
 // Interaction-only runs cover the independent save and expansion matrix above.
 if(process.env.QA_INTERACTION_ONLY!=='1'&&process.env.QA_HEADER_ONLY!=='1'){
 // Two independent browser sessions; replay only the exact earlier GET so the
 // stale editor and its server-side conflict are tested without two live renderers.
 await browser.close();browser=await launchBrowser();
 role='owner';
 const simulatedSession=async()=>{
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
  const page=await context.newPage();await intercept(page);
  return {context,page};
 };
 const openEditor=async page=>{
  await page.goto(origin+'/client-admin');await workspaceReady(page);await appearanceSection(page);
  await page.locator('.gd-wallpaper-choice').first().waitFor();
  await page.waitForFunction(()=>!document.querySelector('.gd-appearance>fieldset').disabled);
 };
 const isSettings=(response,method)=>{
  const url=new URL(response.url());
  return url.pathname.endsWith('/dashboard-appearance')&&url.searchParams.get('siteId')===site.siteId&&!url.searchParams.has('asset')&&response.request().method()===method;
 };
 const writer=await simulatedSession();await openEditor(writer.page);
 const image=await sharp({create:{width:80,height:60,channels:3,background:'#5985a1'}}).png().toBuffer();
 const uploaded=writer.page.waitForResponse(r=>isSettings(r,'POST'));
 await writer.page.locator('input[type=file]').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:image});
 assert.equal((await uploaded).status(),200);
 const assetUrl=origin+'/.netlify/functions/dashboard-appearance?siteId='+site.siteId+'&asset=1';
 const asset=await appearance(new Request(assetUrl));assert.equal(asset.headers.get('content-type'),'image/webp');
 assert.deepEqual(await sharp(Buffer.from(await asset.arrayBuffer())).metadata().then(({width,height})=>[width,height]),[80,60]);
 const before=await appearance(new Request(assetUrl.split('&')[0]));const staleSnapshot=await before.json();assert.equal(staleSnapshot.hasCustom,true);
 await writer.page.locator('.gd-wallpaper-choice').nth(3).waitFor();
 assert.equal(await writer.page.locator('.gd-wallpaper-choice').nth(3).getAttribute('aria-pressed'),'true');
 await writer.page.locator('.gd-wallpaper-choice').first().click();
 const committed=writer.page.waitForResponse(r=>isSettings(r,'PUT'));
 await writer.page.getByRole('button',{name:/^(Apply and save|Aplicar y guardar)$/}).click();
 const current=await committed;assert.equal(current.status(),200);
 const saved=await current.json();assert.equal(saved.revision,staleSnapshot.revision+1);
 assert.notEqual(saved.version,staleSnapshot.version);
 await writer.page.getByRole('status').filter({hasText:/Appearance saved|Apariencia guardada/}).waitFor();
 await browser.close();browser=await launchBrowser();
 const reader=await simulatedSession();let replayed=false;
 await reader.page.route('**/.netlify/functions/dashboard-appearance*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(!replayed&&req.method()==='GET'&&url.searchParams.get('siteId')===site.siteId&&!url.searchParams.has('asset')){
   replayed=true;return route.fulfill({json:staleSnapshot,headers:{etag:'W/"cdn-rewritten-validator"'}});
  }
  return route.fallback();
 });
 await openEditor(reader.page);assert(replayed);
 assert.equal(await reader.page.locator('.gd-wallpaper-choice').nth(3).getAttribute('aria-pressed'),'true');
 await reader.page.locator('.gd-wallpaper-choice').nth(1).click();
 const rejected=reader.page.waitForResponse(r=>isSettings(r,'PUT'));
 await reader.page.getByRole('button',{name:/^(Apply and save|Aplicar y guardar)$/}).click();
 const conflict=await rejected;assert.equal(conflict.status(),409);
 assert.equal((await conflict.request().allHeaders())['x-appearance-version'],staleSnapshot.version);
 await reader.page.getByRole('alert').filter({hasText:/another device|otro dispositivo/}).waitFor();
 const reloaded=reader.page.waitForResponse(r=>isSettings(r,'GET'));
 await reader.page.getByRole('button',{name:/Reload settings|Recargar configuración/}).click();
 assert.equal((await (await reloaded).json()).version,saved.version,'A rejected edit must leave the winning version intact');
 await reader.page.waitForFunction(()=>!document.querySelector('.gd-appearance>fieldset').disabled);
 assert.equal(await reader.page.locator('.gd-wallpaper-choice').first().getAttribute('aria-pressed'),'true');
 await reader.page.getByText(/^(Delete my private image|Eliminar mi imagen privada)$/).click();
 const deleted=reader.page.waitForResponse(r=>isSettings(r,'DELETE'));
 await reader.page.getByRole('button',{name:/Restore default and delete my image|Restaurar predeterminado y borrar mi imagen/}).click();
 assert.equal((await deleted).status(),200);
 await reader.page.locator('.gd-wallpaper-choice').nth(3).waitFor({state:'detached'});
 assert.equal((await appearance(new Request(assetUrl))).status,404);
 await reader.context.close();console.log('PASS upload, optimized private image, concurrent-session conflict, reload and deletion');
 // Employee keeps personal appearance while owner destinations remain absent.
 await browser.close();
 browser=await launchBrowser();
 role='employee';
 const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
 const page=await context.newPage();
 await page.addInitScript(()=>localStorage.setItem('webfactory-language','en'));
 await intercept(page);
 await page.goto(origin+'/client-admin');
 await workspaceReady(page);
 await page.locator('.gd-menu-toggle').click();
 const navigation=page.locator('.gd-navigation');
 await navigation.getByRole('button',{name:'View appointments',exact:true}).waitFor();
 const employeeSearch=navigation.getByRole('searchbox')
 await employeeSearch.fill('marketplace')
 assert.equal(await navigation.locator('section').count(),0,'Owner-only group stays hidden')
 await employeeSearch.fill('schedule')
 await navigation.getByRole('button',{name:'View appointments',exact:true}).waitFor()
 await employeeSearch.fill('')
 assert.equal(await navigation.getByRole('button',{name:'Business settings',exact:true}).count(),0);
 await page.keyboard.press('Escape');
 await navigation.waitFor({state:'hidden'});
 await context.close();
 console.log('PASS employee role-aware navigation')
 }
}
}finally{await browser.close();if(process.env.QA_DEV==='1')await server.close();else await new Promise(resolve=>server.httpServer.close(resolve))}
