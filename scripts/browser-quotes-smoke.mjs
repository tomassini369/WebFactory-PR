import {selectPortalSection} from './qa-workspace-navigation.mjs'
import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium,webkit} from 'playwright'
import {normalizeQuote,quoteDue,quoteNumber,quoteState} from '../shared/quotes.mjs'

// One quote from the portal to the customer: written, shared, accepted and paid. The rules that check it are the real ones.
// Fixtures only; never contacts live endpoints.
const port=Number(process.env.QA_PORT||5273),shots=process.env.QA_SHOTS,origin=`http://127.0.0.1:${port}`,engine=process.env.QA_ENGINE==='webkit'?webkit:chromium
const widths=process.env.QA_WIDTHS?.split(',').map(Number)
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
let browser
try {
 browser=await engine.launch(engine===chromium&&process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const [width,lang,theme] of [[320,'en','light'],[390,'es','dark'],[1440,'es','light']].filter(([width])=>!widths||widths.includes(width))) {
  const t=(sp,en)=>lang==='es'?sp:en,shot=async(page,name,fullPage=false)=>shots&&page.screenshot({path:`${shots}/quote-${name}-${width}-${theme}.png`,fullPage})
  const fits=async(page,where,scope)=>{assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),where+': no sideways scroll');if(width<1000)for(const target of await scope.locator('select:visible,button:visible,a:visible,input:visible:not([type=checkbox]):not([type=radio])').all()){const {height}=await target.boundingBox();assert(height>=43.9,`${where}: ${await target.evaluate(node=>node.name||node.innerText)} is ${height}px`)}}
  const site={siteId:'quotes-fixture',slug:'quotes-fixture',status:'published',revision:1,business:{name:'Taller QA',nameEn:'QA Workshop',nameEs:'Taller QA',category:'Services',locations:[]},design:{templateSlug:'verde-vivo-landscaping',primary:'',secondary:'',style:'Modern',templateOverrides:[]},
   catalog:[{id:'paint',type:'product',name:'Paint gallon',nameEn:'Paint gallon',nameEs:'Galón de pintura',price:40,active:true,taxable:true,taxRateOverride:null,inventory:null,trackInventory:false}],employees:[],hours:{},members:[],settings:{locale:lang,timezone:'America/Puerto_Rico',currency:'USD'},taxConfig:{},paymentRules:{methods:{}},features:{commerce:true},bookingRules:{},servicePlan:{tier:'premium',billingModel:'complimentary'}}
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',colorScheme:theme}),errors=[],links=[],made=new Map(),mails=[],checkouts=[],answers=[];let paid=false;const received=[];let methods={stripe:true,ath_movil:true},busyCheckout=true
  const token='q'.repeat(24),path=`/pay/${site.slug}/${token}`
  const state=link=>quoteState(link,paid?[{paymentStatus:'paid'}]:link.active===false?[]:received.map(row=>({paymentStatus:row.status,quotePart:row.part})),{timeZone:site.settings.timezone})
  const portalQuote=link=>({quoteId:link.paymentLinkId,number:quoteNumber(link.paymentLinkId),title:link.title,path,createdAt:link.createdAt,...link.quote,state:state(link),due:quoteDue(link.quote,state(link)),payments:received})
  const publicQuote=link=>({number:quoteNumber(link.paymentLinkId),customerName:link.quote.customer.name,hasEmail:Boolean(link.quote.customer.email),lines:link.quote.lines.map(({name,quantity,unitAmount})=>({name,quantity,unitAmount})),subtotal:link.quote.subtotal,tax:link.quote.tax,total:link.quote.total,deposit:link.quote.deposit||0,depositPercent:link.quote.depositPercent||0,due:quoteDue(link.quote,state(link)),note:link.quote.note,validUntil:link.quote.validUntil,createdAt:link.createdAt,state:state(link)})
  await context.addInitScript(([value,mode])=>{localStorage.setItem('webfactory-language',value);const now=new Date(),end=new Date(now);if(now.getHours()>=19)end.setDate(end.getDate()+1);end.setHours(now.getHours()>=6&&now.getHours()<19?19:6,0,0,0);for(const key of ['platform','client','admin','site','business'])localStorage.setItem('webfactory-theme-v3-'+key,mode);localStorage.setItem('webfactory-theme-v3-market',mode+':'+end.getTime())},[lang,theme])
  await context.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').at(-1),query=url.searchParams,body=request.method()==='GET'?null:request.postDataJSON()
   let json={ok:true,orders:[],bookings:[],configuration:[],policies:{},entries:[],records:[],customers:[],receipts:[],movements:[],rows:[],threads:[],calendars:[],requests:[],coupons:[],payouts:[]},status=200
   try{
    if(name==='portal-session')json={ok:true,user:{id:'quotes-user',email:'quotes@example.invalid',mfa:{required:false,enrolled:true}}}
    if(name==='portal-profile')json={ok:true,profile:{name:'Fixture',phone:'',language:lang,theme},hasPhoto:false,revision:1,version:'x'}
    if(name==='client-admin')json=query.has('siteId')?{ok:true,site,membership:{role:'owner'}}:{ok:true,sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name,status:'published'}]}
    if(name==='client-quotes'&&!body)json={ok:true,quotes:links.map(portalQuote),nextCursor:null}
    if(name==='client-quotes'&&body?.action==='create'){
     const id='plink-q-'+body.requestId;if(!made.has(id)){const link={paymentLinkId:id,createdAt:new Date().toISOString(),...normalizeQuote(site,body.quote)};made.set(id,link);links.unshift(link)}
     json={ok:true,quote:portalQuote(made.get(id))}
    }
    if(name==='client-quotes'&&body?.action==='email'){const link=made.get(body.quoteId);mails.push(body);link.quote.emailedAt=new Date().toISOString();json={ok:true,quote:portalQuote(link)}}
    if(name==='client-quotes'&&body?.action==='record_payment'){const link=made.get(body.quoteId),due=quoteDue(link.quote,state(link));assert.equal(body.part,due.part);received.push({part:due.part,amount:due.amount,method:body.method,paidAt:new Date().toISOString(),status:'paid_in_person'});json={ok:true,quote:portalQuote(link)}}
    if(name==='client-quotes'&&body?.action==='cancel'){const link=made.get(body.quoteId);link.active=false;json={ok:true,quote:portalQuote(link)}}
    if(name==='public-payment-link'){const link=links.at(-1);json={ok:true,locale:lang,paymentMethods:methods,business:{name:'Taller QA',logo:'',design:site.design},link:{title:link.title,description:'',amount:link.quote.total,currency:'usd',allowQuantity:false},quote:publicQuote(link)}}
    if(name==='public-quote'){const link=links.at(-1);answers.push(body);link.quote.status=body.answer;link.quote.answeredAt=new Date().toISOString();json={ok:true,quote:publicQuote(link)}}
    if(name==='create-payment-link-checkout'){checkouts.push([body,request.headers()['idempotency-key']]);if(busyCheckout){status=409;json={ok:false,message:'Try again in a few minutes. / Intenta otra vez en unos minutos.'}}else json={ok:true,checkoutUrl:origin+'/terms'}}
   }catch(error){status=error.status||500;json={ok:false,message:error.message}}
   await route.fulfill({status,json})
  })
  const open=async url=>{const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));await page.goto(url);return page}

  // The business writes it. An empty price is not zero by accident, and the total moves with the lines.
  const portal=await open(`${origin}/client-admin`);await portal.locator('.gd-client-dashboard').waitFor();await selectPortalSection(portal,t('Cobros y pagos','Payments'))
  const panel=portal.locator('.wf-quotes');await panel.getByText(t('Todavía no tienes cotizaciones.','You have no quotes yet.')).waitFor();await panel.getByRole('button',{name:t('Nueva cotización','New quote')}).click()
  const form=panel.locator('form'),field=(sp,en,scope=form)=>scope.getByLabel(t(sp,en),{exact:true})
  await field('¿Qué vas a cotizar?','What is the quote for?').fill('Pintar la sala');await field('Cliente','Customer').fill('Ana Prueba');await field('Correo (opcional)','Email (optional)').fill('ana@example.invalid');await field('Teléfono (opcional)','Phone (optional)').fill('787-555-0100')
  const first=form.locator('fieldset').first();await field('Descripción','Description',first).fill(t('Mano de obra','Labor'));await field('Precio $','Price $',first).fill('500');await field('Lleva IVU','Charge IVU',first).uncheck()
  await fits(portal,'One line',form);await form.locator('.wf-quote-lines').evaluate(node=>node.scrollIntoView({block:'start'}));await shot(portal,'catalog')
  await field('Añadir del catálogo','Add from the catalog').selectOption('paint');const second=form.locator('fieldset').nth(1);assert.equal(await field('Precio $','Price $',second).inputValue(),'40');assert.equal(await second.locator('input[type=checkbox]').count(),0,'The catalog decides the tax of its items');await field('Cantidad','Quantity',second).fill('2')
  await field('Nota (opcional)','Note (optional)').fill(t('Incluye materiales.\nDos días de trabajo.','Materials included.\nTwo days of work.'))
  assert.deepEqual(await form.locator('.wf-quote-totals dd').allInnerTexts(),['$580.00','$9.20','$589.20']);await fits(portal,'Form',form);await form.evaluate(node=>node.scrollIntoView({block:'start'}));await shot(portal,'form');await form.locator('.wf-quote-lines').evaluate(node=>node.scrollIntoView({block:'start'}));await shot(portal,'lines')
  await portal.mouse.move(0,0);await form.getByRole('button',{name:t('Crear cotización','Create quote')}).click()
  const sheet=portal.locator('dialog.wf-rs[open]');await sheet.getByText(t('Cotización lista. Compártela con tu cliente.','Quote ready. Share it with your customer.')).waitFor();assert.equal(links.length,1);assert.equal(links[0].quote.total,58920)
  const message=new URL(await sheet.getByRole('link',{name:'WhatsApp'}).getAttribute('href'));assert.equal(message.pathname,'/17875550100');assert(message.searchParams.get('text').includes(origin+path))
  await sheet.getByRole('button',{name:t('Enviar por correo','Send by email')}).click();await sheet.getByText(t('Enviada a ana@example.invalid.','Sent to ana@example.invalid.')).waitFor();assert.equal(mails.length,1);await fits(portal,'Details',sheet);await shot(portal,'details')
  await sheet.getByRole('button',{name:t('Cerrar','Close'),exact:true}).click();await sheet.waitFor({state:'detached'});await panel.locator('article').getByText(t('Sin respuesta','No answer yet')).waitFor();await fits(portal,'List',panel);await panel.evaluate(node=>node.scrollIntoView({block:'start'}));await shot(portal,'list')

  // The customer reads it, changes their mind about declining, accepts and pays. Nothing is charged by accepting.
  const page=await open(origin+path),card=page.locator('.client-card');await page.getByRole('heading',{level:1,name:'Pintar la sala'}).waitFor();assert.equal(await card.locator('.link-total b').innerText(),'$589.20');assert.equal(await page.locator('h1').count(),1);await fits(page,'Quote',card);await shot(page,'customer',true)
  await card.getByRole('button',{name:t('No la acepto','Decline')}).click();await card.getByLabel(t('¿Por qué no? (opcional)','Why not? (optional)')).waitFor();await fits(page,'Decline',card);await card.getByRole('button',{name:t('Volver','Go back')}).click()
  await card.getByRole('button',{name:t('Aceptar cotización','Accept quote')}).click();await card.getByText(t('Cotización aceptada','Quote accepted')).waitFor();assert.deepEqual(answers.map(row=>row.answer),['accepted']);assert.equal(checkouts.length,0);assert.equal(await card.locator('input[name=email]').count(),0,'The email is already in the quote');await fits(page,'Accepted',card);await shot(page,'accepted',true)
  const pay=card.getByRole('button',{name:t('Pagar $589.20','Pay $589.20')});await card.getByLabel('ATH Móvil').check();await pay.click();await card.getByRole('alert').getByText(t('Intenta otra vez en unos minutos.','Try again in a few minutes.'),{exact:true}).waitFor()
  busyCheckout=false;await pay.click();await page.waitForURL('**/terms');assert.equal(checkouts[0][0].paymentProvider,'ath_movil');assert.match(checkouts[0][1],/^[a-f0-9]{64}$/);assert.notEqual(checkouts[0][1],checkouts[1][1],'A refused attempt is never repeated as it was')
  // Without a connected payment method the business arranges it; paid and expired quotes ask for nothing.
  methods={stripe:false,ath_movil:false};await page.goto(origin+path);await card.getByText(t('Taller QA te dirá cómo pagar.','Taller QA will tell you how to pay.')).waitFor();assert.equal(await card.locator('button').count(),0)
  paid=true;await page.reload();await card.getByText(t('Cotización pagada','Quote paid')).waitFor();await shot(page,'paid',true);paid=false
  links[0].quote={...links[0].quote,status:'sent',validUntil:'2020-01-01'};await page.reload();await card.getByText(t('Esta cotización venció','This quote expired')).waitFor();assert.equal(await card.locator('button').count(),0)

  // Back in the portal: duplicate starts a new one with today's dates, and withdrawing asks first.
  links[0].quote={...links[0].quote,status:'accepted',validUntil:'2099-01-01'};await portal.bringToFront();await portal.reload();await portal.locator('.gd-client-dashboard').waitFor();await selectPortalSection(portal,t('Cobros y pagos','Payments'));await panel.getByText(t('Aceptada, por pagar','Accepted, unpaid')).waitFor()
  const see=panel.getByRole('button',{name:t('Ver cotización de Ana Prueba','See quote for Ana Prueba')});await see.click();await sheet.getByRole('button',{name:t('Duplicar','Duplicate')}).click();assert.equal(await field('Cliente','Customer').inputValue(),'Ana Prueba');assert.equal(await form.locator('fieldset').count(),2);assert.notEqual(await field('Precio válido hasta','Price valid until').inputValue(),'2099-01-01');await form.getByRole('button',{name:t('Cancelar','Cancel'),exact:true}).click()
  await see.click();await sheet.getByRole('button',{name:t('Cancelar cotización','Cancel quote')}).click();await fits(portal,'Withdraw',sheet);await sheet.getByRole('button',{name:t('Sí, cancelar','Yes, cancel')}).click();await sheet.getByText(t('Cotización cancelada. El enlace ya no abre.','Quote cancelled. The link no longer opens.')).waitFor();assert.equal(await sheet.getByRole('link',{name:'WhatsApp'}).count(),0)

  // A deposit: the customer pays it first, and the business records the balance it received by hand.
  await sheet.getByRole('button',{name:t('Duplicar','Duplicate')}).click();await field('Depósito % (opcional)','Deposit % (optional)').fill('50');assert.deepEqual((await form.locator('.wf-quote-totals dd').allInnerTexts()).slice(-2),['$294.60','$294.60']);await form.locator('.wf-quote-totals').evaluate(node=>node.scrollIntoView({block:'end'}));await shot(portal,'deposit-form')
  await portal.mouse.move(0,0);await form.getByRole('button',{name:t('Crear cotización','Create quote')}).click();await sheet.getByText(t('Cotización lista. Compártela con tu cliente.','Quote ready. Share it with your customer.')).waitFor();links.splice(1);links[0].quote.status='accepted'
  methods={stripe:true,ath_movil:true};await page.bringToFront();await page.reload();await card.getByRole('button',{name:t('Pagar depósito de $294.60','Pay deposit of $294.60')}).waitFor();await fits(page,'Deposit',card);await shot(page,'deposit',true)
  received.push({part:'deposit',amount:29460,method:'ath_movil',paidAt:new Date().toISOString(),status:'paid'});await page.reload();await card.getByRole('button',{name:t('Pagar balance de $294.60','Pay balance of $294.60')}).waitFor();await card.getByText(t('Depósito pagado','Deposit paid')).waitFor();await shot(page,'balance',true)
  await portal.bringToFront();await portal.reload();await portal.locator('.gd-client-dashboard').waitFor();await selectPortalSection(portal,t('Cobros y pagos','Payments'));await see.click();assert.equal(await sheet.getByRole('button',{name:t('Cancelar cotización','Cancel quote')}).count(),0);assert(new URL(await sheet.getByRole('link',{name:'WhatsApp'}).getAttribute('href')).searchParams.get('text').includes('$294.60'))
  await sheet.getByRole('button',{name:t('Registrar pago','Record payment')}).click();await sheet.locator('select').selectOption('other');await fits(portal,'Record',sheet);await sheet.getByRole('button',{name:t('Sí, lo recibí','Yes, I received it')}).scrollIntoViewIfNeeded();await shot(portal,'record')
  await sheet.getByRole('button',{name:t('Sí, lo recibí','Yes, I received it')}).click();await sheet.getByText(t('Pago registrado.','Payment recorded.')).waitFor();assert.equal(received.length,2);assert.equal(received[1].method,'other');assert.equal(await sheet.getByRole('button',{name:t('Registrar pago','Record payment')}).count(),0);await shot(portal,'received')
  assert.deepEqual(errors,[]);await context.close();console.log(`PASS quotes: ${width} ${lang} ${theme}`)
 }
} finally {await browser?.close();await server.close()}
