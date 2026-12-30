import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {selectPortalSection} from './qa-workspace-navigation.mjs'

// Store directory of the platform portal: filters, counts and labels. Fixtures only; never contacts live endpoints.
const port=Number(process.env.QA_PORT||5262),shots=process.env.QA_SHOTS,now=Date.parse('2026-12-30T18:20:00Z'),day=86400000
const at=days=>new Date(now+days*day).toISOString()
const store=(slug,businessName,extra)=>({siteId:'qa-'+slug,slug,businessName,ownerEmail:slug+'@example.invalid',status:'active',online:true,revision:1,catalogItems:4,employees:2,stripeStatus:'active',calendarConnected:true,planName:'WebFactory Commerce Platform',billingModel:'subscription',billingStatus:'paid',subscriptionStatus:'active',tier:'standard',trialEndsAt:'',cancelAtPeriodEnd:false,updatedAt:at(-1),publicPath:'/sites/'+slug,...extra})
const clients=[
 store('barberia','Barbería Peñón',{tier:'premium'}),store('cafe','Café del Pueblo'),store('flores','Flores del Yunque',{tier:'basic',subscriptionStatus:'past_due'}),
 store('salon','Salón Coquí',{tier:'premium',subscriptionStatus:'trial',trialEndsAt:at(2)}),store('taller','Taller Boricua',{tier:'premium',subscriptionStatus:'trial',trialEndsAt:at(-4),online:false,stripeStatus:'not_started'}),
 store('arte','Arte Libre',{billingModel:'complimentary',subscriptionStatus:'complimentary',tier:''}),store('pan','Panadería Sol',{status:'setup_pending',subscriptionStatus:'trial',tier:'premium',trialEndsAt:at(11)}),store('vieja','Tienda Antigua',{tier:''})
]
const data={generatedAt:at(0),administrator:{name:'QA admin',email:'admin@example.invalid'},summary:{clients:8,publishedSites:7,connectedStripe:7,blockers:1},capacity:{level:'healthy',safeClientCapacity:25,activeClients:8,estimatedOpenings:17,utilizationPercent:32,model:'Fixture'},integrations:{configured:0,total:0,configuration:[]},operations:{transactionStatuses:{payment_pending:1,completed:3},pendingTransactions:[{transactionId:'qa-1',siteId:'qa-cafe',kind:'booking',status:'payment_pending',updatedAt:at(0)}],stripeWebhookEvents:0,clientWebhookEvents:0},clients,subscriptionBilling:{missing:[],ready:false},resources:{netlify:{plan:'QA',utilizationPercent:null,dashboardUrl:'/',source:'Fixture'},storage:{clientAssets:0,trackedObjects:0,bytesKnown:false},runtime:{deployId:'qa',deployContext:'qa',published:false,siteName:'qa',siteUrl:'/'}}}
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
let browser
try {
 browser=await chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const [width,lang,theme] of [[320,'en','light'],[390,'es','dark'],[1440,'es','light']]) {
  const es=lang==='es',t=(sp,en)=>es?sp:en
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'America/Puerto_Rico'})
  await context.clock.setFixedTime(new Date(now))
  await context.addInitScript(([value,mode])=>{localStorage.setItem('webfactory-language',value);for(const key of ['platform','client','admin'])localStorage.setItem('webfactory-theme-v3-'+key,mode)},[lang,theme])
  const page=await context.newPage(),errors=[],sent=[];let stores=[...clients],refuse=true;page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/.netlify/functions/**',async route=>{
   const name=new URL(route.request().url()).pathname.split('/').at(-1)
   let json={ok:true,imports:[],records:[],entries:[],requests:[],jobs:[],rows:[]}
   if(name==='portal-session')json={ok:true,user:{id:'qa-admin',email:'admin@example.invalid',app_metadata:{roles:['admin']},user_metadata:{},mfa:{required:false,enrolled:true}}}
   if(name==='portal-profile')json={ok:true,profile:{name:'QA admin',phone:'',language:lang,theme},hasPhoto:false,revision:1,version:'x'}
   if(name==='webfactory-admin-overview')json={ok:true,...data,clients:stores}
   if(name==='webfactory-admin-revenue')json={ok:true,revenue:{available:false,reason:'temporarily_unavailable'}}
   if(name==='export-client-site-backup')return route.fulfill({status:200,headers:{'Content-Disposition':'attachment; filename="respaldo.json"'},json:{ok:true}})
   if(name.includes('delete-client-site')||name.includes('complimentary')) {
    const input=route.request().postDataJSON();sent.push(input)
    if(refuse){refuse=false;return route.fulfill({status:409,json:{ok:false,message:'Isolated refusal'}})}
    if(input.confirmation)stores=stores.filter(row=>row.siteId!==input.siteId)
    else stores=stores.map(row=>row.siteId===input.siteId?{...row,billingModel:'subscription',subscriptionStatus:'subscription_required',online:false}:row)
   }
   await route.fulfill({json})
  })
  await page.goto(`http://127.0.0.1:${port}/webfactory-admin`);await page.locator('.gd-admin-dashboard').waitFor()
  await selectPortalSection(page,t('Clientes','Clients'))
  const card=page.locator('.wf-directory'),filters=card.locator('.wf-record-filters'),rows=card.locator('tbody tr'),pick=label=>filters.getByRole('combobox',{name:label,exact:true}),search=filters.getByRole('searchbox'),status=filters.getByRole('status'),clear=filters.getByRole('button')
  const names=async()=>(await rows.locator('td:first-child strong').allTextContents()).sort(),choose=(label,text)=>pick(label).selectOption({label:text}),row=name=>rows.filter({hasText:name})
  const [pageField,payment]=[t('Página','Page'),t('Pago','Payment')]
  await rows.first().waitFor();assert.equal(await rows.count(),8);assert(await clear.isDisabled())
  await row('Salón Coquí').getByText(t('En prueba · quedan 2 días','On trial · 2 days left')).waitFor()
  await row('Taller Boricua').getByText(t('Fuera de línea','Offline')).waitFor();await row('Taller Boricua').getByText(t('Prueba vencida','Trial ended')).waitFor()
  await row('Flores del Yunque').getByText(t('Pago atrasado','Payment late')).waitFor();await row('Tienda Antigua').getByText(t('Plan general','General plan')).waitFor()
  assert(!/[a-z]_[a-z]/i.test(await card.innerText()),'No raw state reaches the table')
  await choose('Plan','Premium (4)');assert.deepEqual(await names(),['Barbería Peñón','Panadería Sol','Salón Coquí','Taller Boricua']);assert.match(await status.innerText(),es?/^4 de 8 tiendas/:/^4 of 8 stores/)
  await choose(payment,t('En prueba (2)','On trial (2)'));assert.deepEqual(await names(),['Panadería Sol','Salón Coquí'])
  await choose(pageField,t('Incompleta (1)','Unfinished (1)'));assert.deepEqual(await names(),['Panadería Sol'])
  if(shots)await card.screenshot({path:`${shots}/filtros-${width}-${theme}.png`})
  await search.fill('nada-igual');await card.locator('.wfa-empty').waitFor();await clear.click();assert.equal(await rows.count(),8)
  await choose(payment,t('Necesita atención (3)','Needs attention (3)'));assert.deepEqual(await names(),['Flores del Yunque','Salón Coquí','Taller Boricua'])
  if(shots)await page.screenshot({path:`${shots}/atencion-${width}-${theme}.png`,fullPage:true})
  await clear.click();await search.fill('panaderia');assert.deepEqual(await names(),['Panadería Sol']);await clear.click()
  for(const target of await filters.locator('input,select,button').all()){const box=await target.boundingBox();assert(width>700||box.height>=43.9,'Touch targets stay at 44px: '+box.height+' '+await target.evaluate(node=>node.outerHTML.slice(0,60)));assert(box.x>=0&&box.x+box.width<=width)}
  assert(await card.locator('.wf-stores').evaluate(node=>node.scrollWidth<=node.clientWidth+1),'Stores fit their panel')
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No sideways scroll')
  const sort=pick(t('Ordenar por','Sort by')),order=()=>rows.locator('td:first-child strong').allTextContents()
  await sort.selectOption('name');assert.deepEqual((await order()).slice(0,3),['Arte Libre','Barbería Peñón','Café del Pueblo'])
  await sort.selectOption('attention');assert.deepEqual((await order()).slice(0,4),['Flores del Yunque','Salón Coquí','Taller Boricua','Barbería Peñón']);await sort.selectOption('recent')
  if(shots)await card.screenshot({path:`${shots}/lista-${width}-${theme}.png`})
  assert.notEqual(await row('Flores del Yunque').locator('small[data-attention]').evaluate(node=>getComputedStyle(node).color),await row('Café del Pueblo').locator('td:nth-child(3) small').evaluate(node=>getComputedStyle(node).color),'Late payments stand out')
  if(width<700)for(const target of await rows.first().locator('a,button').all())assert((await target.boundingBox()).height>=43.9,'Row actions stay at 44px')
  const manage=name=>row(name).getByRole('button',{name:t('Gestionar','Manage')}),panel=page.locator('dialog.wf-store-details'),act=(es,en)=>panel.getByRole('button',{name:t(es,en),exact:true})
  await manage('Salón Coquí').click();await panel.getByText(t('Fin de la prueba','Trial ends')).waitFor();assert.equal(await panel.getByText(t('Quitar acceso gratuito','Remove free access')).count(),0,'Only free stores can lose free access')
  if(shots)await page.screenshot({path:`${shots}/panel-${width}-${theme}.png`})
  const area=await panel.boundingBox();assert(area.x>=0&&area.x+area.width<=width+1&&area.y>=0&&area.y+area.height<=901);assert.equal(await panel.evaluate(node=>node.scrollWidth-node.clientWidth),0)
  for(const target of await panel.locator('a,button').all())assert((await target.boundingBox()).height>=43.9,'Panel actions stay at 44px')
  const [file]=await Promise.all([page.waitForEvent('download'),act('Descargar respaldo','Download backup').click()]);assert.equal(file.suggestedFilename(),'respaldo.json')
  await page.keyboard.press('Escape');await panel.waitFor({state:'detached'});assert.match(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')||''),/Salón Coquí/,'Focus returns to the store')
  await manage('Salón Coquí').click();await act('Código QR','QR code').click();await panel.waitFor({state:'detached'});await page.locator('.business-qr-modal').waitFor();await page.locator('.business-qr-modal').getByRole('button',{name:/cerrar|close|×/i}).first().click();await page.locator('.business-qr-modal').waitFor({state:'detached'})
  await manage('Taller Boricua').click();await act('Eliminar página','Delete page').click();const field=panel.getByRole('textbox'),erase=act('Eliminar para siempre','Delete forever')
  assert(await erase.isDisabled());await field.fill('delete');await field.press('Enter');assert.deepEqual(sent,[],'Nothing is deleted without the exact words')
  await field.fill('DELETE PAGE');if(shots)await page.screenshot({path:`${shots}/eliminar-${width}-${theme}.png`})
  await erase.click();await panel.getByRole('alert').filter({hasText:'Isolated refusal'}).waitFor();await erase.click();await panel.waitFor({state:'detached'});assert.deepEqual(sent,Array(2).fill({siteId:'qa-taller',confirmation:'DELETE PAGE'}));await row('Taller Boricua').waitFor({state:'detached'});assert.equal(await rows.count(),7)
  await manage('Arte Libre').click();await act('Quitar acceso gratuito','Remove free access').click();await act('Cancelar','Cancel').click();assert.equal(sent.length,2);await act('Quitar acceso gratuito','Remove free access').click();await act('Sí, quitar acceso','Yes, remove access').click();await panel.waitFor({state:'detached'});assert.equal(sent[2].siteId,'qa-arte');await row('Arte Libre').getByText(t('Sin suscripción','No subscription')).waitFor()
  await selectPortalSection(page,t('Operaciones','Operations'));await page.locator('.wfa-issues').getByText(t('Pago pendiente','Payment pending')).waitFor();await page.locator('.wfa-issues').getByText(t('Cita','Booking'),{exact:true}).waitFor()
  assert.deepEqual(errors,[]);await context.close();console.log(`PASS store directory filters ${width} ${lang} ${theme}`)
 }
} finally {await browser?.close();await server.close()}
