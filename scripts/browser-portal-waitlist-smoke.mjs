import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'

// A cancelled time with people waiting is shown on the home and opens its list. Fixtures only; never contacts live endpoints.
const port=Number(process.env.QA_PORT||5250),shots=process.env.QA_SHOTS,zone='America/Puerto_Rico'
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
const now=Date.parse('2026-12-30T14:20:00Z')
const site={siteId:'waitlist-fixture',slug:'waitlist-fixture',status:'published',revision:1,business:{name:'Waitlist fixture',category:'Barbershop',phone:'787-555-0100',locations:[]},design:{primary:'#0B1529',secondary:'#3C86F6',style:'Modern'},catalog:[],employees:[],hours:{},members:[],settings:{locale:'es',timezone:zone,currency:'USD',waitlistEnabled:true},paymentRules:{methods:{}},features:{commerce:true,bookings:true},bookingRules:{}}
let browser
try {
 browser=await chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const [width,lang,theme,role] of [[320,'en','light','owner'],[390,'es','dark','owner'],[1440,'es','light','owner'],[390,'es','dark','employee']]) {
  const es=lang==='es',context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',timezoneId:zone})
  await context.clock.setFixedTime(new Date(now))
  await context.addInitScript(([value,mode])=>{localStorage.setItem('webfactory-language',value);for(const key of ['platform','client','admin'])localStorage.setItem('webfactory-theme-v3-'+key,mode)},[lang,theme])
  const page=await context.newPage(),errors=[],posts=[];let asked=0,filled=false
  const person=(id,name,notice)=>({id,name,email:name.toLowerCase()+'@example.invalid',service:{es:'Recorte y barba',en:'Haircut and beard'},notice})
  let openings=[{bookingId:'freed-one',start:'2026-12-31T15:00:00.000Z',employee:'Alex (fixture)',location:'',people:[person('a','Ana','sent'),person('b','Luis','waiting')]},{bookingId:'freed-two',start:'2027-01-02T18:30:00.000Z',employee:'Alex (fixture)',location:'',people:[person('b','Luis','other')]}]
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').at(-1),query=url.searchParams
   let json={ok:true,orders:[],bookings:[],configuration:[],policies:{},entries:[],records:[],customers:[],receipts:[],movements:[],adjustments:[],rows:[],threads:[],calendars:[],requests:[]}
   if(name==='portal-session')json={ok:true,user:{id:'waitlist-user',email:'waitlist@example.invalid',mfa:{required:false,enrolled:true}}}
   if(name==='portal-profile')json={ok:true,profile:{name:'Fixture',phone:'',language:lang,theme},hasPhoto:false,revision:1,version:'x'}
   if(name==='client-admin')json=query.has('siteId')?{ok:true,site,membership:role==='owner'?{role}:{role,capabilities:['overview','bookings'],permissions:{}}}:{ok:true,sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name,status:'published'}]}
   if(name==='client-booking-waitlist') {
    if(request.method()==='POST') {const body=request.postDataJSON();posts.push(body);if(!filled)openings[0].people[1].notice='sent';json={ok:true,offered:filled?0:1}}
    else if(query.get('openings')){asked++;json={ok:true,openings,more:false}}
   }
   await route.fulfill({json})
  })
  await page.goto(`http://127.0.0.1:${port}/client-admin`);await page.locator('.gd-client-dashboard').waitFor();await page.locator('.pcard').first().waitFor()
  const tile=page.locator('.pcard').filter({hasText:es?'Espacios por llenar':'Times to fill'})
  if(role==='employee') {
   await page.waitForTimeout(1200);assert.equal(asked,0,'Employees never ask for contacts');assert.equal(await tile.count(),0)
   assert.deepEqual(errors,[]);console.log(`PASS freed times and people waiting: ${width} ${lang} ${theme} ${role}`);await context.close();continue
  }
  await tile.waitFor();assert.equal(await tile.locator('.pcard__value').innerText(),'2');assert.match(await tile.innerText(),es?/2 personas esperan/:/2 people waiting/)
  if(shots){await tile.scrollIntoViewIfNeeded();await page.screenshot({path:`${shots}/inicio-${width}-${theme}.png`})}
  await tile.click()
  const panel=page.locator('.wf-openings');await panel.waitFor();await page.waitForFunction(()=>document.activeElement?.dataset?.noticeId==='waitlist-openings')
  assert.match(await panel.locator('h3').first().innerText(),es?/jueves, 31 de diciembre.*11:00/i:/Thursday, December 31.*11:00/)
  assert.equal(await panel.getByRole('button',{name:es?'Avisar por email':'Notify by email'}).count(),1,'Only a time with someone not notified offers the button')
  if(shots)await panel.screenshot({path:`${shots}/espacios-${width}-${theme}.png`})
  await panel.getByRole('button',{name:es?'Avisar por email':'Notify by email'}).click();await panel.getByRole('status').waitFor()
  assert.deepEqual(posts,[{siteId:site.siteId,action:'offer',bookingId:'freed-one'}]);assert.equal(await panel.getByRole('button',{name:es?'Avisar por email':'Notify by email'}).count(),0)
  for(const target of await panel.locator('button:visible,a:visible').all())assert((await target.boundingBox()).height>=43.9,'Touch targets stay at 44px')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
  // Once the times are taken, the notice goes away on its own.
  openings=[];filled=true;await page.locator('.g-pagehead__title button').click();await page.locator('.pcard').first().waitFor();await tile.waitFor({state:'detached'})
  assert.equal(posts.length,1);assert.deepEqual(errors,[]);console.log(`PASS freed times and people waiting: ${width} ${lang} ${theme} ${role}`)
  await context.close()
 }
} finally {await browser?.close();await server.close()}
