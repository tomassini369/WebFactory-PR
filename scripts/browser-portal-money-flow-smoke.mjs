import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {appendEntry,accountingReport,emptyLedger} from '../netlify/lib/business-accounting.mjs'
import {businessAnalytics} from '../shared/business-analytics.mjs'
import {moneyFlow} from '../shared/money-flow.mjs'
import {selectPortalSection} from './qa-workspace-navigation.mjs'

// Income against expenses with the real rules and ledger. Fixtures only; never contacts live endpoints.
const port=Number(process.env.QA_PORT||5253),shots=process.env.QA_SHOTS,zone='America/Puerto_Rico'
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
const now=Date.parse('2026-12-30T14:20:00Z')
let count=0
const sale=(day,amountTotal,extra={})=>({transactionId:'t-'+ ++count,kind:'order',status:'completed',paymentStatus:'paid',currency:'usd',amountTotal,paidAt:day+'T15:00:00Z',items:[],customer:{name:'Cliente QA'},...extra})
const records=[sale('2026-07-10',210000),sale('2026-08-10',260000),sale('2026-09-10',180000),sale('2026-10-10',310000),sale('2026-11-10',345000),sale('2026-12-10',223000,{tax:23000}),sale('2026-12-12',150000,{kind:'booking',start:'2026-12-12T15:00:00Z',tip:10000})]
const spent=[['2026-07-01','Renta',90000],['2026-08-01','Renta',90000],['2026-09-01','Renta',90000],['2026-09-12','Reparación de aire',120000],['2026-10-01','Renta',90000],['2026-11-01','Renta',90000],['2026-12-01','Renta',90000],['2026-12-04','Luz',18500],['2026-12-08','Internet',7500]]
let browser
try {
 browser=await chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const [width,lang,theme,role] of [[320,'en','light','owner'],[390,'es','dark','owner'],[1440,'es','light','owner'],[390,'es','dark','employee']]) {
  const es=lang==='es',product={id:'gel',type:'product',name:'Styling gel',nameEn:'Styling gel',nameEs:'Gel fijador',price:12,active:true,inventory:4,trackInventory:true}
  const site={siteId:'money-fixture',slug:'money-fixture',status:'published',revision:1,business:{name:'Barbería QA',category:'Barbershop',phone:'787-555-0100',locations:[]},design:{primary:'#0B1529',secondary:'#3C86F6',style:'Modern'},catalog:[product],employees:[],hours:{},members:[],settings:{locale:'es',timezone:zone,currency:'USD'},paymentRules:{methods:{}},features:{commerce:true,bookings:true},bookingRules:{},servicePlan:{tier:'standard'}}
  let ledger=spent.reduce((saved,[date,description,amountCents],index)=>appendEntry(saved,{id:'expense-'+index,type:'expense',category:'operations',description,amountCents,quantity:0,date,revision:saved.revision},site,'qa'),emptyLedger())
  const cash=[{id:'drawer-0001',kind:'expense',at:'2026-12-20T15:00:00Z',cents:1500,note:'Hielo'}]
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',timezoneId:zone})
  await context.clock.setFixedTime(new Date(now))
  await context.addInitScript(([value,mode])=>{localStorage.setItem('webfactory-language',value);for(const key of ['platform','client','admin'])localStorage.setItem('webfactory-theme-v3-'+key,mode)},[lang,theme])
  const page=await context.newPage(),errors=[],writes=[];let asked=0,failOnce=true
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').at(-1),query=url.searchParams,body=request.method()==='GET'?null:request.postDataJSON()
   let json={ok:true,orders:[],bookings:[],configuration:[],policies:{},entries:[],records:[],customers:[],receipts:[],movements:[],adjustments:[],rows:[],threads:[],calendars:[],requests:[],jobs:[]},status=200
   if(name==='portal-session')json={ok:true,user:{id:'money-user',email:'money@example.invalid',mfa:{required:false,enrolled:true}}}
   if(name==='portal-profile')json={ok:true,profile:{name:'Fixture',phone:'',language:lang,theme},hasPhoto:false,revision:1,version:'x'}
   if(name==='client-admin')json=query.has('siteId')?{ok:true,site,membership:role==='owner'?{role}:{role,capabilities:['overview','analytics'],permissions:{}}}:{ok:true,sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name,status:'published'}]}
   if(name==='client-analytics')json={ok:true,report:businessAnalytics(records,{from:query.get('from'),to:query.get('to'),timeZone:zone,now})}
   if(name==='client-money-flow'){asked++;json={ok:true,revision:ledger.revision,report:moneyFlow(records,ledger.entries,{end:query.get('end'),cash,timeZone:zone,now})}}
   if(name==='client-business-accounting'&&body) {
    writes.push(body)
    try{ledger=appendEntry(ledger,body,site,'qa')}catch(error){status=error.status;json={ok:false,message:error.message}}
    // The first answer is lost after the expense was already written.
    if(status===200&&failOnce){failOnce=false;status=503;json={ok:false,message:'Isolated disconnect'}}
   } else if(name==='client-business-accounting')json={ok:true,revision:ledger.revision,report:accountingReport(ledger,records,site,query.get('from'),query.get('to'))}
   await route.fulfill({status,json})
  })
  await page.goto(`http://127.0.0.1:${port}/client-admin`);await page.locator('.gd-client-dashboard').waitFor()
  await selectPortalSection(page,es?'Resultados':'Business results')
  const panel=page.locator('.wf-money'),metrics=panel.locator('.ca-v3-metrics'),button=name=>panel.getByRole('button',{name})
  if(role==='employee') {
   await page.locator('.wf-analytics').first().waitFor();await page.waitForTimeout(500);assert.equal(asked,0);assert.equal(await panel.count(),0)
   assert.deepEqual(errors,[]);console.log(`PASS income against expenses: ${width} ${lang} ${theme} ${role}`);await context.close();continue
  }
  const shows=async(...values)=>{for(const value of values)await metrics.filter({hasText:value}).waitFor()}
  // $2,000 in sales and $1,400 in appointments, without tax or tips.
  await shows('$3,400.00','$1,160.00','$2,240.00');assert.equal(await panel.locator('.wf-money-month').count(),6)
  assert.match(await panel.innerText(),es?/Aparte cobraste \$230\.00 de IVU y \$100\.00 de propinas/:/collected \$230\.00 in sales tax and \$100\.00 in tips/)
  if(shots)await panel.screenshot({path:`${shots}/dinero-${width}-${theme}.png`,style:'.gd-navigation{visibility:hidden}'})
  for(const target of await panel.locator('button:visible').all())assert((await target.boundingBox()).height>=43.9,'Touch targets stay at 44px')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
  assert.equal(await metrics.locator('strong').evaluateAll(items=>items.filter(item=>{const range=document.createRange();range.selectNodeContents(item);return range.getClientRects().length>1}).length),0,'Amounts stay on one line')
  await button(es?/^septiembre/:/^September/).click();await shows('$1,800.00','$2,100.00','$300.00',es?'FALTÓ':'SHORT BY')
  await button(es?/^diciembre/:/^December/).click()
  // The answer was lost, so the same expense is sent again and written once.
  await button(es?'Anotar un gasto':'Add an expense').click()
  await panel.getByLabel(es?'¿Qué pagaste?':'What did you pay for?').fill('Gel');await panel.getByLabel(es?'Cantidad $':'Amount $').fill('40')
  await panel.getByLabel(es?'Tipo':'Type').selectOption('inventory_purchase');await panel.getByLabel(es?'Producto (opcional)':'Product (optional)').selectOption('gel');await panel.getByLabel(es?/Unidades compradas/:/Units bought/).fill('16')
  if(shots)await panel.locator('.wf-money-form').screenshot({path:`${shots}/gasto-${width}-${theme}.png`,style:'.gd-navigation{visibility:hidden}'})
  const save=button(es?'Guardar gasto':'Save expense');await save.click();await panel.getByRole('alert').filter({hasText:'Isolated disconnect'}).waitFor();await save.click()
  await panel.getByRole('status').filter({hasText:es?'Gasto guardado.':'Expense saved.'}).waitFor();await shows('$1,200.00')
  assert.equal(writes[0].id,writes[1].id);assert.equal(ledger.entries.filter(entry=>entry.description==='Gel').length,1);assert.equal(ledger.entries.at(-1).unitCostCents,250)
  await button(es?/^Añadir: Hielo/:/^Add: Hielo/).click();await shows('$1,215.00');assert.equal(await button(es?/^Añadir: Hielo/:/^Add: Hielo/).count(),0);assert.equal(ledger.entries.at(-1).id,'cash-drawer-0001')
  await button(es?/^Quitar: Gel/:/^Remove: Gel/).click();await panel.getByLabel(es?'¿Por qué lo quitas?':'Why are you removing it?').fill('Duplicado');await button(es?'Quitar gasto':'Remove expense').click();await shows('$1,175.00')
  assert.equal(ledger.entries.at(-1).type,'void')
  // A fixed expense from last month repeats by itself, changes from today on and stops without losing its months.
  page.on('dialog',dialog=>void dialog.accept())
  await button(es?'Anotar un gasto':'Add an expense').click()
  await panel.getByLabel(es?'¿Qué pagaste?':'What did you pay for?').fill('Seguro');await panel.getByLabel(es?'Cantidad $':'Amount $').fill('50');await panel.getByLabel(es?'Fecha del pago':'Payment date').fill('2026-11-28')
  await panel.getByLabel(es?/Se repite todos los meses/:/Repeats every month/).check()
  if(shots)await panel.locator('.wf-money-form').screenshot({path:`${shots}/fijo-${width}-${theme}.png`,style:'.gd-navigation{visibility:hidden}'})
  await save.click();await panel.getByRole('status').filter({hasText:es?/Gasto fijo guardado/:/Fixed expense saved/}).waitFor();await shows('$950.00')
  await button(es?/^diciembre/:/^December/).click();await shows('$1,225.00')
  const fixed=panel.locator('section').filter({has:page.getByRole('heading',{name:es?/^Gastos fijos/:/^Fixed expenses/})});await fixed.getByText(es?/Próximo: 28 ene/:/Next: Jan 28/).waitFor()
  await fixed.getByRole('button',{name:es?/^Cambiar: Seguro/:/^Change: Seguro/}).click();await fixed.getByLabel(es?/Nueva cantidad/:/New amount/).fill('60')
  if(shots)await fixed.screenshot({path:`${shots}/fijos-${width}-${theme}.png`,style:'.gd-navigation{visibility:hidden}'})
  await fixed.getByRole('button',{name:es?'Guardar cantidad':'Save amount'}).click();await fixed.getByText('$60.00').first().waitFor();await shows('$1,225.00')
  for(const target of await fixed.locator('button:visible').all())assert((await target.boundingBox()).height>=43.9,'Touch targets stay at 44px')
  await button(es?/^Quitar: Seguro/:/^Remove: Seguro/).click();await panel.getByLabel(es?'¿Por qué lo quitas?':'Why are you removing it?').fill('Mes gratis');await button(es?'Quitar gasto':'Remove expense').click();await shows('$1,175.00');assert.equal(await fixed.count(),1)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
  await fixed.getByRole('button',{name:es?/^Detener: Seguro/:/^Stop: Seguro/}).click();await fixed.waitFor({state:'detached'})
  await button(es?/^noviembre/:/^November/).click();await shows('$950.00')
  // An expense already written this month becomes fixed without being counted twice.
  await button(es?/^diciembre/:/^December/).click();await shows('$1,175.00');await button(es?/^Repetir cada mes: Renta/:/^Repeat monthly: Renta/).click()
  await fixed.getByText(es?/Próximo: 1 ene/:/Next: Jan 1/).waitFor();await shows('$1,175.00');assert.equal(await button(es?/^Repetir cada mes: Renta/:/^Repeat monthly: Renta/).count(),0)
  if(shots)await panel.screenshot({path:`${shots}/dinero-fijo-${width}-${theme}.png`,style:'.gd-navigation{visibility:hidden}'})
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
  await button(es?'Meses anteriores':'Earlier months').click();await panel.getByText(es?/junio de 2026/i:/June 2026/).waitFor();await panel.getByText(es?'No hay gastos anotados en este mes.':'No expenses are written for this month.').waitFor()
  await button(es?'Meses siguientes':'Later months').click();await shows('$3,400.00')
  assert.equal(await page.locator('.wf-accounting').getByRole('button',{name:es?'Guardar gasto':'Save expense'}).count(),0,'Expenses are written in one place')
  assert.deepEqual(errors,[]);console.log(`PASS income against expenses: ${width} ${lang} ${theme} ${role}`)
  await context.close()
 }
} finally {await browser?.close();await server.close()}
