import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {awayCustomers} from '../shared/returning-customers.mjs'
import {selectPortalSection} from './qa-workspace-navigation.mjs'

// Customers without a recent visit, with the real rules. Fixtures only; never contacts live endpoints or sends messages.
const port=Number(process.env.QA_PORT||5251),shots=process.env.QA_SHOTS,zone='America/Puerto_Rico'
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
const now=Date.parse('2026-12-30T14:20:00Z'),ago=days=>new Date(now-days*864e5).toISOString()
const site={siteId:'away-fixture',slug:'away-fixture',status:'published',revision:1,business:{name:'Barbería QA',category:'Barbershop',phone:'787-555-0100',locations:[]},design:{primary:'#0B1529',secondary:'#3C86F6',style:'Modern'},catalog:[],employees:[],hours:{},members:[],settings:{locale:'es',timezone:zone,currency:'USD'},paymentRules:{methods:{}},features:{commerce:true,bookings:true},bookingRules:{}}
let count=0
const visit=(days,name,phone='')=>({transactionId:'t'+ ++count,kind:'order',status:'completed',paymentStatus:'paid',amountTotal:2500,createdAt:ago(days),customer:{name,email:name.split(' ')[0].toLowerCase()+'@example.invalid',phone}})
const records=[...[163,142,121,100].map(days=>visit(days,'Ana Rivera','787-555-0101')),...[95,70].map(days=>visit(days,'Luis Soto')),visit(65,'Eva Cruz','7875550103'),visit(45,'Mario Vega'),visit(400,'Rosa Díaz'),visit(80,'Pablo León'),visit(75,'Inés Mora'),visit(3,'Reciente')]
let browser
try {
 browser=await chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const [width,lang,theme,role] of [[320,'en','light','owner'],[390,'es','dark','owner'],[1440,'es','light','owner'],[390,'es','dark','employee']]) {
  const es=lang==='es',context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',timezoneId:zone})
  await context.clock.setFixedTime(new Date(now))
  await context.addInitScript(([value,mode])=>{localStorage.setItem('webfactory-language',value);for(const key of ['platform','client','admin'])localStorage.setItem('webfactory-theme-v3-'+key,mode)},[lang,theme])
  const page=await context.newPage(),errors=[],posts=[],contacted={};let asked=0,broken=false
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').at(-1),query=url.searchParams
   let json={ok:true,orders:[],bookings:[],configuration:[],policies:{},entries:[],records:[],customers:[],receipts:[],movements:[],adjustments:[],rows:[],threads:[],calendars:[],requests:[]},status=200
   if(name==='portal-session')json={ok:true,user:{id:'away-user',email:'away@example.invalid',mfa:{required:false,enrolled:true}}}
   if(name==='portal-profile')json={ok:true,profile:{name:'Fixture',phone:'',language:lang,theme},hasPhoto:false,revision:1,version:'x'}
   if(name==='client-admin')json=query.has('siteId')?{ok:true,site,membership:role==='owner'?{role}:{role,capabilities:['overview','customers'],permissions:{}}}:{ok:true,sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name,status:'published'}]}
   if(name==='client-returning-customers') {
    if(request.method()==='POST') {const body=request.postDataJSON();posts.push(body);if(body.contacted)contacted[body.id]=new Date(now).toISOString();else delete contacted[body.id];json={ok:true,contactedAt:contacted[body.id]||null}}
    else if(broken){status=503;json={ok:false,message:'Isolated disconnect'}}
    else {asked++;const report=awayCustomers(records,{days:Number(query.get('days')),timeZone:zone,now,contacted,idOf:who=>who.replace(/\W/g,'')});report.customers.forEach(person=>{person.noEmail=person.name==='Eva Cruz'});json={ok:true,report}}
   }
   await route.fulfill({status,json})
  })
  await page.goto(`http://127.0.0.1:${port}/client-admin`);await page.locator('.gd-client-dashboard').waitFor()
  await selectPortalSection(page,es?'Ver clientes':'View customers')
  const panel=page.locator('.wf-away'),row=name=>panel.locator('li').filter({hasText:name})
  if(role==='employee') {
   await page.locator('[data-training="customers"]').waitFor();await page.waitForTimeout(600);assert.equal(asked,0);assert.equal(await panel.count(),0)
   assert.deepEqual(errors,[]);console.log(`PASS customers who have not returned: ${width} ${lang} ${theme} ${role}`);await context.close();continue
  }
  await panel.locator('li').first().waitFor()
  assert.match(await panel.locator('.wf-away-total').innerText(),es?/6 clientes · 6 sin contactar/:/6 customers · 6 not contacted/)
  assert.match(await panel.locator('li').first().innerText(),es?/Ana Rivera[\s\S]*hace 100 días[\s\S]*4 visitas · solía venir cada 21 días · \$100\.00/:/Ana Rivera[\s\S]*100 days ago[\s\S]*4 visits · used to come every 21 days · \$100\.00/)
  assert.equal(await panel.locator('li').count(),5);await panel.getByRole('button',{name:es?'Ver 1 más':'Show 1 more'}).click();assert.equal(await panel.locator('li').count(),6)
  const link=new URL(await row('Ana Rivera').getByRole('link',{name:/WhatsApp/}).getAttribute('href'))
  assert.equal(link.origin+link.pathname,'https://wa.me/17875550101');assert.match(link.searchParams.get('text'),es?/^Hola Ana, te escribimos de Barbería QA\..*\/sites\/away-fixture$/:/^Hi Ana, this is Barbería QA\..*\/sites\/away-fixture$/)
  assert.equal(await row('Luis Soto').getByRole('link').count(),1,'No phone: email only');assert.equal(await row('Eva Cruz').getByRole('link',{name:/^Email/}).count(),0,'Opted out: no email')
  if(shots)await panel.screenshot({path:`${shots}/clientes-${width}-${theme}.png`})
  await row('Ana Rivera').getByRole('button').click();await row('Ana Rivera').getByText(es?/Último contacto/:/Last contact/).waitFor()
  assert.match(await panel.locator('.wf-away-total').innerText(),/· 5 /);assert.deepEqual(posts,[{siteId:site.siteId,id:'eanaexampleinvalid',contacted:true}])
  for(const target of await panel.locator('li button:visible,li a:visible,.wf-an-periods button').all()){const box=await target.boundingBox();assert(box.height>=43.9&&box.width>=43.9,'Touch targets stay at 44px')}
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
  await panel.getByRole('button',{name:es?'30 días':'30 days'}).click();await row('Mario Vega').or(panel.getByRole('button',{name:es?/^Ver \d+ más/:/^Show \d+ more/})).first().waitFor()
  assert.match(await panel.locator('.wf-away-total').innerText(),es?/7 clientes · 6 sin/:/7 customers · 6 not/);assert.match(await panel.locator('li').first().innerText(),/Luis Soto/,'Contacted people go last')
  broken=true;await panel.getByRole('button',{name:es?'180 días':'180 days'}).click();await panel.getByRole('alert').filter({hasText:'Isolated disconnect'}).waitFor();broken=false
  await panel.getByRole('button',{name:es?'Reintentar':'Try again'}).click();await row('Rosa Díaz').waitFor();assert.equal(await panel.locator('li').count(),1)
  assert.equal(posts.length,1);assert.deepEqual(errors,[]);console.log(`PASS customers who have not returned: ${width} ${lang} ${theme} ${role}`)
  await context.close()
 }
} finally {await browser?.close();await server.close()}
