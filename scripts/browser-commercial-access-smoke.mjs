import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {preview} from 'vite'
import {chromium,webkit} from 'playwright'
import {selectPortalSection,setPortalLanguage,withWorkspaceMenu} from './qa-workspace-navigation.mjs'
import {commercialCapabilities,employeeSiteView,employeeCommerceRecord,canAccessCommerce} from '../netlify/lib/commercial-access.mjs'
import {changeCommercialMember} from '../netlify/lib/commercial-members.mjs'
const port=Number(process.env.QA_PORT||5320),engine=process.env.QA_ENGINE||'chromium',out='/tmp/webfactory-commercial-access'
await mkdir(out,{recursive:true})
const server=process.env.QA_ORIGIN?null:await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const browser=await(engine==='webkit'?webkit:chromium).launch(engine==='webkit'?(process.env.QA_WEBKIT_PATH?{executablePath:process.env.QA_WEBKIT_PATH}:{}):(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:{}))
let activePage
const root=process.env.QA_ORIGIN||`http://127.0.0.1:${port}`
try{
 for(const width of (process.env.QA_WIDTHS||'320,375,390,430,768,1024,1440').split(',').map(Number))for(const theme of ['light','dark'])for(const lang of ['es','en'])for(const role of ['owner','employee']){
  const context=await browser.newContext({viewport:{width,height:950},reducedMotion:'reduce'}),page=await context.newPage(),errors=[]
  activePage=page;page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept())
  const user={id:role+'-qa',email:role+'@example.invalid',mfa:{required:false}},member={email:user.email,role,userId:user.id,employeeId:role==='employee'?'p1':'',permissions:{},locationIds:role==='employee'?['one']:[]}
  let site={siteId:'commercial-qa',slug:'commercial-qa',status:'active',revision:1,business:{name:'Isolated commercial QA',category:'Barbershop',locations:[{id:'one',name:'One',active:true}]},design:{primary:'#0b1529',secondary:'#285fa6'},employees:[{id:'p1',name:'Professional QA',role:'Barber',serviceIds:['s1'],locationIds:['one'],active:true,dailyLimit:8,schedule:{},timeOff:[],calendarId:''}],catalog:[{id:'s1',name:'Service QA',type:'service',price:25,active:true,requiresAppointment:true,duration:30}],members:[member,...(role==='owner'?[{email:'legacy@example.invalid',role:'manager'}]:[])],membershipAudit:[],hours:{Monday:{enabled:true,open:'09:00',close:'17:00'}},settings:{timezone:'America/Puerto_Rico',locale:lang},paymentRules:{},googleCalendar:{},features:{},servicePlan:{subscriptionStatus:'complimentary',billingModel:'complimentary'}}
  const record={siteId:site.siteId,transactionId:'booking-qa',kind:'booking',employeeId:'p1',locationId:'one',status:'confirmed',paymentStatus:'due',start:'2028-02-01T14:00:00Z',end:'2028-02-01T14:30:00Z',customer:{name:'Assigned customer',email:'customer@example.invalid',phone:''},items:[{name:'Service QA',quantity:1,unitAmount:2500}],amountTotal:2500,calendarToken:'PRIVATE-DO-NOT-SEND'}
  let writes=0,retiredCalls=0,audienceCalls=0
  // Keep fixture API reads out of the live service worker. Playwright's
  // serviceWorkers:'block' shim throws inside the opaque sandbox verified below.
  await context.addInitScript(()=>{
   if(window!==window.top||!('serviceWorker' in navigator))return
   navigator.serviceWorker.register=async()=>{throw new Error('Service worker registration disabled by this fixture')}
  })
  await page.addInitScript(theme=>{if(window!==window.top)return;localStorage.setItem('webfactory-theme-v2',theme)},theme)
  await page.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').at(-1);let body={ok:true},status=200
   if(name==='dashboard-appearance')body={ok:true,prefs:{},hasCustom:false};
   else if(name==='portal-profile'){assert(['GET','PUT'].includes(request.method()));const preferences=request.method()==='PUT'?request.postDataJSON():{};body={ok:true,profile:{name:'',phone:'',language:preferences.language||null,theme:preferences.theme||null},hasPhoto:false,revision:0,version:'isolated-profile-fixture'}}
   else if(name==='portal-session')body={ok:true,user}
   else if(name==='google-calendar-status'){assert.equal(role,'owner');assert.equal(request.method(),'GET');assert.equal(url.searchParams.get('siteId'),site.siteId);body={ok:true,configured:false,calendars:[]}}
   else if(name==='client-admin'){
    if(request.method()==='PATCH')throw Error('Unexpected general settings mutation')
    body=url.searchParams.has('siteId')?{ok:true,site:employeeSiteView(site,member),membership:{...member,capabilities:commercialCapabilities(member)},posOperations:{cashierEnabled:true,displayEnabled:false,profile:'auto',revision:0}}:{ok:true,sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name}]}
   }else if(name==='client-booking-agenda'){assert.equal(request.method(),'GET');body={ok:true,bookings:canAccessCommerce(site,member,record)?[employeeCommerceRecord(record,member)]:[]}}
   else if(name==='client-commerce-admin')body={ok:true,orders:[],bookings:canAccessCommerce(site,member,record)?[employeeCommerceRecord(record,member)]:[]}
   else if(name==='client-member-access'){
    assert.equal(role,'owner');const input=request.postDataJSON();site=changeCommercialMember(site,input,{membership:member,user},{id:'legacy-id',email:input.email});writes++;body={ok:true,site,invitationSent:true}
   }else if(name==='client-workforce'){retiredCalls++;throw Error('Retired workforce must never be loaded by the portal')}
   else if(name==='marketplace-messages'){assert.equal(request.method(),'GET');body={ok:true,conversations:[]}}
   else if(name==='marketplace-audience'){
    assert.equal(role,'owner','The employee workspace must not request private audience data')
    assert.equal(request.method(),'GET')
    assert.equal(url.searchParams.get('siteId'),site.siteId)
    audienceCalls++
    const week=url.searchParams.get('week'),detail=url.searchParams.get('detail')
    assert(['current','previous'].includes(week));assert(['0','1'].includes(detail))
    const start=week==='previous'?'2026-11-29':'2026-12-06'
    const days=Array.from({length:7},(_,i)=>new Date(Date.parse(start)+86400000*i).toISOString().slice(0,10))
    const totals={starts:1,visits:week==='previous'?4:6,chats:1,calls:0,directions:0,whatsapp:0,bookings:2,orders:1,gained:1,lost:0,likes:0,saved:0}
    body={ok:true,since:Date.parse('2026-11-21'),days,totals,prior:{gained:0,lost:0},followers:2,favorites:1,sources:{feed:6,search:0,promotion:0,profile:0},promotions:[],locations:[]}
   }
   else if(name==='client-professional')body={ok:true,requests:[]}
   else throw Error('Unexpected endpoint '+name)
   await route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)})
  })
  await page.goto(root+'/client-admin');await page.locator('.gd-client-dashboard').waitFor().catch(async error=>{console.error('Portal failure',role,width,errors,await page.locator('body').innerText());throw error});await setPortalLanguage(page,lang)
  assert.equal(await page.locator('.wf-workforce,.wf-accounting').count(),0)
  if(role==='owner'){
   const audience=page.locator('.wf-audience')
   const visits=lang==='es'?'Visitas al negocio':'Business visits'
   const visitCount=n=>audience.locator('.wf-audience-stats div').filter({has:page.getByText(visits,{exact:true})}).getByText(n,{exact:true})
   await visitCount('6').waitFor()
   await page.getByRole('button',{name:lang==='es'?'Ver audiencia':'View audience',exact:true}).click()
   await audience.getByRole('heading',{name:lang==='es'?'Audiencia del Marketplace':'Marketplace audience',exact:true}).waitFor()
   const weekSelector=audience.getByRole('combobox',{name:lang==='es'?/^Semana\b/:/^Week\b/})
   const metricSelector=audience.getByRole('combobox',{name:lang==='es'?/^Actividad diaria\b/:/^Daily activity\b/})
   await metricSelector.selectOption('chats')
   await weekSelector.selectOption('previous')
   await visitCount('4').waitFor()
   assert.equal(await weekSelector.inputValue(),'previous')
   assert.equal(await metricSelector.inputValue(),'chats')
   assert(audienceCalls>=2,'The owner can open audience and load the selected period')
   await selectPortalSection(page,lang==='es'?'Empleados':'Employees')
   const work=page.locator('.gd-client-work');await work.getByRole('heading',{name:lang==='es'?'Profesionales y disponibilidad':'Professionals and availability',exact:true}).waitFor()
   assert.equal(await work.locator('select option[value="manager"],select option[value="cashier"],select option[value="staff"]').count(),0)
   assert.equal(await work.getByText(lang==='es'?'Acceso heredado · pendiente de revisión':'Legacy access · review required',{exact:true}).count(),1)
   await work.getByRole('button',{name:lang==='es'?'Confirmar conversión a Empleado':'Confirm conversion to Employee',exact:true}).click()
   await work.locator('.ca-success').waitFor();assert.equal(site.members.find(member=>member.email==='legacy@example.invalid').role,'employee');assert.equal(writes,1)
   assert.equal(await work.getByRole('button',{name:lang==='es'?'Revertir conversión':'Reverse conversion',exact:true}).count(),1)
   const custom=work.getByText(lang==='es'?'Horario individual y descansos de agenda':'Individual hours and appointment breaks',{exact:true});await custom.click();assert.equal(await work.getByText(lang==='es'?'Horario propio':'Custom hours',{exact:true}).count(),7)
  }else{
   assert.equal(await page.locator('.wf-audience').count(),0)
   assert.equal(await page.getByRole('button',{name:/^(Ver audiencia|View audience)$/}).count(),0)
   assert.equal(audienceCalls,0)
   await selectPortalSection(page,lang==='es'?'Ver citas':'View appointments')
   await page.getByRole('heading',{name:lang==='es'?'Mi agenda':'My appointments',exact:true}).waitFor()
   assert.equal(await page.getByText('Assigned customer',{exact:true}).count(),1)
   assert.equal(await page.getByText(lang==='es'?'Confirmada · Pago pendiente':'Confirmed · Payment due',{exact:true}).count(),1)
   assert.equal(await page.getByRole('button',{name:lang==='es'?'Registrar pago recibido':'Record received payment',exact:true}).count(),0)
   assert.equal(await page.locator('.gd-client-work').getByText(/PRIVATE-DO-NOT-SEND/).count(),0)
   assert.equal(await page.locator('.ca-commercial-access').count(),0)
   await withWorkspaceMenu(page,()=>page.locator('.gd-navigation').getByRole('button',{name:/^(Employees|Empleados|Business settings|Ajustes del negocio|Payments|Pagos)$/}).count().then(count=>assert.equal(count,0)))
  }
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`No horizontal overflow ${width}/${theme}/${lang}/${role}`)
  for(const input of await page.locator('.gd-client-work input:not([type=checkbox]),.gd-client-work select').all())if(await input.isVisible())assert(Number.parseFloat(await input.evaluate(element=>getComputedStyle(element).fontSize))>=16)
  await page.evaluate(()=>{const frame=document.createElement('iframe');frame.hidden=true;frame.title='Isolated preview review';frame.setAttribute('sandbox','allow-scripts');frame.srcdoc='<!doctype html><html><body></body></html>';document.body.appendChild(frame)});await page.waitForTimeout(60)
  assert.equal(retiredCalls,0);assert.deepEqual(errors,[])
  if([390,1440].includes(width))await page.screenshot({path:`${out}/${engine}-${width}-${theme}-${lang}-${role}.png`})
  console.log('PASS commercial access',engine,width,theme,lang,role)
  await context.close()
 }
}catch(error){
 const detail=String(error?.stack||error).replace(/%/g,'%25').replace(/\r/g,'%0D').replace(/\n/g,'%0A');console.error('::error title=Commercial portal QA::'+detail);
 if(activePage&&!activePage.isClosed())await activePage.screenshot({path:out+'/failure-'+engine+'.png'}).catch(()=>{});
 throw error;
}finally{await browser.close();if(server)await new Promise(resolve=>server.httpServer.close(resolve))}
