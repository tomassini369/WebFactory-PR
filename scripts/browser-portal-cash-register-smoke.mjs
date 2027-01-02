import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {changeRegister,closingView,registerView} from '../shared/cash-register.mjs'
import {selectPortalSection,posPart} from './qa-workspace-navigation.mjs'

// A full shift: open, move cash, close and review it. Fixtures only; never contacts live endpoints.
const port=Number(process.env.QA_PORT||5249),shots=process.env.QA_SHOTS,zone='America/Puerto_Rico'
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
const start=Date.parse('2026-12-30T13:00:00Z')
const site={siteId:'cash-fixture',slug:'cash-fixture',status:'published',revision:1,business:{name:'Cash fixture',category:'Barbershop',phone:'787-555-0100',locations:[]},design:{primary:'#0B1529',secondary:'#3C86F6',style:'Modern'},catalog:[{id:'cut',type:'service',name:'Haircut',price:25,active:true}],employees:[],hours:{},members:[],settings:{locale:'es',timezone:zone,currency:'USD'},paymentRules:{methods:{}},features:{commerce:true,bookings:true},bookingRules:{}}
const sale=(id,extra)=>({siteId:site.siteId,transactionId:id,kind:'order',status:'completed',paymentStatus:'paid_in_person',paymentMethod:'cash',amountTotal:2500,createdAt:new Date(start+36e5).toISOString(),customer:{name:'Luis (fixture)'},items:[],...extra})
let browser
try {
 browser=await chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const [width,lang,theme,role] of [[320,'en','light','owner'],[390,'es','dark','owner'],[390,'es','light','employee'],[1440,'es','light','owner']]) {
  const es=lang==='es',owner=role==='owner',context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',timezoneId:zone})
  let now=start;await context.clock.setFixedTime(new Date(start+72e5))
  await context.addInitScript(([value,mode])=>{localStorage.setItem('webfactory-language',value);for(const key of ['platform','client','admin'])localStorage.setItem('webfactory-theme-v3-'+key,mode)},[lang,theme])
  const page=await context.newPage(),errors=[],requests=[],records=[];let register=null,drop=false
  const closings=[];page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').at(-1),query=url.searchParams
   let json={ok:true,orders:[],bookings:[],configuration:[],policies:{},entries:[],records:[],customers:[],receipts:[],movements:[],adjustments:[],rows:[],threads:[],calendars:[],jobs:[]},status=200
   if(name==='portal-session')json={ok:true,user:{id:'cash-user',email:'cash@example.invalid',mfa:{required:false,enrolled:false}}}
   if(name==='portal-profile')json={ok:true,profile:{name:'Fixture',phone:'',language:lang,theme},hasPhoto:false,revision:1,version:'x'}
   if(name==='client-admin')json=query.has('siteId')?{ok:true,site,membership:owner?{role}:{role,capabilities:['overview','pos','collect'],permissions:{pos:true,collect:true}}}:{ok:true,sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name,status:'published'}]}
   if(name==='client-cash-register')try {
    if(query.get('history'))json={ok:true,closings:closings.map(closingView)}
    else {
     if(request.method()==='POST') {
      const input=request.postDataJSON();requests.push(input);now=input.action==='open'?start:start+72e5
      const change=changeRegister(register,input,{records,now,actor:{id:'cash-user',name:'Ana (fixture)'},manager:owner});register=change.register
      if(change.changed&&input.action==='close')closings.unshift(register.last)
      // The server saved it, but the answer was lost on the way.
      if(drop){drop=false;return route.abort()}
     }
     json={ok:true,register:registerView(register,{records:query.get('detail')||request.method()==='POST'?records:null,now:start+72e5,manager:owner})}
    }
   }catch(error){status=error.status||500;json={ok:false,message:error.message}}
   await route.fulfill({status,json})
  })
  await page.goto(`http://127.0.0.1:${port}/client-admin`);await page.locator('.gd-client-dashboard').waitFor()
  await selectPortalSection(page,'POS');await posPart(page,'cash')
  const cash=page.locator('.wf-cash'),button=name=>cash.getByRole('button',{name,exact:true}),amount=cash.locator('input[inputmode=decimal]')
  const shot=async name=>{if(shots)await cash.screenshot({path:`${shots}/caja-${name}-${width}-${theme}-${role}.png`})}
  const usd=cents=>new Intl.NumberFormat(es?'es-PR':'en-US',{style:'currency',currency:'USD'}).format(cents/100),clean=value=>value.replace(/\s/g,' ')
  await button(es?'Abrir caja':'Open register').click();await amount.fill('abc');await button(es?'Empezar turno':'Start shift').click();await cash.getByRole('alert').waitFor();assert.equal(requests.length,0)
  await amount.fill('100');await button(es?'Empezar turno':'Start shift').click();await button(es?'Cerrar caja':'Close register').waitFor()
  records.push(sale('one'),sale('two',{paymentMethod:'cash_ath',cashCents:1000,athCents:1500}),sale('three',{paymentMethod:'',amountTotal:700}))
  // A lost answer is retried with the same identifier and counts once.
  await button(es?'Entrada o salida':'Cash in or out').click();await amount.fill('20.50');await cash.getByLabel(es?'Motivo':'Reason').fill('Banco (fixture)')
  drop=true;await button(es?'Guardar movimiento':'Save movement').click();await cash.getByRole('alert').waitFor();await button(es?'Guardar movimiento':'Save movement').click();await cash.getByRole('status').filter({hasText:es?'Movimiento guardado':'Movement saved'}).waitFor()
  assert.equal(requests.at(-1).requestId,requests.at(-2).requestId);assert.equal(register.open.movements.length,1)
  if(owner) {
   await button(es?'Ver detalle':'View detail').click();const expected=10000+2500+1000-2050
   await cash.locator('.ca-v3-metrics').waitFor();assert.equal(clean(await cash.locator('.ca-v3-metrics strong').nth(3).innerText()),clean(usd(expected)))
   assert.equal(await cash.locator('.wf-an-detail').first().locator('li').count(),2);assert.match(await cash.locator('.wf-cash-alert').innerText(),/7[.,]00/);await shot('detalle')
   await button(es?'Cerrar caja':'Close register').click();await amount.fill('114.00');await cash.locator('.wf-cash-result').waitFor()
   assert.match(clean(await cash.locator('.wf-cash-result').innerText()),es?/Faltan.*0\.50/:/Short.*0\.50/);await shot('cierre')
   // A payment that lands meanwhile is never closed unseen.
   records.push(sale('four',{amountTotal:500}));await button(es?'Guardar cierre':'Save closing').click();await cash.getByRole('alert').waitFor();assert(register.open)
   await page.waitForFunction(text=>document.querySelectorAll('.wf-cash .ca-v3-metrics strong')[3]?.textContent.replace(/\s/g,' ')===text,clean(usd(expected+500)))
   await amount.fill('119.50');await button(es?'Guardar cierre':'Save closing').click();await cash.getByRole('status').filter({hasText:es?'Caja cerrada. Cuadra':'Register closed. Balanced'}).waitFor()
   await button(es?'Cierres anteriores':'Earlier closings').click();assert.equal(await cash.locator('.wf-cash-history summary > *').evaluateAll(all=>all.every(node=>['none','matrix(1, 0, 0, 1, 0, 0)'].includes(getComputedStyle(node).transform))),true,'Closing text stays straight');await cash.locator('.wf-cash-history summary').click();assert.equal(clean(await cash.locator('.wf-cash-history .ca-v3-metrics strong').nth(3).innerText()),clean(usd(expected+500)));await shot('historial')
  } else {
   await button('Ver detalle').click();await cash.locator('.ca-v3-metrics').waitFor();assert.doesNotMatch(await cash.innerText(),/Luis|Tarjeta/)
   await button('Cerrar caja').click();await amount.fill('114.00');assert.match(clean(await cash.locator('.wf-cash-result').innerText()),/Faltan.*0\.50/);await shot('cierre')
   await button('Guardar cierre').click();await cash.getByRole('status').filter({hasText:'Caja cerrada. Faltan'}).waitFor();assert.equal(await button('Cierres anteriores').count(),0)
  }
  for(const target of await cash.locator('button:visible,input:visible,select:visible,summary:visible').all())assert((await target.boundingBox()).height>=43.9,'Touch targets stay at 44px')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
  if(owner) {
   await selectPortalSection(page,es?'Promoción':'Marketing');const cards=page.locator('.ca-marketing');await cards.waitFor()
   assert.doesNotMatch(await cards.innerText(),/V3\.1/);if(shots)await cards.screenshot({path:`${shots}/marketing-${width}-${theme}.png`})
   await cards.getByRole('button',{name:es?'Compartir página':'Share website'}).click();await page.locator('.business-qr-details').waitFor()
  }
  assert.deepEqual(errors,[]);console.log(`PASS cash register shift and marketing links: ${width} ${lang} ${theme} ${role}`)
  await context.close()
 }
} finally {await browser?.close();await server.close()}
