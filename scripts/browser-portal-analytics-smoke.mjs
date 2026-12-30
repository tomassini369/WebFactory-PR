import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {businessAnalytics} from '../shared/business-analytics.mjs'
import {measureReadingPixels} from './qa-neutral-reading.mjs'
import {selectPortalSection} from './qa-workspace-navigation.mjs'

// Every figure in the results screen opens the records it adds up. Fixtures only; never contacts live endpoints.
const port=Number(process.env.QA_PORT||5248),shots=process.env.QA_SHOTS
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
const now=Date.parse('2026-12-30T18:20:00Z'),zone='America/Puerto_Rico',day=864e5
const people=['Ana','Luis','Karla','Pedro','Nora'],methods=[{paymentMethod:'cash'},{paymentMethod:'manual_ath'},{stripePaymentIntentId:'pi_fixture'},{paymentMethod:'cash_ath',cashCents:1000,athCents:1500}]
const records=Array.from({length:60},(_,index)=>{
 const booking=index%3===0,at=new Date(now-(index%40)*day-(index%6)*36e5).toISOString()
 return {siteId:'analytics-fixture',transactionId:'fixture-'+index,kind:booking?'booking':'order',status:booking?['completed','no_show','cancelled','completed'][index/3%4]:'completed',paymentStatus:'paid',amountTotal:2500,createdAt:at,
  customer:{name:people[index%5]+' (fixture)',email:people[index%5]+(index>30?'':index)+'@example.invalid',phone:''},items:[{name:booking?'Haircut':'Hair wax',quantity:1,unitAmount:2500}],...(booking?{start:at,bookingTotalCents:3000}:{}),...methods[index%4],...(index===2?{status:'partially_refunded',refundedAmount:900}:{})}
})
const site={siteId:'analytics-fixture',slug:'analytics-fixture',status:'published',revision:1,business:{name:'Analytics fixture',category:'Barbershop',phone:'787-555-0100',locations:[]},design:{primary:'#0B1529',secondary:'#3C86F6',style:'Modern'},catalog:[],employees:[],hours:{},members:[],settings:{locale:'es',timezone:zone,currency:'USD'},paymentRules:{},googleCalendar:{},features:{},servicePlan:{code:'complimentary',billingModel:'complimentary',subscriptionStatus:'complimentary'}}
const accounting={from:'',to:'',employees:[],sales:[],expenses:[],inventory:[],work:[],entries:[],summary:{estimatedRevenueCents:0,salaryCents:0,operatingCents:0,materialsCents:0,purchaseCents:0,estimatedResultCents:0}}
let browser
try {
 browser=await chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const [width,lang,theme] of [[320,'en','light'],[390,'es','dark'],[768,'en','dark'],[1440,'es','light']]) {
  const es=lang==='es',context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',timezoneId:zone})
  await context.clock.setFixedTime(new Date(now))
  await context.addInitScript(([value,mode])=>{localStorage.setItem('webfactory-language',value);for(const key of ['platform','client','admin'])localStorage.setItem('webfactory-theme-v3-'+key,mode)},[lang,theme])
  const page=await context.newPage(),errors=[],writes=[];let fail=false
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').at(-1),query=url.searchParams
   if(request.method()!=='GET')writes.push(name)
   let json={ok:true,orders:[],bookings:[],configuration:[],policies:{},entries:[],records:[],customers:[],receipts:[],movements:[],adjustments:[],rows:[],threads:[],calendars:[],jobs:[]}
   if(name==='portal-session')json={ok:true,user:{id:'analytics-user',email:'analytics@example.invalid',mfa:{required:false,enrolled:false}}}
   if(name==='portal-profile')json={ok:true,profile:{name:'Fixture owner',phone:'',language:lang,theme},hasPhoto:false,revision:1,version:'x'}
   if(name==='client-admin')json=query.has('siteId')?{ok:true,site,membership:{role:'owner'}}:{ok:true,sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name,status:'published'}]}
   if(name==='client-business-accounting')json={ok:true,revision:0,report:accounting}
   if(name==='client-analytics') {
    if(fail)return route.fulfill({status:503,json:{ok:false,message:'Fixture outage'}})
    json={ok:true,report:businessAnalytics(records,{from:query.get('from'),to:query.get('to'),timeZone:zone,now})}
   }
   await route.fulfill({json})
  })
  await page.goto(`http://127.0.0.1:${port}/client-admin`);await page.locator('.gd-client-dashboard').waitFor()
  await selectPortalSection(page,es?'Resultados':'Business results')
  const panel=title=>page.locator('.wf-analytics').filter({has:page.getByRole('heading',{name:title,exact:true})}),metrics=page.locator('.wf-analytics .ca-v3-metrics article')
  const usd=cents=>new Intl.NumberFormat(es?'es-PR':'en-US',{style:'currency',currency:'USD'}).format(cents/100),same=(a,b)=>assert.equal(a.replace(/\s/g,' '),b.replace(/\s/g,' '))
  const check=async (from,to)=>{
   const report=businessAnalytics(records,{from,to,timeZone:zone,now})
   await page.waitForFunction(text=>document.querySelector('.wf-analytics .ca-v3-metrics strong')?.textContent.replace(/\s/g,' ')===text,usd(report.totals.netCents).replace(/\s/g,' '))
   same(await metrics.nth(1).locator('strong').innerText(),String(report.totals.count));same(await metrics.nth(3).locator('strong').innerText(),usd(report.totals.refundCents))
   return report
  }
  const report=await check('2026-12-24','2026-12-30')
  assert(report.totals.refundCents===900&&report.bookings.no_show>0)
  // Opening a figure lists as many records as it counts.
  await metrics.nth(1).getByRole('button').click()
  assert.match(await page.locator('.wf-an-detail h3').innerText(),new RegExp('· '+report.totals.count+'$'))
  await page.locator('.wf-an-detail').getByRole('button',{name:es?'Cerrar':'Close'}).click();assert.equal(await page.locator('.wf-an-detail').count(),0)
  const bookings=panel(es?'Resultado de las citas':'Appointment results'),absent=bookings.getByRole('button').filter({hasText:es?'Ausencias':'No-shows'})
  same(await absent.locator('strong').innerText(),String(report.bookings.no_show));await absent.click()
  assert.equal(await bookings.locator('.wf-an-detail li').count(),report.bookings.no_show)
  const paid=panel(es?'Métodos de pago':'Payment methods')
  same(await paid.locator('li strong').nth(1).innerText(),usd(report.methods.ath))
  const busy=panel(es?'Días y horas más ocupados':'Busiest days and hours'),byDay=report.busy.map(hours=>hours.reduce((a,b)=>a+b,0)),top=byDay.indexOf(Math.max(...byDay))
  await busy.locator('.wf-data-chart').first().getByRole('button').nth(top).click()
  await busy.locator('.wf-data-chart').nth(1).getByRole('button').first().waitFor()
  const counts=await busy.locator('.wf-data-chart').nth(1).locator('.wf-data-chart-amount').allInnerTexts();assert.equal(counts.reduce((sum,value)=>sum+Number(value),0),byDay[top],'A day opens its own hours')
  await busy.locator('.wf-data-chart').nth(1).getByRole('button').nth(counts.findIndex(value=>value!=='0')).click()
  assert.equal(await busy.locator('.wf-an-detail li').count(),Number(counts.find(value=>value!=='0')))
  // The chosen bar and the readout under it stay readable on the glass panel.
  for(const readout of await busy.locator('.wf-data-chart-detail').all()) {
   // Centered, so the floating dock is not what gets measured.
   await readout.evaluate(node=>node.scrollIntoView({block:'center'}))
   for(const sample of await measureReadingPixels(page,readout,'span,strong'))assert(sample.ratio>=4.5,`Chart readout contrast: ${JSON.stringify(sample)}`)
  }
  if(shots)await page.locator('.gd-client-work').screenshot({path:`${shots}/analitica-${width}-${theme}.png`})
  const periods=page.locator('.wf-an-periods button')
  await periods.nth(0).click();await check('2026-12-30','2026-12-30')
  await periods.nth(2).click();const month=await check('2026-12-01','2026-12-30')
  assert.equal(await page.locator('.wf-analytics').first().locator('.wf-data-chart-bars button').count(),month.chart.points.length)
  if(shots)await page.locator('.wf-analytics').first().screenshot({path:`${shots}/mes-${width}-${theme}.png`})
  await periods.nth(3).click()
  await page.locator('.wf-an-dates input').first().fill('2026-10-01');await page.locator('.wf-an-dates input').nth(1).fill('2026-12-15');await page.locator('.wf-an-dates button').click()
  await check('2026-10-01','2026-12-15')
  for(const target of await page.locator('.wf-an-periods button,.wf-an-bars button,.wf-an-see').all())assert((await target.boundingBox()).height>=43.9,'Touch targets stay at 44px')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
  fail=true;await periods.nth(1).click();const alert=page.locator('.wf-analytics [role=alert]');await alert.waitFor();assert.equal(await metrics.count(),0,'A failed read never shows figures')
  fail=false;await alert.getByRole('button').click();await check('2026-12-24','2026-12-30')
  assert.deepEqual(writes.filter(name=>/client-|commerce/.test(name)),[],'Looking never writes');assert.deepEqual(errors,[])
  console.log(`PASS business results open the records they add up: ${width} ${lang} ${theme}`)
  await context.close()
 }
} finally {await browser?.close();await server.close()}
