import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {selectPortalSection} from './qa-workspace-navigation.mjs'

// The home indicators must open exactly the rows they count. Fixtures only; never contacts live endpoints.
const server=await createServer({server:{host:'127.0.0.1',port:5247,strictPort:true}})
await server.listen()
const now=Date.parse('2026-12-30T14:20:00Z'),zone='America/Puerto_Rico'
const booking=(id,start,extra={})=>({transactionId:id,kind:'booking',status:'confirmed',paymentStatus:'paid',customer:{name:`Customer ${id}`,email:'customer@example.invalid',phone:''},items:[{name:'Service',quantity:1,unitAmount:2000}],amountTotal:2000,createdAt:'2026-12-20T12:00:00Z',start,end:new Date(Date.parse(start)+18e5).toISOString(),employeeId:'one',...extra})
const order=(id,extra={})=>({transactionId:id,kind:'order',status:'confirmed',paymentStatus:'paid',customer:{name:`Buyer ${id}`,email:'buyer@example.invalid',phone:''},items:[{name:'Item',quantity:1,unitAmount:1000}],amountTotal:1000,createdAt:'2026-12-30T12:00:00Z',...extra})
const today=[booking('done','2026-12-30T13:00:00Z',{status:'completed'}),booking('next','2026-12-30T15:00:00Z'),booking('late','2026-12-31T03:00:00Z')]
const others=[booking('gone','2026-12-30T16:00:00Z',{status:'cancelled'}),booking('tomorrow','2026-12-31T15:00:00Z')]
const older=Array.from({length:250},(_,index)=>booking(`old-${index}`,'2026-11-10T15:00:00Z',{status:'completed'}))
const orders=[order('paid'),order('due',{paymentStatus:'due'}),order('check',{status:'payment_review_required'})]
const product=(id,inventory)=>({id,type:'product',name:id,nameEn:id,nameEs:id,price:1000,active:true,trackInventory:true,inventory,lowStockThreshold:2})
const site={siteId:'today-fixture',slug:'today-fixture',status:'published',revision:1,business:{name:'Today fixture',category:'Barbershop',phone:'787-555-0100',locations:[]},design:{primary:'#0B1529',secondary:'#3C86F6',style:'Modern'},catalog:[product('Wax',1),product('Oil',9)],employees:[{id:'one',name:'Fixture professional',active:true,services:[],availability:{}}],hours:{},members:[],settings:{locale:'es',timezone:zone,currency:'USD'},paymentRules:{},googleCalendar:{},features:{},servicePlan:{code:'complimentary',billingModel:'complimentary',subscriptionStatus:'complimentary'}}
let browser
try {
 browser=await chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 // The last round leaves today out of the loaded history, as with more than 250 bookings.
 for(const [width,lang,full] of [[390,'es',false],[1280,'en',false],[390,'en',true]]) {
  const es=lang==='es',context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',reducedMotion:'reduce',timezoneId:zone})
  await context.clock.setFixedTime(new Date(now))
  await context.addInitScript(value=>localStorage.setItem('webfactory-language',value),lang)
  const page=await context.newPage(),errors=[],writes=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').at(-1)
   if(request.method()!=='GET')writes.push(name)
   let json={ok:true,orders:[],bookings:[],configuration:[],policies:{},entries:[],records:[],customers:[],receipts:[],movements:[],adjustments:[],rows:[],threads:[],calendars:[]}
   if(name==='portal-session')json={ok:true,user:{id:'today-user',email:'today@example.invalid',mfa:{required:false,enrolled:false}}}
   if(name==='portal-profile')json={ok:true,profile:{name:'Fixture owner',phone:'',language:lang,theme:'dark'},hasPhoto:false,revision:1,version:'x'}
   if(name==='client-admin')json=url.searchParams.has('siteId')?{ok:true,site,membership:{role:'owner'}}:{ok:true,sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name,status:'published'}]}
   if(name==='client-commerce-admin')json={ok:true,orders,bookings:full?older:[...today,...others]}
   if(name==='client-booking-agenda')json={ok:true,bookings:[...today,...others].filter(row=>Date.parse(row.start)>=Date.parse(url.searchParams.get('start'))&&Date.parse(row.start)<Date.parse(url.searchParams.get('end')))}
   if(name==='client-inventory-health')json={ok:true,checkedAt:new Date(now).toISOString(),heldCount:0,reviewCount:0,hiddenReviewCount:0,reservations:[],journal:{operationCount:0,reservationCount:0,bytes:0,nearCapacity:false,atCapacity:false,archivedOperations:0,archivedReservations:0},pos:{pointerCount:0,cleanupEligibleCount:0,reviewCount:0,hiddenCount:0,rows:[]}}
   await route.fulfill({json})
  })
  await page.goto('http://127.0.0.1:5247/client-admin')
  const card=caption=>page.locator('.pcard').filter({hasText:caption}),value=name=>name.locator('.pcard__value')
  const bookings=card(es?'Citas de hoy':'Appointments today'),review=card(es?'Por revisar':'To review'),stock=card(es?'Inventario bajo':'Low stock')
  await bookings.waitFor()
  await page.waitForFunction(()=>[...document.querySelectorAll('*')].some(node=>node.shadowRoot?.querySelector('.pcard__value')?.textContent==='3'))
  assert.deepEqual([await value(bookings).innerText(),await value(review).innerText(),await value(stock).innerText()],['3','2','1'])
  assert.match(await bookings.innerText(),/11:00.*Customer next/)
  if(width<700) {
   const top=selector=>page.locator(selector).first().evaluate(node=>node.getBoundingClientRect().top)
   assert(await top('.pb__cards')<await top('.pv-grid .pc'),'Phones show the work before the profile')
  }
  const home=()=>page.locator('.g-pagehead__title button').click()
  await bookings.click()
  // The schedule shows its loading state again whenever the history refreshes.
  await page.waitForFunction(()=>{const rows=[...document.querySelectorAll('.bp-appointment')];return rows.filter(row=>!row.textContent.includes('Customer gone')).length===3})
  assert.equal(await page.locator('.bp-views [aria-pressed=true]').innerText(),es?'Día':'Day')
  await page.locator('.bp-views button').nth(2).click()
  await page.locator('.bp-day-empty').first().waitFor()
  await home();await review.click()
  const status=page.locator('.wf-record-filters select').first()
  await status.waitFor();assert.equal(await status.inputValue(),'needs_review')
  assert.equal(await page.locator('.ca-transactions article').count(),2)
  await page.locator('.wf-record-filters button').click()
  assert.equal(await page.locator('.ca-transactions article').count(),3,'Clearing the filter returns every order')
  await home();await stock.click()
  const target=page.locator('[data-notice-id="low-stock"]')
  await target.waitFor();await page.waitForFunction(()=>document.activeElement?.dataset?.noticeId==='low-stock')
  if(!full) {
   await selectPortalSection(page,es?'Empleados':'Employees')
   const member=page.locator('[data-training="team-member"]').first(),warning=member.locator('[role=status]').filter({hasText:es?'Citas futuras':'Future appointments'})
   assert.equal(await warning.count(),0)
   await member.locator('input[type=checkbox]').first().uncheck()
   await warning.waitFor();assert.match(await warning.innerText(),/: 3/)
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
  assert.deepEqual(writes.filter(name=>/client-admin|commerce|booking/.test(name)),[],'Looking never writes');assert.deepEqual(errors,[])
  console.log(`PASS portal home opens the rows it counts: ${width} ${lang}${full?' beyond the loaded history':''}`)
  await context.close()
 }
} finally {await browser?.close();await server.close()}
