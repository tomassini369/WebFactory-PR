import './qa-report-error.mjs'
import {themeControl} from './qa-theme-control.mjs'
import {selectPortalSection,openPanelTools,setPortalLanguage,setPortalTheme,withWorkspaceMenu} from './qa-workspace-navigation.mjs'
import assert from 'node:assert/strict'
import {preview} from 'vite'
import {chromium} from 'playwright'
const server=await preview({preview:{host:'127.0.0.1',port:5196,strictPort:true}})
const browser=await chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
const page=await browser.newPage({serviceWorkers:'block',reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message))
const user={id:'isolated-layout-fixture',email:'layout@example.invalid',user_metadata:{},app_metadata:{},mfa:{required:false}}
const site={siteId:'layout-fixture',slug:'layout',status:'published',revision:1,business:{name:'WebFactory QA',category:'Barber'},design:{primary:'#0B1529',secondary:'#3C86F6',style:'Modern'},catalog:[],employees:[],hours:{},members:[],settings:{locale:'en',timezone:'America/Puerto_Rico',currency:'USD'},paymentRules:{},googleCalendar:{},features:{},servicePlan:{code:'complimentary',billingModel:'complimentary'}}
const admin={generatedAt:new Date().toISOString(),administrator:{name:'Layout verification',email:user.email},summary:{clients:0,publishedSites:0,connectedStripe:0,blockers:0},capacity:{level:'healthy',safeClientCapacity:0,activeClients:0,estimatedOpenings:0,utilizationPercent:0,model:'Isolated fixture'},integrations:{configured:0,total:0,configuration:[]},operations:{transactionStatuses:{},pendingTransactions:[],stripeWebhookEvents:0,clientWebhookEvents:0},clients:[],subscriptionBilling:{missing:[],ready:false},resources:{netlify:{plan:'QA',utilizationPercent:null,dashboardUrl:'/',source:'Fixture'},storage:{},runtime:{}}}
let signedIn=false
let failLogout=false
let revenueScenario='ready'
const sampleRevenue={available:true,complete:true,mode:'live',capturedCents:100000,refundedCents:5000,netCents:95000,paymentCount:12,last7DaysCents:26000,periodStart:'2026-09-10',periodEnd:'2026-10-09',generatedAt:'2026-10-09T16:00:00Z',days:[0,2400,3600,0,8000,7000,5000].map((netCents,i)=>({date:`2026-10-0${i+3}`,netCents}))}
await page.route('**/.netlify/functions/**',async route=>{
 const req=route.request(),u=new URL(req.url()),name=u.pathname.split('/').at(-1)
 if(req.method()!=='GET'&&name!=='portal-session')throw Error('Presentation QA must not write or send credentials: '+name)
 if(req.method()!=='GET'&&name==='portal-session'&&req.postDataJSON()?.action==='logout'){
  if(failLogout)return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({ok:false,message:'Isolated failure'})})
  signedIn=false
 }
 let payload={ok:true}
 if(name==='portal-session')payload={ok:true,user:signedIn?user:null}
 else if(name==='client-admin')payload=u.searchParams.has('siteId')?{ok:true,site,membership:{role:'owner'}}:{ok:true,sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name,status:'published'}]}
 else if(name==='client-commerce-admin')payload={ok:true,orders:[],bookings:[]}
 else if(name==='client-inventory-health')payload={ok:true,checkedAt:new Date().toISOString(),heldCount:0,reviewCount:0,hiddenReviewCount:0,reservations:[],journal:{operationCount:0,reservationCount:0,bytes:0,nearCapacity:false,atCapacity:false,archivedOperations:0,archivedReservations:0},pos:{pointerCount:0,cleanupEligibleCount:0,reviewCount:0,hiddenCount:0,rows:[]}}
 else if(name==='webfactory-admin-overview')payload={ok:true,...admin}
 else if(name==='webfactory-admin-revenue')payload={ok:true,revenue:revenueScenario==='unavailable'?{available:false,reason:'temporarily_unavailable'}:revenueScenario==='zero'?{...sampleRevenue,capturedCents:0,refundedCents:0,netCents:0,paymentCount:0,last7DaysCents:0,days:sampleRevenue.days.map(d=>({...d,netCents:0}))}:revenueScenario==='partial'?{...sampleRevenue,mode:'test',complete:false}:sampleRevenue}
 else payload={ok:true,orders:[],bookings:[],customers:[],entries:[],movements:[],adjustments:[],policies:{},analytics:{},configuration:[],inventory:[],report:{}}
 await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(payload)})
})
try{
 // Homepage click and shared logo return use real route navigation; no auth mutation.
 await page.goto('http://127.0.0.1:5196/')
 await page.locator('.mk-footer a[href="/client-admin"]').click()
 await page.waitForURL('**/client-admin');await page.locator('.ca-login input[type=email]').waitFor()
 assert.equal(await page.locator('.wf-portal-access-header .wf-public-dropdown a[href="/webfactory-admin"]').count(),0,'No private admin link on merchant login')
 await page.locator('.wf-portal-access-header .mk-brand').click()
 await page.waitForURL('http://127.0.0.1:5196/')
 assert.equal(await page.locator('html').evaluate(el=>el.classList.contains('wf-portal-leaving')),false)
 // Guest cards use a bounded, fluid width, not a viewport-scaled layout.
 const originalViewport=page.viewportSize()
 for(const path of ['client-admin','webfactory-admin'])for(const width of [320,375,390,430,768,1024,1440]){
  await page.setViewportSize({width,height:900})
  await page.goto('http://127.0.0.1:5196/'+path)
  const card=page.locator('.portal-login-card')
  const email=card.locator('input[type=email]')
  await email.waitFor()
  const box=await card.boundingBox(), field=await email.boundingBox(), submit=await card.locator('.wf-login-form > button').boundingBox()
  assert(box&&box.width<=421&&box.x>=-1&&box.x+box.width<=width+1,`Responsive ${path} card at ${width}px: ${JSON.stringify(box)}`)
  if(width>=1024)assert(box.height<=650,`Compact desktop ${path} card: ${box.height}px`)
  assert(field&&field.height>=44&&submit&&submit.height>=44,'Auth controls retain usable touch targets')
 }
 await page.setViewportSize(originalViewport)
 // Commercial landing shares the public menu and stays responsive.
 await page.goto('http://127.0.0.1:5196/crear')
 const commercialHeader=page.locator('.wf-h-header')
 await commercialHeader.locator('.wf-public-login').waitFor()
 assert.equal((await commercialHeader.locator('.wf-public-login').innerText()).trim(),'Log In')
 const commercialLogin=commercialHeader.locator('.wf-public-login')
 const paintedLogin=commercialLogin.locator('.wf-login-inner')
 assert.equal(await paintedLogin.count(),1,'Preserve the original recessed login surface')
 assert.match(await commercialLogin.evaluate(el=>getComputedStyle(el).backgroundImage),/linear-gradient/,'Original gradient frame')
 assert.equal(await paintedLogin.evaluate(el=>getComputedStyle(el).borderRadius),'999px')
 for(const expectedTheme of ['light','dark']){
  if(await page.evaluate(()=>document.documentElement.dataset.wfTheme)!==expectedTheme){
   await commercialHeader.locator('.wf-menu-trigger').click()
   await commercialHeader.locator('.wf-public-dropdown .wf-mode-pair').click()
   await page.keyboard.press('Escape')
  }
  await page.waitForFunction(t=>document.documentElement.dataset.wfTheme===t,expectedTheme)
  // Settled paint only. If the theme does not hold, report what the page shows instead of a bare color.
  await page.waitForFunction(([theme,background])=>document.documentElement.dataset.wfTheme===theme&&getComputedStyle(document.querySelector('.wf-h-header .wf-login-inner')).backgroundColor===background,[expectedTheme,expectedTheme==='dark'?'rgb(250, 250, 250)':'rgb(26, 26, 26)'],{timeout:5000}).catch(async()=>{
   throw Error('Login paint never settled for '+expectedTheme+': '+JSON.stringify(await page.evaluate(()=>({theme:document.documentElement.dataset.wfTheme,stored:localStorage.getItem('webfactory-theme-v3-platform'),switchOn:document.querySelector('.wf-h-header .wf-mode-pair input')?.checked,background:getComputedStyle(document.querySelector('.wf-h-header .wf-login-inner')).backgroundColor}))))
  })
  const paint=await paintedLogin.evaluate(el=>({background:getComputedStyle(el).backgroundColor,color:getComputedStyle(el).color}))
  assert.equal(paint.background,expectedTheme==='dark'?'rgb(250, 250, 250)':'rgb(26, 26, 26)')
  assert.equal(paint.color,expectedTheme==='dark'?'rgb(23, 23, 23)':'rgb(255, 255, 255)')
 }
 await commercialLogin.hover()
 await page.waitForFunction(()=>getComputedStyle(document.querySelector('.wf-h-header .wf-public-login')).boxShadow!=='none')
 assert.equal(await commercialHeader.locator('.wf-marketplace-return').count(),0)
 assert.equal(await commercialHeader.locator('.wf-public-dropdown a[href="/webfactory-admin"]').count(),0,'No private admin link on public commercial landing')
 await commercialHeader.locator('.wf-menu-trigger').click()
 await commercialHeader.locator('.wf-public-dropdown .wf-mode-pair').waitFor()
 assert.equal(await commercialHeader.locator('.wf-public-dropdown .wf-menu-language').isVisible(),true)
 assert.equal(await commercialHeader.locator('.wf-public-dropdown a[href="#planes"] svg').count(),1)
 await page.keyboard.press('Escape')
 assert.equal(await commercialHeader.locator('.wf-menu-trigger').getAttribute('aria-expanded'),'false')
 signedIn=true
 await page.reload()
 await commercialHeader.locator('.wf-menu-trigger').click()
 await commercialHeader.locator('.wf-public-dropdown a[href="/cuenta#mi-perfil"]').waitFor()
 assert.equal(await commercialHeader.locator('.wf-public-login').count(),0)
 await page.keyboard.press('Escape')
 for(const path of ['client-admin','webfactory-admin'])for(const width of (process.env.QA_WIDTHS||'320,390,430,844,1280').split(',').map(Number))for(const theme of ['light','dark']){
  signedIn=true
  await page.evaluate(()=>sessionStorage.removeItem('wf-section:layout-fixture'))
  await page.setViewportSize({width,height:width===844?390:844});await page.goto('http://127.0.0.1:5196/'+path)
  const root=page.locator(path==='client-admin'?'.gd-client-dashboard':'.gd-admin-dashboard');await root.waitFor()
  await setPortalTheme(page,theme)
  assert(await page.locator('.g-dock').isVisible(),'New floating dock is present')
  assert.equal(await root.locator('.sidebar-traffic-lights').count(),0,'Retired sidebar chrome is absent')
  for(const lang of ['es','en']){await setPortalLanguage(page,lang);assert.equal(await page.locator('html').getAttribute('lang'),lang)}
  if(path==='webfactory-admin'){
   await page.locator('.g-pagehead__actions').getByRole('button',{name:'Overview',exact:true}).click()
   const sales=page.locator('.wfa-sales');await sales.locator('.wfa-sales-metrics strong').filter({hasText:'$950.00'}).waitFor()
   assert.equal(await sales.locator('.wfa-sales-metrics article').count(),4)
   assert.equal(await sales.locator('[role=img]').count(),2)
   assert.equal(await sales.locator('.wfa-revenue-track').count(),7)
   assert.deepEqual(await sales.locator('.wfa-sales-metrics strong').allTextContents(),['$950.00','$260.00','12','$50.00'])
   assert.deepEqual(await sales.locator('.wfa-sales-breakdown strong').allTextContents(),['$1,000.00','$50.00'])
   if(width===390&&theme==='light'){
    revenueScenario='unavailable';await sales.getByRole('button',{name:'Refresh sales',exact:true}).click();await sales.getByText('Revenue could not be loaded.',{exact:false}).waitFor();assert.deepEqual(await sales.locator('.wfa-sales-metrics strong').allTextContents(),['—','—','—','—']);assert.equal(await sales.locator('[role=img]').count(),0)
    revenueScenario='zero';await sales.getByRole('button',{name:'Refresh sales',exact:true}).click();await sales.getByText('No confirmed payments in this period.',{exact:true}).waitFor();assert.deepEqual(await sales.locator('.wfa-sales-metrics strong').allTextContents(),['$0.00','$0.00','0','$0.00'])
    revenueScenario='partial';await sales.getByRole('button',{name:'Refresh sales',exact:true}).click();await sales.getByText('TEST MODE',{exact:false}).waitFor();await sales.getByText('Partial history',{exact:false}).waitFor()
    revenueScenario='ready';await sales.getByRole('button',{name:'Refresh sales',exact:true}).click();await sales.locator('.wfa-sales-metrics strong').filter({hasText:'$950.00'}).waitFor()
   }
  }
  await withWorkspaceMenu(page,async scope=>assert.equal(await themeControl(scope).count(),1))
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Workspace must not overflow')
  if(process.env.QA_SCREENSHOT_DIR){await page.waitForTimeout(350);await page.screenshot({path:`${process.env.QA_SCREENSHOT_DIR}/${path}-overview-${width}-${theme}.png`,fullPage:path==='webfactory-admin'});if(path==='webfactory-admin'){const sales=page.locator('.wfa-sales');await sales.locator('.wfa-sales-metrics').screenshot({path:`${process.env.QA_SCREENSHOT_DIR}/sales-cards-${width}-${theme}.png`});for(const [i,name] of ['daily','refunds'].entries())await sales.locator('.wfa-sales-chart').nth(i).screenshot({path:`${process.env.QA_SCREENSHOT_DIR}/sales-${name}-${width}-${theme}.png`})}}
  const toggle=page.locator(path==='client-admin'?'.ca-mobile-menu-toggle':'.wfa-menu-toggle')
  await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'true')
  const sidebar=page.locator('.gd-navigation')
  await sidebar.waitFor({state:'visible'})
  assert.equal(await sidebar.getByText('Dorian',{exact:true}).count(),0)
  assert.equal(await sidebar.locator('.sidebar-bell-badge,.sidebar-item-badge').count(),0)
  assert.equal(await sidebar.evaluate(el=>el.tagName),'DIALOG','Navigation uses a native focus-trapped dialog')
  assert((await sidebar.locator('[aria-current=page]').evaluate(el=>el.getBoundingClientRect().height))>=44,'Navigation targets remain at least 44px on every screen')
  assert(await sidebar.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1),'Short screens must keep navigation scrollable')
  if(process.env.QA_SCREENSHOT_DIR){await page.locator(path==='client-admin'?'.gd-client-work':'.gd-admin-work').evaluate(el=>el.scrollTop=0);await page.waitForTimeout(350);await page.screenshot({path:`${process.env.QA_SCREENSHOT_DIR}/${path}-sidebar-${width}-${theme}.png`})}
  const search=sidebar.getByRole('searchbox',{name:'Search modules'})
  await search.fill('not-a-real-section');await sidebar.getByRole('status').filter({hasText:'No matching modules.'}).waitFor()
  await search.fill(path==='client-admin'?'Products and services':'Clients')
  assert.equal(await sidebar.locator('button[aria-current=page]').count(),0)
  await search.fill('')
  const nav=page.locator('.gd-navigation')

  await selectPortalSection(page,path==='client-admin'?'Products and services':'Clients')
  if(width<=820)assert.equal(await toggle.getAttribute('aria-expanded'),'false')
  const panel=page.locator('.wf-portal-panel').first();await panel.waitFor()
  assert.notEqual(await panel.evaluate(el=>getComputedStyle(el).borderRadius),'0px')
  await openPanelTools(panel);await panel.locator('.wf-panel-tools button').last().click();assert.equal(await page.getByRole('dialog',{name:'Expanded panel'}).count(),1)
  await page.keyboard.press('Escape');assert.equal(await page.getByRole('dialog',{name:'Expanded panel'}).count(),0)
  if(process.env.QA_SCREENSHOT_DIR)await page.screenshot({path:`${process.env.QA_SCREENSHOT_DIR}/${path}-${width}-${theme}.png`})
  if(path==='client-admin'&&width===1280&&theme==='light'){
   await page.getByRole('button',{name:'+ Add',exact:true}).click()
   page.once('dialog',dialog=>dialog.dismiss())
   await selectPortalSection(page,'Overview')
   assert.equal(await nav.getByRole('button',{name:'Products and services',exact:true,includeHidden:true}).getAttribute('aria-current'),'page','Cancel must preserve the draft and active page')
   page.once('dialog',dialog=>dialog.accept())
   await selectPortalSection(page,'Overview')
   assert.equal(await page.evaluate(()=>sessionStorage.getItem('wf-section:layout-fixture')),'overview')
   await page.keyboard.press('Escape');assert.equal(await sidebar.isVisible(),false)
  }
  if(!await sidebar.isVisible())await toggle.click()
  failLogout=true;await nav.getByRole('button',{name:'Sign out',exact:true}).click()
  await root.getByRole('alert').filter({hasText:'Sign out could not be confirmed.'}).waitFor()
  assert(await root.isVisible(),'Failed logout must retain the dashboard')
  failLogout=false;if(!await sidebar.isVisible())await toggle.click();await nav.getByRole('button',{name:'Sign out',exact:true}).click()
  await page.locator('input[type=email]').waitFor()
  console.log('PASS workspace',path,width,theme)
 }
 signedIn=true
 await page.route('**/.netlify/functions/client-admin?*',async route=>{
  const siteId=new URL(route.request().url()).searchParams.get('siteId')
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,site:{...site,siteId},membership:{role:'employee',capabilities:['overview','catalog']}})})
 })
 await page.route('**/.netlify/functions/client-admin',async route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,sites:[{siteId:'restricted-one',slug:'one',businessName:'First business'},{siteId:'restricted-two',slug:'two',businessName:'Second business'}]})}))
 await page.setViewportSize({width:1280,height:844});await page.goto('http://127.0.0.1:5196/client-admin');await page.locator('.gd-client-dashboard').waitFor()
 const restricted=page.locator('.gd-navigation')
 assert.equal(await restricted.getByRole('button',{name:'Payments',exact:true,includeHidden:true}).count(),0,'Restricted members must not gain menu permissions')
 assert.equal(await restricted.getByRole('button',{name:'Edit website',exact:true,includeHidden:true}).count(),0)
 assert.equal(await restricted.getByRole('button',{name:'Products and services',exact:true,includeHidden:true}).count(),1)
 await selectPortalSection(page,'Products and services');assert.equal(await restricted.getByRole('button',{name:'Products and services',exact:true,includeHidden:true}).getAttribute('aria-current'),'page');
 await withWorkspaceMenu(page,scope=>Promise.all([page.waitForResponse(response=>response.url().includes('client-admin?siteId=restricted-two')),scope.locator('.ca-site-switcher select').selectOption('restricted-two')]))
 await page.waitForFunction(()=>document.querySelector('.ca-site-switcher select')?.value==='restricted-two')
 assert.equal(await page.locator('.ca-site-switcher select').inputValue(),'restricted-two')
 assert.deepEqual(errors,[])
 console.log('PASS: homepage/portal return, both workspaces, themes, languages, mobile menus and panel focus')
}catch(error){console.error('WORKSPACE_QA_CONTEXT',JSON.stringify({url:page.url(),viewport:page.viewportSize(),errors}));await page.screenshot({path:'/tmp/webfactory-portal-workspace-failure.png',fullPage:true}).catch(()=>{});throw error;}finally{await browser.close();await new Promise(resolve=>server.httpServer.close(resolve))}
