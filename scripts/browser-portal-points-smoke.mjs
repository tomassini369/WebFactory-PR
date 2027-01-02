import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {createPointsHandler} from '../netlify/functions/client-points.mjs'
import {employeeSiteView} from '../netlify/lib/commercial-access.mjs'
import {earnPoints,pointsCustomerId,savePointsRules} from '../netlify/lib/points.mjs'
import {quoteSaleDiscount} from '../netlify/lib/sale-discount.mjs'
import {selectPortalSection,posPart} from './qa-workspace-navigation.mjs'

// Points with the real rules and handler over an in-memory store. Fixtures only; never contacts live endpoints.
const port=Number(process.env.QA_PORT||5258),shots=process.env.QA_SHOTS,zone='America/Puerto_Rico',now=Date.parse('2026-12-30T18:20:00Z')
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
function memory() {
 const data=new Map()
 return {async get(key){return structuredClone(data.get(key)?.value??null)},async getWithMetadata(key){const row=data.get(key);return row?{data:structuredClone(row.value),etag:String(row.etag)}:null},
  async setJSON(key,value,{onlyIfMatch,onlyIfNew}={}){const row=data.get(key);if(onlyIfNew&&row||onlyIfMatch&&String(row?.etag)!==onlyIfMatch)return {modified:false};data.set(key,{value:structuredClone(value),etag:(row?.etag||0)+1});return {modified:true}},
  async *list({prefix}){yield {blobs:[...data.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))}}}
}
let browser
try {
 browser=await chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const [width,lang,theme,role] of [[320,'en','light','owner'],[390,'es','dark','owner'],[1440,'es','light','owner'],[390,'es','light','employee']]) {
  const es=lang==='es',t=(sp,en)=>es?sp:en,owner=role==='owner',membership=owner?{role}:{role,locationIds:[],capabilities:['overview','pos','collect'],permissions:{pos:true,collect:true}}
  const site={siteId:'points-fixture',slug:'points-fixture',status:'published',revision:1,business:{name:'Barbería QA',category:'Barbershop',phone:'787-555-0100',locations:[]},design:{primary:'#0B1529',secondary:'#3C86F6',style:'Modern'},catalog:[{id:'gel',type:'product',name:'Gel',nameEn:'Gel',nameEs:'Gel',price:12,active:true}],employees:[],hours:{},members:[],settings:{locale:'es',timezone:zone,currency:'USD'},taxConfig:{enabled:false},paymentRules:{methods:{}},features:{commerce:true,bookings:true},bookingRules:{},servicePlan:{tier:'standard'}}
  const store=memory(),handler=createPointsHandler({getStore:()=>store,clock:()=>now,authorize:async()=>({site,membership})}),sold=[],asked=[]
  const ana={name:'Ana Fixture',email:'ana@example.invalid',phone:''},id=pointsCustomerId(ana)
  const earn=(transactionId,subtotal)=>earnPoints(site.siteId,{transactionId,subtotal,paidAt:new Date(now).toISOString(),customer:ana},id,store)
  const rules={enabled:true,perDollar:10,rewardPoints:100,rewardCents:500,expiryMonths:12}
  if(!owner){await savePointsRules(store,site,rules,now-1000);await earn('before',2500)}
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',timezoneId:zone})
  await context.clock.setFixedTime(new Date(now))
  await context.addInitScript(([value,mode])=>{localStorage.setItem('webfactory-language',value);for(const key of ['platform','client','admin'])localStorage.setItem('webfactory-theme-v3-'+key,mode)},[lang,theme])
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept())
  await page.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').at(-1),query=url.searchParams,body=request.method()==='GET'?null:request.postDataJSON()
   let json={ok:true,orders:[],bookings:[],configuration:[],policies:{},entries:[],records:[],customers:[],receipts:[],movements:[],adjustments:[],rows:[],threads:[],calendars:[],requests:[],jobs:[]},status=200
   if(name==='portal-session')json={ok:true,user:{id:'points-user',email:'points@example.invalid',mfa:{required:false,enrolled:true}}}
   if(name==='portal-profile')json={ok:true,profile:{name:'Fixture',phone:'',language:lang,theme},hasPhoto:false,revision:1,version:'x'}
   if(name==='client-admin')json=query.has('siteId')?{ok:true,site:owner?site:employeeSiteView(site,membership),membership}:{ok:true,sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name,status:'published'}]}
   if(name==='client-cash-register')json={ok:true,register:{manager:owner,open:null,last:null,totals:null,outside:null}}
   if(name==='client-v3-admin'&&query.get('collection')==='customers')json={ok:true,records:[{customerId:id,...ana,totalSpent:2500,orderCount:1,bookingCount:0}]}
   if(name==='client-points') {
    if(body)asked.push(body.action)
    const response=await handler(new Request(url,{method:request.method(),headers:{Origin:url.origin},...(body?{body:JSON.stringify(body)}:{})}));status=response.status;json=await response.json()
   }
   if(name==='client-pos-sale-idempotent')try {
    const subtotal=body.items.reduce((sum,item)=>sum+item.quantity*1200,0),transactionId='txn-'+sold.length,sale={subtotal,customer:body.customer,transactionId,now},discount=await quoteSaleDiscount(store,site,body,sale)
    await discount.hold(sale);await store.setJSON(`${site.siteId}/transactions/${transactionId}.json`,{paymentStatus:'paid_in_person'});await earn(transactionId,subtotal-discount.cents);sold.push(discount.cents);json={ok:true,receiptId:'r-1'}
   }catch(error){status=error.status||500;json={ok:false,message:error.message}}
   await route.fulfill({status,json})
  })
  await page.goto(`http://127.0.0.1:${port}/client-admin`);await page.locator('.gd-client-dashboard').waitFor()
  const panel=page.locator('.wf-points'),marketing=t('Promoción','Marketing'),fits=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
  const touch=async scope=>{for(const target of await scope.locator('button:visible,select:visible').all())assert((await target.boundingBox()).height>=43.9,'Touch targets stay at 44px')}
  if(owner) {
   await selectPortalSection(page,marketing);await panel.getByText(t('Todavía no los has activado','Not turned on yet')).waitFor()
   await panel.getByRole('button',{name:t('Configurar puntos','Set up points')}).click();const perDollar=panel.getByLabel(t('Puntos por cada $1','Points for each $1'))
   await panel.getByText(t('Devuelves 5% de lo que compra','You give back 5% of what they buy')).waitFor()
   if(shots)await panel.screenshot({path:`${shots}/configurar-${width}-${theme}.png`,style:'.gd-navigation{visibility:hidden}'})
   await panel.getByLabel(t('Valor de la recompensa $','Reward value $')).fill('200');await panel.getByRole('button',{name:t('Guardar y activar','Save and turn on')}).click();await panel.getByRole('alert').filter({hasText:/devuelve más/}).waitFor()
   await panel.getByLabel(t('Valor de la recompensa $','Reward value $')).fill('5');await perDollar.fill('10');await touch(panel);await fits()
   await panel.getByRole('button',{name:t('Guardar y activar','Save and turn on')}).click();await panel.getByText(t('10 por cada $1 · 100 puntos = $5.00','10 for each $1 · 100 points = $5.00')).waitFor();await earn('before',2500)
  }
  await selectPortalSection(page,'POS')
  const pos=page.locator('.pos-workspace'),points=pos.locator('.pos-points'),totals=pos.locator('.pos-totals'),product=pos.locator('.pos-product').first(),email=pos.getByLabel('Email')
  const charge=async()=>{await posPart(page,'sale');await pos.locator('.pos-order').getByRole('button',{name:es?/^(Cobrar|Registrar|Completar|Confirmar)/:/^(Charge|Record|Complete|Confirm)/}).click()}
  const add=async()=>{await posPart(page,'catalog');await product.click();await posPart(page,'details')}
  await add();await email.fill('new@example.invalid');await points.filter({hasText:t('Le faltan 100 para $5.00','100 more for $5.00')}).waitFor()
  await email.fill('ana@example.invalid');await points.filter({hasText:t('Tiene 250 puntos','Has 250 points')}).waitFor()
  await points.getByRole('button',{name:t('Usar 200 puntos · −$10.00','Use 200 points · −$10.00')}).click();await posPart(page,'sale');await totals.filter({hasText:'−$10.00'}).filter({hasText:'$2.00'}).waitFor();await posPart(page,'details')
  assert(await pos.locator('#pos-coupon-code').isDisabled(),'Points and another discount never add up');if(owner)assert(await pos.getByLabel(t('Descuento $','Discount $')).isDisabled())
  if(shots)await pos.locator('.pos-details').screenshot({path:`${shots}/caja-${width}-${theme}-${role}.png`,style:'.gd-navigation{visibility:hidden}'})
  await touch(points);await fits()
  await points.getByRole('button',{name:t(/^Quitar puntos/,/^Remove points/)}).click();await posPart(page,'sale');await totals.filter({hasText:'−$10.00'}).waitFor({state:'detached'});await posPart(page,'details');await points.getByRole('button',{name:t(/^Usar 200/,/^Use 200/)}).click()
  await charge();await page.waitForFunction(()=>!document.querySelector('.pos-order-lines'));assert.deepEqual(sold,[1000]);assert.equal(await points.count(),0,'The next sale starts without a customer')
  // 50 left plus 20 for the $2 that was paid.
  await add();await email.fill('ana@example.invalid');await points.filter({hasText:t('Tiene 70 puntos','Has 70 points')}).waitFor()
  if(owner) {
   await selectPortalSection(page,t('Ver clientes','View customers'));await page.locator('.wf-rows article').filter({hasText:'Ana Fixture'}).filter({hasText:t(/70\s*Puntos/,/70\s*Points/)}).waitFor();await fits()
   if(shots)await page.locator('[data-training="customers"]').screenshot({path:`${shots}/clientes-${width}-${theme}.png`,style:'.gd-navigation{visibility:hidden}'})
   await selectPortalSection(page,marketing);await panel.locator('article').filter({hasText:t('Descuentos ya usados','Discounts already used')}).filter({hasText:'$10.00'}).waitFor();await panel.locator('article').filter({hasText:t('Puntos sin usar','Unused points')}).filter({hasText:'70'}).waitFor();await touch(panel);await fits()
   if(shots)await panel.screenshot({path:`${shots}/puntos-${width}-${theme}.png`,style:'.gd-navigation{visibility:hidden}'})
   await panel.getByRole('button',{name:t('Apagar','Turn off')}).click();await panel.getByText(t('Los saldos se conservan.','Balances are kept.')).waitFor()
   await selectPortalSection(page,'POS');if(!await pos.locator('.pos-order-lines').count())await add();else await posPart(page,'details')
   asked.length=0;await email.fill('');await email.fill('ana@example.invalid');await page.waitForTimeout(900);assert.equal(await points.count(),0,'Nothing about points while they are off')
  }
  assert.equal(await panel.count(),0);assert.deepEqual(errors,[]);console.log(`PASS points: ${width} ${lang} ${theme} ${role}`)
  await context.close()
 }
} finally {await browser?.close();await server.close()}
