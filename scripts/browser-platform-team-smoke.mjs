import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {selectPortalSection} from './qa-workspace-navigation.mjs'

// Team of the platform portal: the owner's screen and what each permission shows. Fixtures only; never contacts live endpoints.
const port=Number(process.env.QA_PORT||5264),shots=process.env.QA_SHOTS,widths=(process.env.QA_WIDTHS||'320,390,1440').split(',').map(Number)
const at='2026-12-30T18:20:00Z',client=(slug,businessName)=>({siteId:'qa-'+slug,slug,businessName,ownerEmail:slug+'@example.invalid',status:'active',online:true,revision:1,catalogItems:4,employees:2,stripeStatus:'active',calendarConnected:true,planName:'WebFactory',billingModel:'complimentary',billingStatus:'paid',subscriptionStatus:'active',tier:'standard',trialEndsAt:'',updatedAt:at,publicPath:'/sites/'+slug,templatePath:''})
const clients=[client('cafe','Café del Pueblo'),client('salon','Salón Coquí')]
const full={generatedAt:at,access:{owner:true,areas:['support','moderation','finance']},administrator:{name:'QA admin',email:'admin@example.invalid'},summary:{clients:2,publishedSites:2,connectedStripe:2,blockers:0},capacity:{level:'healthy',safeClientCapacity:25,activeClients:2,estimatedOpenings:23,utilizationPercent:8,model:'Fixture'},integrations:{configured:0,total:0,configuration:[]},operations:{transactionStatuses:{},pendingTransactions:[],stripeWebhookEvents:0,clientWebhookEvents:0},clients,subscriptionBilling:{missing:[],ready:false},resources:{netlify:{plan:'QA',utilizationPercent:null,dashboardUrl:'/',source:'Fixture'},storage:{clientAssets:0,trackedObjects:0,bytesKnown:false},runtime:{deployId:'qa',deployContext:'qa',published:false,siteName:'qa',siteUrl:'/'}}}
const staff=areas=>({ok:true,generatedAt:at,access:{owner:false,areas},administrator:{name:'QA mate',email:'mate@example.invalid'},summary:areas.join()==='moderation'?{}:{clients:2,publishedSites:2},clients:areas.join()==='moderation'?[]:clients})
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
let browser
async function open(width,lang,theme,overview){
 const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'America/Puerto_Rico'})
 await context.addInitScript(([value,mode])=>{localStorage.setItem('webfactory-language',value);for(const key of ['platform','client','admin'])localStorage.setItem('webfactory-theme-v3-'+key,mode)},[lang,theme])
 const page=await context.newPage(),errors=[],sent=[],asked=new Set(),state={overview,removed:false,refuse:true,people:[{id:'a'.repeat(64),email:'apoyo@example.invalid',areas:['support'],revision:1,addedAt:at,addedBy:'admin@example.invalid'}]}
 const history=[{at,actor:'apoyo@example.invalid',action:'business.invite',target:'nuevo@example.invalid'},{at,actor:'admin@example.invalid',action:'team.add',target:'apoyo@example.invalid',areas:['support']}]
 page.on('pageerror',error=>errors.push(error.message))
 await page.route('**/.netlify/functions/**',async route=>{
  const name=new URL(route.request().url()).pathname.split('/').at(-1);asked.add(name)
  let json={ok:true,imports:[],records:[],entries:[],requests:[],jobs:[],rows:[],claims:[],reviews:[],campaigns:[]}
  if(name==='portal-session')json={ok:true,user:{id:'qa-user',email:state.overview.administrator.email,app_metadata:{roles:[]},user_metadata:{},mfa:{required:false,enrolled:true}}}
  if(name==='portal-profile')json={ok:true,profile:{name:'QA',phone:'',language:lang,theme},hasPhoto:false,revision:1,version:'x'}
  if(name==='webfactory-admin-overview'){if(state.removed)return route.fulfill({status:403,json:{ok:false,message:'Not authorized'}});json={ok:true,...state.overview}}
  if(name==='webfactory-admin-revenue')json={ok:true,revenue:{available:false,reason:'temporarily_unavailable'}}
  if(name==='platform-team'){
   if(route.request().method()==='POST'){
    const input=route.request().postDataJSON();sent.push(input)
    if(state.refuse){state.refuse=false;return route.fulfill({status:409,json:{ok:false,message:'Already there. / Ya está ahí.'}})}
    if(input.action==='add')state.people.push({id:'b'.repeat(64),email:input.email,areas:input.areas,revision:1,addedAt:at,addedBy:'admin@example.invalid'})
    if(input.action==='update')Object.assign(state.people.find(row=>row.id===input.id),{areas:input.areas,revision:2})
    if(input.action==='remove')state.people=state.people.filter(row=>row.id!==input.id)
    json={ok:true,people:state.people,history,...(['add','resend'].includes(input.action)?{invited:input.action==='add'}:{})}
   }else json={ok:true,people:state.people,history}
  }
  await route.fulfill({json})
 })
 await page.goto(`http://127.0.0.1:${port}/webfactory-admin`);await page.locator('.gd-admin-dashboard').waitFor()
 return {context,page,errors,sent,asked,state}
}
const fits=async page=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No sideways scroll')
const sections=async page=>{
 const menu=page.locator('.gd-navigation');if(!await menu.isVisible())await page.locator('.gd-menu-toggle').click()
 await menu.waitFor();const names=(await menu.getByRole('button').allTextContents()).map(text=>text.trim());await page.keyboard.press('Escape');return names
}
try {
 browser=await chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const width of widths){
  const [lang,theme]=width===320?['en','light']:width===390?['es','dark']:['es','light'],es=lang==='es',t=(sp,en)=>es?sp:en
  const shot=(page,name)=>shots?page.screenshot({path:`${shots}/${name}-${width}-${theme}.png`}):null
  {
   const {context,page,errors,sent}=await open(width,lang,theme,full)
   await selectPortalSection(page,t('Equipo','Team'))
   const people=page.locator('.wf-team-list button'),panel=page.locator('dialog.wf-rs'),button=(scope,sp,en)=>scope.getByRole('button',{name:t(sp,en),exact:true})
   await people.first().waitFor();assert.equal(await people.count(),1);await shot(page,'equipo')
   const fold=page.locator('.wf-team-fold').first();await fold.locator('summary').click()
   await fold.getByRole('textbox').fill('nueva@example.invalid');await button(fold,'Añadir y enviar invitación','Add and send invitation').click()
   await page.getByText(t('Marca al menos un permiso.','Choose at least one permission.')).waitFor();assert.deepEqual(sent,[])
   await fold.getByRole('checkbox',{name:t('Moderación','Moderation')}).check();await fold.getByRole('checkbox',{name:t('Finanzas','Finance')}).check()
   for(const target of await fold.locator('label:has([type=checkbox]),[type=email],button,summary').all())assert(width>700||(await target.boundingBox()).height>=43.9,'Touch targets stay at 44px')
   await fits(page);await fold.scrollIntoViewIfNeeded();await shot(page,'anadir')
   await button(fold,'Añadir y enviar invitación','Add and send invitation').click();await page.getByText(t('Ya está ahí.','Already there.'),{exact:true}).waitFor()
   assert.equal(await fold.getByRole('textbox').inputValue(),'nueva@example.invalid','A refused person keeps what was written')
   await button(fold,'Añadir y enviar invitación','Add and send invitation').click();await page.getByText(t('Invitación enviada a nueva@example.invalid.','Invitation sent to nueva@example.invalid.')).waitFor()
   assert.deepEqual(sent.at(-1),{action:'add',email:'nueva@example.invalid',areas:['moderation','finance'],lang});assert.equal(await people.count(),2)
   await people.nth(1).click();await panel.waitFor();assert(await button(panel,'Guardar permisos','Save permissions').isDisabled())
   await panel.getByRole('checkbox',{name:t('Finanzas','Finance')}).uncheck();await shot(page,'persona')
   const area=await panel.boundingBox();assert(area.x>=0&&area.x+area.width<=width+1);assert.equal(await panel.evaluate(node=>node.scrollWidth-node.clientWidth),0)
   await button(panel,'Guardar permisos','Save permissions').click();await panel.waitFor({state:'detached'});assert.deepEqual(sent.at(-1),{action:'update',id:'b'.repeat(64),lang,areas:['moderation'],revision:1})
   await people.nth(1).click();await button(panel,'Reenviar invitación','Resend invitation').click();await page.getByText(t('el correo no salió','the email was not sent')).waitFor()
   await people.nth(1).click();await button(panel,'Quitar del equipo','Remove from the team').click();const before=sent.length;await button(panel,'Cancelar','Cancel').click();assert.equal(sent.length,before)
   await button(panel,'Quitar del equipo','Remove from the team').click();await button(panel,'Sí, quitar','Yes, remove').click();await panel.waitFor({state:'detached'});assert.equal(await people.count(),1);assert.equal(sent.at(-1).action,'remove')
   await page.locator('.wf-team-fold summary').nth(1).click();await page.getByText(t('Invitó a una prueba','Invited to a trial')).waitFor();await page.locator('.wf-team-history').scrollIntoViewIfNeeded();await shot(page,'historial');await fits(page)
   assert.deepEqual(errors,[]);await context.close()
  }
  const names={clients:t('Clientes','Clients'),moderation:t('Moderación','Moderation'),revenue:t('Ingresos','Revenue')},hidden=['Equipo','Team','Recursos','Resources','Operaciones','Operations','Conexiones','Connections']
  for(const [areas,visible] of [[['support'],['clients']],[['moderation'],['moderation']],[['finance'],['clients','revenue']],[['support','moderation','finance'],['clients','moderation','revenue']]]){
   const {context,page,errors,asked,state}=await open(width,lang,theme,staff(areas)),key=areas.join('-')
   await shot(page,'inicio-'+key);const menu=await sections(page)
   for(const [id,name] of Object.entries(names))assert.equal(menu.includes(name),visible.includes(id),`${key}: ${name}`)
   for(const name of hidden)assert(!menu.includes(name),`${key} must not offer ${name}`)
   for(const id of visible){
    await selectPortalSection(page,names[id]);await page.locator('.gd-admin-work').waitFor();await fits(page)
    if(id==='clients'){
     await page.locator('.wf-stores tbody tr').first().waitFor()
     const invites=areas.includes('support');assert.equal(await page.locator('.wfa-provision').count(),invites?1:0);assert.equal(await page.locator('.wfa-provision select').count(),0,'Free access stays with the owner')
     await page.locator('.wf-stores tbody button').first().click();const panel=page.locator('dialog.wf-rs');await panel.waitFor()
     assert.equal(await panel.getByRole('button',{name:/respaldo|backup|eliminar|delete|gratuito|free access/i}).count(),0);assert.equal(await panel.getByText(t('Código QR','QR code')).count(),invites?1:0)
     await page.keyboard.press('Escape');await panel.waitFor({state:'detached'})
    }
    await shot(page,`${id}-${key}`)
   }
   await selectPortalSection(page,t('Mi perfil','My profile'));await page.locator('.gd-profile-sections').waitFor()
   for(const name of ['platform-team','tenant-backup-health','review-processing-health','booking-reminder-health','marketplace-chat-hold','admin-consumer-review'])assert(!asked.has(name),`${key} never asks for ${name}`)
   if(!areas.includes('finance'))assert(!asked.has('webfactory-admin-revenue'))
   if(areas.length===3){
    // Access taken away while the portal is open: the next update empties the screen.
    await selectPortalSection(page,names.clients);state.removed=true;await page.getByRole('button',{name:t('Actualizar datos','Refresh data')}).click()
    await page.getByText(t('Acceso no disponible','Access unavailable')).waitFor();assert.equal(await page.getByText('Café del Pueblo').count(),0)
   }
   assert.deepEqual(errors,[]);await context.close()
  }
  console.log(`PASS platform team ${width} ${lang} ${theme}`)
 }
} finally {await browser?.close();await server.close()}
