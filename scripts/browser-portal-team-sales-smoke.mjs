import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {appendEntry,accountingReport,emptyLedger} from '../netlify/lib/business-accounting.mjs'
import {employeeSiteView} from '../netlify/lib/commercial-access.mjs'
import {saleProfessional} from '../netlify/lib/pos-permissions.mjs'
import {businessAnalytics} from '../shared/business-analytics.mjs'
import {moneyFlow} from '../shared/money-flow.mjs'
import {selectPortalSection,posPart} from './qa-workspace-navigation.mjs'

// Sales by person with the real rules and ledger. Fixtures only; never contacts live endpoints.
const port=Number(process.env.QA_PORT||5254),shots=process.env.QA_SHOTS,zone='America/Puerto_Rico'
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
const now=Date.parse('2026-12-30T18:20:00Z')
let count=0
const sale=(day,amountTotal,extra={})=>({siteId:'team-fixture',transactionId:'t-'+ ++count,kind:'order',source:'pos',status:'completed',paymentStatus:'paid',currency:'usd',amountTotal,createdAt:day+'T15:00:00Z',items:[{id:'gel',name:'Gel',quantity:1,unitAmount:amountTotal}],customer:{name:'Cliente QA'},...extra})
const visit=(day,amountTotal,employeeId,extra={})=>sale(day,amountTotal,{kind:'booking',source:'website',employeeId,start:day+'T15:00:00Z',...extra})
let browser
try {
 browser=await chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const [width,lang,theme,role] of [[320,'en','light','owner'],[390,'es','dark','owner'],[1440,'es','light','owner'],[390,'es','dark','employee'],[390,'es','light','reception']]) {
  const es=lang==='es',membership=role==='owner'?{role}:{role:'employee',...(role==='employee'?{employeeId:'leo'}:{}),locationIds:[],capabilities:['overview','pos','collect','analytics'],permissions:{pos:true,collect:true}}
  const team=[{id:'ana',name:'Ana Rivera',active:true},{id:'leo',name:'Leo Díaz',active:true},{id:'sol',name:'Sol Vega',active:false}]
  const site={siteId:'team-fixture',slug:'team-fixture',status:'published',revision:1,business:{name:'Barbería QA',category:'Barbershop',phone:'787-555-0100',locations:[]},design:{primary:'#0B1529',secondary:'#3C86F6',style:'Modern'},catalog:[{id:'gel',type:'product',name:'Gel',nameEn:'Gel',nameEs:'Gel',price:12,active:true}],employees:team,hours:{},members:[{email:'leo@example.invalid',role:'employee',employeeId:'leo'}],settings:{locale:'es',timezone:zone,currency:'USD'},paymentRules:{methods:{}},features:{commerce:true,bookings:true},bookingRules:{},servicePlan:{tier:'standard'}}
  count=0
  const records=[visit('2026-12-28',9000,'ana',{tip:1000}),visit('2026-12-29',6500,'ana'),visit('2026-12-29',5500,'leo'),visit('2026-12-30',4000,'leo',{status:'no_show',paymentStatus:'due'}),sale('2026-12-22',10000,{employeeId:'ana'}),
    sale('2026-12-29',2400,{createdBy:'leo@example.invalid'}),sale('2026-12-30',1800,{createdBy:'owner@example.invalid',items:[{id:'wax',name:'Cera',quantity:1,unitAmount:1800}]})]
  let ledger=emptyLedger(),writes=[],loseAnswer=true
  const sold=[],context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',timezoneId:zone})
  await context.clock.setFixedTime(new Date(now))
  await context.addInitScript(([value,mode])=>{localStorage.setItem('webfactory-language',value);for(const key of ['platform','client','admin'])localStorage.setItem('webfactory-theme-v3-'+key,mode)},[lang,theme])
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept())
  await page.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').at(-1),query=url.searchParams,body=request.method()==='GET'?null:request.postDataJSON()
   let json={ok:true,orders:[],bookings:[],configuration:[],policies:{},entries:[],records:[],customers:[],receipts:[],movements:[],adjustments:[],rows:[],threads:[],calendars:[],requests:[],jobs:[]},status=200
   if(name==='portal-session')json={ok:true,user:{id:'team-user',email:'team@example.invalid',mfa:{required:false,enrolled:true}}}
   if(name==='portal-profile')json={ok:true,profile:{name:'Fixture',phone:'',language:lang,theme},hasPhoto:false,revision:1,version:'x'}
   if(name==='client-admin')json=query.has('siteId')?{ok:true,site:role==='owner'?site:employeeSiteView(site,membership),membership}:{ok:true,sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name,status:'published'}]}
   if(name==='client-cash-register')json={ok:true,register:{manager:role==='owner',open:null,last:null,totals:null,outside:null}}
   if(name==='client-analytics')json={ok:true,report:businessAnalytics(records,{from:query.get('from'),to:query.get('to'),timeZone:zone,now,team:role==='owner'?{employees:team,members:site.members,ledger}:null})}
   if(name==='client-money-flow')json={ok:true,revision:ledger.revision,report:moneyFlow(records,ledger.entries,{end:query.get('end'),timeZone:zone,now})}
   if(name==='client-pos-sale-idempotent') {
    const employeeId=saleProfessional(site,membership,body);sold.push(employeeId)
    records.push(sale('2026-12-30',1200,{...(employeeId?{employeeId}:{})}));json={ok:true,receiptId:'r-1'}
   }
   if(name==='client-business-accounting'&&body) {
    writes.push(body)
    try{ledger=appendEntry(ledger,body,site,'qa')}catch(error){status=error.status;json={ok:false,message:error.message}}
    if(status===200&&loseAnswer){loseAnswer=false;status=503;json={ok:false,message:'Isolated disconnect'}}
   } else if(name==='client-business-accounting')json={ok:true,revision:ledger.revision,report:accountingReport(ledger,records,site,query.get('from'),query.get('to'))}
   await route.fulfill({status,json})
  })
  await page.goto(`http://127.0.0.1:${port}/client-admin`);await page.locator('.gd-client-dashboard').waitFor()
  await selectPortalSection(page,'POS')
  const pos=page.locator('.pos-workspace'),who=pos.getByLabel(es?'¿Quién atendió?':'Who attended?')
  await pos.locator('.pos-product').first().click()
  await posPart(page,'details')
  assert.equal(await who.inputValue(),role==='employee'?'leo':'','It starts on their own profile, or on nobody')
  assert.deepEqual(await who.locator('option').allInnerTexts(),[es?'Sin asignar':'Not assigned','Ana Rivera','Leo Díaz'])
  if(role!=='employee')await who.selectOption('ana')
  if(shots)await who.locator('xpath=ancestor::fieldset').screenshot({path:`${shots}/caja-${width}-${theme}-${role}.png`,style:'.gd-navigation{visibility:hidden}'})
  await posPart(page,'sale');await pos.locator('.pos-order').getByRole('button',{name:es?/^(Cobrar|Registrar|Completar|Confirmar)/:/^(Charge|Record|Complete|Confirm)/}).click()
  await page.waitForFunction(()=>!document.querySelector('.pos-order-lines'))
  assert.deepEqual(sold,[role==='employee'?'leo':'ana']);assert.equal(await who.inputValue(),role==='employee'?'leo':'','The next sale starts without the last person')
  await selectPortalSection(page,es?'Resultados':'Business results')
  const panel=page.locator('.wf-team'),person=name=>panel.locator('.wf-an-bars li').filter({hasText:name}),open=panel.locator('.wf-team-open')
  if(role!=='owner') {
   await page.locator('.wf-analytics').first().waitFor();await page.getByRole('heading',{name:'Métodos de pago'}).waitFor();assert.equal(await panel.count(),0)
   assert.deepEqual(errors,[]);console.log(`PASS sales by professional: ${width} ${lang} ${theme} ${role}`);await context.close();continue
  }
  const has=async(name,...values)=>{for(const value of values)await person(name).filter({hasText:value}).waitFor()}
  await has('Ana Rivera','$167.00',es?'propinas $10.00':'tips $10.00','▲ 67%');await has('Leo Díaz','$55.00',es?'1 ausencia':'1 no-show')
  assert.equal(await open.locator('li').count(),2)
  if(shots)await panel.screenshot({path:`${shots}/equipo-${width}-${theme}.png`,style:'.gd-navigation{visibility:hidden}'})
  for(const target of await panel.locator('button:visible').all())assert((await target.boundingBox()).height>=43.9,'Touch targets stay at 44px')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
  // Whoever charged is offered but never written without the Owner. Another write came first, and an answer was lost.
  const gel=open.locator('li').filter({hasText:'Gel'}),wax=open.locator('li').filter({hasText:'Cera'})
  assert.equal(await gel.getByRole('combobox').inputValue(),'leo');assert.equal(await wax.getByRole('combobox').inputValue(),'');assert(await wax.getByRole('button').isDisabled())
  ledger=appendEntry(ledger,{id:'other-0001',type:'expense',category:'operations',description:'Luz',amountCents:100,quantity:0,date:'2026-12-30',revision:0},site,'qa')
  await gel.getByRole('button').click();await panel.getByRole('alert').filter({hasText:'Isolated disconnect'}).waitFor();await gel.getByRole('button').click()
  await panel.getByRole('status').filter({hasText:es?'Venta asignada.':'Sale assigned.'}).waitFor();await has('Leo Díaz','$79.00')
  assert.equal(new Set(writes.map(item=>item.id)).size,1);assert.equal(ledger.entries.filter(entry=>entry.type==='allocation').length,1);assert.equal(await open.locator('li').count(),1)
  await person('Leo Díaz').getByRole('button').click();await panel.locator('.wf-an-detail').getByRole('button',{name:es?/^Quitar asignación/:/^Remove assignment/}).click()
  await has('Leo Díaz','$55.00');assert.equal(await open.locator('li').count(),2);assert.equal(ledger.entries.at(-1).type,'void')
  assert.deepEqual(errors,[]);console.log(`PASS sales by professional: ${width} ${lang} ${theme} ${role}`)
  await context.close()
 }
} finally {await browser?.close();await server.close()}
