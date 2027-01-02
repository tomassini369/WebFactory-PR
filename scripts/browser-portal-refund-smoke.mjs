import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {manualRefundLeft} from '../shared/refunds.mjs'
import {selectPortalSection} from './qa-workspace-navigation.mjs'

// Refunds made by hand: the dialog, what it sends and what it says. Fixtures only; never contacts live endpoints.
const port=Number(process.env.QA_PORT||5259),shots=process.env.QA_SHOTS,zone='America/Puerto_Rico',now=Date.parse('2026-12-30T18:20:00Z')
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
let browser
try {
 browser=await chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const [width,lang,theme] of [[320,'en','light'],[390,'es','dark'],[1440,'es','light']]) {
  const es=lang==='es',t=(sp,en)=>es?sp:en,membership={role:'owner'}
  const order=(transactionId,extra)=>({siteId:'refund-fixture',transactionId,kind:'order',customer:{name:'Cliente '+transactionId,email:'',phone:''},items:[{name:'Gel',quantity:1,unitAmount:2000}],amountTotal:2000,currency:'usd',paymentStatus:'paid_in_person',status:'completed',createdAt:new Date(now-6e4).toISOString(),...extra})
  const orders=[order('cash',{paymentMethod:'cash'}),order('ath',{paymentProvider:'ath_movil',paymentMethod:'ath_movil',paymentStatus:'paid'}),order('card',{paymentStatus:'paid',stripePaymentIntentId:'pi_fixture'}),order('split',{paymentStatus:'paid',paymentMethod:'cash_qr',splitMethod:'cash',manualCents:500,stripeCents:1500}),order('due',{paymentStatus:'due',source:'in_person_order'})]
  const site={siteId:'refund-fixture',slug:'refund-fixture',status:'published',revision:1,business:{name:'Barbería QA',category:'Barbershop',phone:'787-555-0100',locations:[]},design:{primary:'#0B1529',secondary:'#3C86F6',style:'Modern'},catalog:[{id:'gel',type:'product',name:'Gel',nameEn:'Gel',nameEs:'Gel',price:12,active:true}],employees:[],hours:{},members:[],settings:{locale:'es',timezone:zone,currency:'USD'},taxConfig:{enabled:false},paymentRules:{methods:{}},features:{commerce:true,bookings:true},bookingRules:{},servicePlan:{tier:'standard'}}
  const sent=[];let lost=true
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',timezoneId:zone})
  await context.clock.setFixedTime(new Date(now))
  await context.addInitScript(([value,mode])=>{localStorage.setItem('webfactory-language',value);for(const key of ['platform','client','admin'])localStorage.setItem('webfactory-theme-v3-'+key,mode)},[lang,theme])
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept())
  await page.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').at(-1),query=url.searchParams,body=request.method()==='GET'?null:request.postDataJSON()
   let json={ok:true,orders:[],bookings:[],configuration:[],policies:{},entries:[],records:[],customers:[],receipts:[],movements:[],adjustments:[],rows:[],threads:[],calendars:[],requests:[],jobs:[]},status=200
   if(name==='portal-session')json={ok:true,user:{id:'refund-user',email:'refund@example.invalid',mfa:{required:false,enrolled:true}}}
   if(name==='portal-profile')json={ok:true,profile:{name:'Fixture',phone:'',language:lang,theme},hasPhoto:false,revision:1,version:'x'}
   if(name==='client-admin')json=query.has('siteId')?{ok:true,site,membership}:{ok:true,sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name,status:'published'}]}
   if(name==='client-cash-register')json={ok:true,register:{manager:true,open:null,last:null,totals:null,outside:null}}
   if(name==='client-commerce-admin'&&!body)json={ok:true,orders,bookings:[]}
   else if(name==='client-commerce-admin') {
    assert.equal(body.action,'record_refund');sent.push(body)
    const row=orders.find(item=>item.transactionId===body.transactionId),refundId='refund_'+body.requestId
    if(!row.refundHistory?.some(entry=>entry.refundId===refundId)) {
     assert(body.amountCents<=manualRefundLeft(row));row.refundedAmount=(row.refundedAmount||0)+body.amountCents;row.manualRefunds={cash:0,ath:0,...row.manualRefunds};row.manualRefunds[body.method]+=body.amountCents
     row.status=row.refundedAmount>=row.amountTotal?'refunded':'partially_refunded';row.refundHistory=[...(row.refundHistory||[]),{refundId,...(body.method==='cash'?{drawer:'written'}:{athConfirmed:false})}]
    }
    // The first answer is lost after the refund was saved.
    if(lost){lost=false;return route.fulfill({status:500,json:{ok:false,message:'Isolated lost answer'}})}
    json={ok:true,record:row}
   }
   await route.fulfill({status,json})
  })
  await page.goto(`http://127.0.0.1:${port}/client-admin`);await page.locator('.gd-client-dashboard').waitFor();await selectPortalSection(page,t('Ver órdenes','View orders'))
  const row=id=>page.locator('.ca-transactions article').filter({hasText:'Cliente '+id}),sheet=page.locator('dialog.wf-rs'),dialog=page.locator('dialog.wf-refund'),amount=dialog.getByLabel(t('Cantidad $','Amount $')),save=dialog.getByRole('button',{name:t('Registrar reembolso','Record refund')})
  // Refunds live in the panel of each order, apart from the everyday actions.
  const open=async id=>{await row(id).getByRole('button',{name:t('Gestionar','Manage')+' Cliente '+id,exact:true}).click();await sheet.waitFor()},closeSheet=async()=>{await page.keyboard.press('Escape');await sheet.waitFor({state:'detached'})}
  const manual=sheet.getByRole('button',{name:t('Registrar reembolso','Record refund')}),offered=async id=>{await open(id);const count=await manual.count();await closeSheet();return count},record=async id=>{await open(id);await manual.click();await sheet.waitFor({state:'detached'})}
  await row('cash').waitFor();assert.equal(await offered('card'),0,'Card payments are refunded by Stripe');assert.equal(await offered('due'),0)
  await open('split');assert.equal(await sheet.getByRole('button',{name:t('Reembolsar','Refund'),exact:true}).count(),1);assert.equal(await manual.count(),1);await closeSheet()
  await record('split');await dialog.filter({hasText:'$5.00'}).waitFor();assert.equal(await amount.inputValue(),'5.00');await dialog.getByRole('button',{name:t('Cancelar','Cancel')}).click();await dialog.waitFor({state:'detached'});assert.deepEqual(sent,[])
  await record('cash');assert.equal(await dialog.getByLabel(t('Cómo lo devolviste','How you gave it back')).inputValue(),'cash');await dialog.getByText(t('Esto no envía dinero.','This does not send money.')).waitFor()
  await amount.fill('25');await save.click();assert.deepEqual(sent,[],'More than what was paid is never sent')
  await amount.fill('7.50');await dialog.getByLabel(t('Motivo (opcional)','Reason (optional)')).fill('Prueba')
  for(const target of await dialog.locator('button,input,select').all())assert((await target.boundingBox()).height>=43.9,'Touch targets stay at 44px')
  const box=await dialog.boundingBox();assert(box.x>=0&&box.x+box.width<=width);assert.equal(await dialog.evaluate(node=>node.scrollWidth-node.clientWidth),0)
  if(shots)await page.screenshot({path:`${shots}/reembolso-${width}-${theme}.png`})
  await save.click();await dialog.getByRole('alert').waitFor();assert(await amount.isDisabled(),'An unanswered refund is repeated as it was')
  await save.click();await dialog.waitFor({state:'detached'});assert.equal(sent.length,2);assert.deepEqual(sent[0],sent[1]);assert.deepEqual([sent[0].method,sent[0].amountCents],['cash',750])
  await page.getByText(t('Se restó de la caja abierta.','It was taken off the open register.')).first().waitFor();await row('cash').filter({hasText:t('Reembolsado: $7.50','Refunded: $7.50')}).waitFor()
  await record('ath');assert.equal(await dialog.getByLabel(t('Cómo lo devolviste','How you gave it back')).inputValue(),'ath');await save.click();await dialog.waitFor({state:'detached'})
  await page.getByText(t('ATH Móvil todavía no lo muestra.','ATH Móvil does not show it yet.')).first().waitFor();await dialog.waitFor({state:'detached'});assert.equal(await offered('ath'),0)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);assert.deepEqual(errors,[]);console.log(`PASS refunds by hand: ${width} ${lang} ${theme}`)
  await context.close()
 }
} finally {await browser?.close();await server.close()}
