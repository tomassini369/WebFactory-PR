import './qa-report-error.mjs'
import {updateKitchen} from '../shared/kitchen-stations.mjs'
import {installFactoryFixture,factoryTurn} from './qa-factory-conversation.mjs';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {preview} from 'vite';
import {chromium,webkit} from 'playwright';
import {selectPortalSection} from './qa-workspace-navigation.mjs';
import {normalizeClientSection} from '../netlify/functions/client-admin.mjs';
import {BUSINESS_WEEK} from '../shared/business-hours.mjs';
const engine=process.env.QA_ENGINE==='webkit'?'webkit':'chromium',port=Number(process.env.QA_PORT||5460);
const server=process.env.QA_ORIGIN?null:await preview({preview:{host:'127.0.0.1',port,strictPort:true}}),origin=process.env.QA_ORIGIN||`http://127.0.0.1:${port}`;
const browser=await(engine==='webkit'?webkit:chromium).launch({...engine==='webkit'?(process.env.QA_WEBKIT_PATH?{executablePath:process.env.QA_WEBKIT_PATH}:{}):{...(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH}:{}),args:['--no-sandbox']},...(process.env.QA_ORIGIN&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
const out='/tmp/webfactory-platform-audit-fixes';await mkdir(out,{recursive:true});
const makeSite=hours=>({siteId:'audit-fixture',slug:'audit-fixture',revision:1,status:'active',business:{name:'Isolated audit fixture',category:'Barber',locations:[]},design:{primary:'#0b1529',secondary:'#285fa6'},catalog:[],employees:[],members:[],hours,settings:{timezone:'America/Puerto_Rico',locale:'en'},paymentRules:{},googleCalendar:{},features:{},servicePlan:{subscriptionStatus:'active',billingModel:'complimentary'}});
async function fixtures(page,state,lang){
 await page.route('**/.netlify/functions/**',async route=>{
  const req=route.request(),url=new URL(req.url()),name=url.pathname.split('/').at(-1);let data={ok:true,records:[],orders:[],bookings:[],customers:[]},status=200;
  if(name==='portal-session'){if(req.method()==='POST')assert.equal(req.postDataJSON().action,'refresh');data={ok:true,user:{id:'audit-owner',email:'audit@example.invalid',mfa:{required:false}}}}
  else if(name==='client-admin'){
   if(req.method()==='PATCH'){
    const input=req.postDataJSON();if(input.section==='kitchenRouting'){
      assert.equal(input.siteId,state.site.siteId);assert.equal(input.revision,state.site.revision)
      const kitchenRouting=normalizeClientSection(state.site,input.section,input.value,{id:'audit-owner'},{role:'owner'})
      state.site={...state.site,kitchenRouting,revision:state.site.revision+1}
      return route.fulfill({json:{ok:true,site:state.site}})
    }
    assert.equal(input.section,'hours');assert.equal(input.siteId,state.site.siteId);assert.equal(input.revision,state.site.revision);
    const hours=normalizeClientSection(state.site,'hours',input.value,{id:'audit-owner'},{role:'owner'});state.saved.push(structuredClone(hours));state.site={...state.site,hours,revision:state.site.revision+1};data={ok:true,site:state.site};
   }else{
    assert.equal(req.method(),'GET');const detail=url.searchParams.has('siteId');if(detail)state.detailReads++;else state.listReads++;
    if(state.failure===(detail?'detail':'list')){status=503;data={ok:false,message:detail?'Synthetic detail outage':'Synthetic list outage'}}
    else if(!detail&&state.failure==='malformed')data={ok:true,sites:null};
    else data=detail?{ok:true,site:state.site,membership:{role:'owner'},posOperations:{cashierEnabled:true,displayEnabled:false,profile:'auto',revision:0}}:{ok:true,sites:state.empty?[]:[{siteId:state.site.siteId,slug:state.site.slug,businessName:state.site.business.name,status:state.site.status}]};
   }
  }else if(name==='dashboard-appearance'){assert.equal(req.method(),'GET');data={ok:true,prefs:{},hasCustom:false}}
  else if(name==='portal-profile'){assert.equal(req.method(),'GET');data={ok:true,profile:{name:'',phone:'',theme:null,language:lang},hasPhoto:false,revision:0,version:'isolated-audit'}}
  else assert.equal(req.method(),'GET','Only an explicitly requested fixture hours save is allowed');
  await route.fulfill({status,json:data});
 });
}
try{
 for(const width of (process.env.QA_WIDTHS||'320,375,390,430,768,1024,1440').split(',').map(Number))for(const theme of (process.env.QA_THEMES||'light,dark').split(','))for(const lang of (process.env.QA_LANGS||'es,en').split(',')){
  const context=await browser.newContext({viewport:{width,height:950},reducedMotion:'reduce',serviceWorkers:'block'}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));await context.addInitScript(({theme,lang})=>{if(window.top===window){localStorage.setItem('webfactory-theme-v2',theme);localStorage.setItem('webfactory-language',lang)}},{theme,lang});
  const previous={enabled:true,open:'09:00',close:'17:00',breaks:[{start:'12:00',end:'13:00'}]};
  const state={site:makeSite(lang==='en'?{Monday:previous}:{}),failure:width===375?'malformed':'list',listReads:0,detailReads:0,saved:[],empty:false};await fixtures(page,state,lang);
  try{
   await page.goto(origin+'/client-admin');const retry=page.getByRole('button',{name:lang==='es'?'Reintentar':'Try again',exact:true});await retry.waitFor();
   assert.equal(await page.getByText(lang==='es'?'No hay negocios asignados.':'No businesses are assigned.',{exact:true}).count(),0);assert.equal(await page.locator('.ca-empty a[href="/builder"]').count(),0);assert(await page.getByRole('alert').isVisible());assert.equal(state.listReads,1,'No automatic access retry');
   const bounds=await retry.boundingBox();assert(bounds.width>=44&&bounds.height>=44,'Retry remains a touch target');
   state.failure='detail';await retry.focus();await page.keyboard.press('Enter');await page.getByRole('alert').filter({hasText:'Synthetic detail outage'}).waitFor();assert.equal(state.listReads,2);assert.equal(state.detailReads,1);
   state.failure='';await retry.click();await page.locator('.gd-client-dashboard').waitFor();await selectPortalSection(page,lang==='es'?'Editar página':'Edit website');
   const hours=page.locator('.ca-hours');assert.equal(await hours.locator(':scope>article').count(),7);assert.equal(await hours.locator('input[type=time]').count(),14);assert.equal(state.saved.length,0,'Rendering defaults cannot save business data');
   for(const day of BUSINESS_WEEK){const label=lang==='es'?day.es:day.en;assert.equal(await page.getByLabel(`${label} ${lang==='es'?'apertura':'open'}`,{exact:true}).count(),1);assert.equal(await page.getByLabel(`${label} ${lang==='es'?'cierre':'close'}`,{exact:true}).count(),1)}
   if(lang==='en')assert.equal(await page.getByLabel('Monday open',{exact:true}).inputValue(),'09:00');
   const group=page.locator('[data-page-section="hours"] .wf-group-hours')
   assert.equal(await group.locator('.wf-hours-summary>div').count(),7)
   const timeFields=group.locator('.wf-field-grid input[type=time]')
   assert(await timeFields.evaluateAll(inputs=>inputs.length===2&&inputs.every(input=>{
    const field=input.getBoundingClientRect(),label=input.parentElement.getBoundingClientRect()
    return field.left>=label.left-1&&field.right<=label.right+1
   })),'Opening and closing fields fit inside their columns')
   if(lang==='en'){
    const expected=await page.evaluate(()=>new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit',timeZone:'UTC'}).format(new Date('2000-01-01T17:00:00Z')))
    assert((await group.locator('.wf-hours-summary>div').first().textContent()).includes(expected))
   }
   for(const dest of ['#ca-business-menu-content','[data-page-section="hours"]']){
    assert.equal(await page.locator(dest).evaluate(el=>{el.focus();return getComputedStyle(el).outlineStyle}),'none')
   }
   await group.locator('summary').click()
   const tuesday=hours.locator(':scope>article').nth(1);assert.equal(await tuesday.getByRole('checkbox').isChecked(),false);await tuesday.getByRole('checkbox').check();
   await page.getByLabel(lang==='es'?'Martes apertura':'Tuesday open',{exact:true}).fill('10:00');await page.getByLabel(lang==='es'?'Martes cierre':'Tuesday close',{exact:true}).fill('12:00');
   const panel=page.locator('.ca-panel').filter({has:hours});await panel.getByRole('button',{name:lang==='es'?'Guardar cambios':'Save changes',exact:true}).click();await page.getByRole('status').filter({hasText:lang==='es'?'Cambios publicados':'Changes published'}).waitFor();
   assert.equal(state.saved.length,1);assert.equal(Object.keys(state.saved[0]).length,7);assert.deepEqual(state.saved[0].Martes,{enabled:true,open:'10:00',close:'12:00',breaks:[]});
   if(lang==='en'){assert.deepEqual(state.saved[0].Monday,previous);assert.equal(state.saved[0].Lunes,undefined)}
   await page.reload();await page.locator('.gd-client-dashboard').waitFor();await selectPortalSection(page,lang==='es'?'Editar página':'Edit website');assert.equal(await page.getByLabel(lang==='es'?'Martes apertura':'Tuesday open',{exact:true}).inputValue(),'10:00');assert.equal(await page.locator('.ca-hours>article').count(),7);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No horizontal overflow');assert.deepEqual(errors,[]);
   if(width===390&&lang==='es')await page.screenshot({path:`${out}/${engine}-${theme}.png`,fullPage:true});
   if(width===390&&theme==='dark'){
    let reads=0
    // The agenda opens on today in Puerto Rico (UTC-4 all year). Within the last
    // three minutes of that day the fixtures would land on tomorrow, so wait it out.
    const leftToday=86400000-(Date.now()-4*3600000)%86400000
    if(leftToday<180000)await page.waitForTimeout(leftToday+1000)
    const start=new Date(Date.now()+60000).toISOString()
    const records=['José García','Renée Ortiz','Alex Longlastnameeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee'].map((name,i)=>({kind:'order',createdAt:start,transactionId:'id-'+i,customer:{name},paymentStatus:i===1?'due':'paid',status:i===0?'completed':'confirmed',amountTotal:4000,items:[{name:'Service '+i,quantity:2}]}))
    const bookings=records.map((r,i)=>({...r,kind:'booking',bookingCode:'REF'+i,transactionId:'appt-'+i,start,employeeId:'emp',calendarToken:'isolated-fixture'}))
    state.site.business.category='Restaurant'
    state.site.catalog=[{id:'coffee',name:'Coffee',type:'product',active:true,price:3}]
    records.forEach((r,i)=>{r.queueNumber='Q'+i;r.paidAt=new Date().toISOString()})
    state.site.employees=[{id:'emp',name:'Owner',active:true}]
    for(const name of ['client-commerce-admin','client-booking-agenda'])await page.route('**/.netlify/functions/'+name+'**',route=>{reads++;assert.equal(route.request().method(),'GET');return route.fulfill({json:{ok:true,orders:records,bookings}})})
    await page.reload();await page.locator('.gd-client-dashboard').waitFor()
    const es=lang==='es'
    for(const name of [es?'Ver órdenes':'View orders',es?'Ver citas':'View appointments']){
     await selectPortalSection(page,name)
     const booking=name==='Ver citas'||name==='View appointments'
     // The list and the agenda resolve independently. Wait for this section's
     // fixtures, not a stale card from the preceding section.
     const list=page.locator('.ca-panel:has(.wf-record-filters) .ca-transactions')
     await list.locator('[data-notice-id="'+(booking?'appt-2':'id-2')+'"]').waitFor()
     if(booking)await page.locator('.ca-booking-calendar .bp-appointment').nth(2).waitFor()
     // The agenda reads again once the bookings arrive. Count from when the section
     // is quiet, so only a filter could add another read.
     for(let seen=-1;seen!==reads;){seen=reads;await page.waitForTimeout(600)}
     const original=reads
     for(const scope of booking?['.ca-booking-calendar','.ca-panel:has(.ca-transactions)']:['.ca-panel:has(.ca-transactions)']){
       const panel=page.locator(scope),f=panel.locator('.wf-record-filters'),query=f.locator('input')
       const cards=panel.locator(scope==='.ca-booking-calendar'?'.bp-appointment':'.ca-transactions article')
       await cards.nth(2).waitFor()
       assert.equal(await cards.count(),3,scope+' '+name)
       const batch=panel.locator('.ca-batch')
       if(scope==='.ca-booking-calendar'){
         await batch.locator('summary').click()
         await batch.locator('input[type=checkbox]').first().check()
       }
       await query.fill('jose garcia')
       assert.equal(await cards.count(),1)
       await f.locator('select').nth(1).selectOption('due')
       assert.equal(await cards.count(),0)
       await query.fill(booking?'ref1':'id-1')
       assert.equal(await cards.count(),1)
       await f.getByRole('button').click()
       await f.locator('select').first().selectOption('completed')
       assert.equal(await cards.count(),1)
       await f.getByRole('button').click()
       assert.equal(await cards.count(),3)
       assert(await f.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
       if(scope==='.ca-booking-calendar'){
         assert.equal(await batch.locator('input:checked').count(),0)
         await cards.first().click()
         await page.locator('dialog.bp-detail[open]').waitFor()
         await page.keyboard.press('Escape')
       }
     }
     assert.equal(reads,original)
     assert.equal(errors.length,0)
    }
    records.push({...records[0],transactionId:'cancelled',status:'cancelled',queueNumber:'X'})
    records.push({...records[0],transactionId:'refund',paymentStatus:'refunded',queueNumber:'Y'})
    records[0].items.push({name:'Coffee',quantity:1})
    await page.route('**/.netlify/functions/client-commerce-admin**',route=>{
      const req=route.request()
      if(req.method()==='GET'){
        const previous=new URL(req.url()).searchParams.get('shift')==='previous'
        const prior={...records[2],transactionId:'prior',queueNumber:'Y7',paidAt:new Date(Date.now()-86400000).toISOString()}
        return route.fulfill({json:{ok:true,orders:previous?[prior]:records,bookings:[]}})
      }
      const body=req.postDataJSON()
      assert.equal(body.action,'kitchen_status')
      assert.equal(body.transactionId,'id-0')
      records[0]=updateKitchen(records[0],body)
      return route.fulfill({json:{ok:true,record:records[0]}})
    })
    await selectPortalSection(page,es?'Preparar órdenes':'Prepare orders')
    const tickets=page.locator('[data-training="kitchen"] article')
    await tickets.first().waitFor()
    await page.locator('[data-training="kitchen"]').getByText(/Q2 ·/).waitFor()
    assert.deepEqual(await tickets.locator('header strong').evaluateAll(els=>els.map(el=>el.textContent.split(' · ')[0])),['Q0','Q2'])
    const kds=page.locator('.wf-kds'),ticket=tickets.first()
    const action=(group,name)=>group.getByRole('button',{name,exact:true})
    await action(ticket,es?'Dividir por estaciones':'Split by station').click()
    await ticket.locator('.kds-line select').last().selectOption('drinks')
    const dispatch=action(ticket,es?'Despachar orden':'Dispatch order')
    assert(await dispatch.isDisabled())
    const filter=kds.locator('.kds-filters select').last()
    await filter.selectOption('drinks')
    await ticket.locator('.kds-line').getByText(/Coffee/).waitFor()
    for(const station of ['drinks','kitchen']){
      await filter.selectOption(station)
      const line=ticket.locator('.kds-line')
      assert.equal(await line.count(),1)
      await action(line,es?'Empezar':'Start').click()
      await action(line,es?'Marcar listo':'Mark ready').click()
      await action(line,es?'Volver a preparar':'Reopen item').waitFor()
    }
    await filter.selectOption('dispatch')
    assert(await dispatch.isEnabled())
    assert(await kds.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await dispatch.click()
    await tickets.first().waitFor({state:'detached'})
    assert.equal(records[0].kitchenStatus,'completed')
    await kds.locator('.kds-filters select').first().selectOption('previous')
    await kds.getByText(/Y7 ·/).waitFor()
    assert.equal(await tickets.count(),1)
    const settings=kds.locator('.kds-config')
    await settings.locator(':scope>summary').click()
    await settings.locator('input[name=enabled]').check()
    await settings.locator('input[name=minutes]').fill('12')
    await settings.locator('details summary').click()
    await settings.locator('input[placeholder="'+(es?'Bebidas':'Drinks')+'"]').fill('Café')
    await settings.locator('select[name=product-0]').selectOption('drinks')
    await settings.locator('button[type=submit]').click()
    await filter.locator('option[value=drinks]').filter({hasText:'Café'}).waitFor({state:'attached'})
    assert.deepEqual(state.site.kitchenRouting,{enabled:true,minutes:12,labels:{drinks:'Café'},routes:[{id:'coffee',station:'drinks'}]})
    console.log('PASS local order and agenda filters, selection reset and appointment detail',engine,lang)
   }
   console.log('PASS access errors/retry, seven-day hours, labels, explicit save and reload',engine,width,theme,lang);
  }catch(error){await page.screenshot({path:`${out}/failure-${engine}.png`,fullPage:true});throw error}finally{await context.close()}
 }
 const context=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block'}),page=await context.newPage();await context.addInitScript(()=>localStorage.setItem('webfactory-language','en'));
 const state={site:makeSite({}),failure:'',listReads:0,detailReads:0,saved:[],empty:true};await fixtures(page,state,'en');await page.goto(origin+'/client-admin');await page.getByText('No businesses are assigned.',{exact:true}).waitFor();assert(await page.getByRole('link',{name:'Open Builder',exact:true}).isVisible());assert.equal(await page.getByRole('alert').count(),0);assert.equal(state.detailReads,0);await context.close();console.log('PASS genuinely empty business list remains distinct from failed access',engine);

 // Complete the actual new Builder UI with isolated HTTP fixtures. This covers
 // both invitation types without sending email, calling AI or creating identities.
 for(const {width,lang,theme,mode} of [{width:390,lang:'es',theme:'dark',mode:'complimentary'},{width:1440,lang:'en',theme:'light',mode:'trial'}]){
  const es=lang==='es',context=await browser.newContext({viewport:{width,height:950},reducedMotion:'reduce',serviceWorkers:'block'}),page=await context.newPage(),errors=[];
  const email='onboarding@example.invalid',token='isolated-invite',id='site-00000000-0000-4000-8000-000000000002',policies={privacy:'Fixture privacy notice',terms:'Fixture purchase terms',refund:'Fixture return and cancellation rules'};
  let createPayload,signupPayload,aiCalls=0,signupCalls=0,confirmed=false;
  page.on('pageerror',e=>errors.push(e.message));
  await context.addInitScript(({theme,lang})=>{if(window.top===window){localStorage.setItem('webfactory-theme-v2',theme);localStorage.setItem('webfactory-language',lang)}},{theme,lang});
  const state={site:{...makeSite({}),siteId:id,slug:'isolated-studio'},failure:'',listReads:0,detailReads:0,saved:[],empty:false};await fixtures(page,state,lang);
  await page.route('**/.netlify/functions/portal-session',route=>route.fulfill({json:{ok:true,user:confirmed?{id:'onboarding-owner',email,mfa:{required:false,enrolled:false,policyRequired:true,verified:false,needsLogin:false}}:null}}));
  await page.route('**/.netlify/functions/'+mode+'-invite-status?*',async route=>{assert.equal(route.request().method(),'GET');assert.equal(new URL(route.request().url()).searchParams.get('token'),token);await route.fulfill({json:{ok:true,valid:true,email}})});
  const language=es?'es':'en',firstReply=es?'Propuesta de prueba lista.':'Synthetic proposal ready.',secondReply=es?'Correo de invitación protegido.':'Invited email preserved.';
  await installFactoryFixture(page,(body,turn)=>{
   aiCalls++;
   assert.equal(body.current.business.email,email,'Invitation email is resolved before AI');
   if(turn===2){assert.equal(body.current.business.contactName,'Fixture Owner');assert.equal(body.current.business.name,'Isolated studio');return {language,reply:secondReply}}
   assert.equal(turn,1);
   return {language,reply:firstReply,
    business:{nameEn:'Isolated studio',nameEs:'Estudio aislado',contactName:'Fixture Owner',email:'wrong@example.invalid',descriptionEn:'Fixture',descriptionEs:'Prueba',category:'Other'},
    design:{templateSlug:'',customLayout:'split',style:'Modern',primary:'#0B1529',secondary:'#3C86F6',sectionOrder:['catalog','team','about','gallery','contact']},
    features:{bookings:true},catalog:[{type:'service',nameEn:'Fixture service',nameEs:'Servicio de prueba',descriptionEn:'Fixture service',descriptionEs:'Prueba',price:25,requiresAppointment:true,duration:30}],
    team:[{name:'Fixture professional',roleEn:'Professional',roleEs:'Profesional',serviceIndexes:[0]}],
    payments:{methods:{stripe:false,ath:false,inPerson:true},bookingPayment:'in_person',productPayment:'in_person'},policies};
  });
  await page.route('**/.netlify/functions/request-saas-site',async route=>{assert.equal(route.request().method(),'POST');createPayload=route.request().postDataJSON();await route.fulfill({json:{ok:true,siteId:id,slug:'isolated-studio',portalUrl:origin+'/client-admin?onboarding=1',publicUrl:origin+'/sites/isolated-studio',registrationRequired:true}})});
  await page.route('**/.netlify/functions/business-owner-register',async route=>{assert.equal(route.request().method(),'POST');signupCalls++;signupPayload=route.request().postDataJSON();await route.fulfill({status:202,json:{ok:true,confirmationRequired:true}})});
  await page.route('**/.netlify/functions/marketplace-register',async route=>{assert.deepEqual(route.request().postDataJSON(),{action:'confirm',token:'fixture-confirmation'});confirmed=true;await route.fulfill({json:{ok:true,signedIn:true,destination:'business'}})});
  try{
   await page.goto(origin+'/builder?'+mode+'_invite='+token);await page.locator('.wf-invite-banner').waitFor();
   assert.equal(await page.locator('.wf-builder-nav').count(),0,'Public creation is conversational');
   await factoryTurn(page,'Synthetic fixture describing all business requirements.',firstReply);
   await factoryTurn(page,'Verify the invitation remains unchanged.',secondReply);
   assert.equal(aiCalls,2);
   const areaEditor=page.locator('.factory-coverage')
   await areaEditor.locator(':scope>summary').click()
   await areaEditor.locator('select').selectOption('mobile')
   await areaEditor.locator(':scope>summary').click()
   await page.getByRole('button',{name:es?'Revisar y finalizar':'Review and finish',exact:true}).click()
   assert(await areaEditor.locator('details[open] summary').evaluate(el=>document.activeElement===el))
   await areaEditor.getByRole('searchbox').fill('bayamon')
   await areaEditor.getByRole('checkbox',{name:'Bayamón'}).check()
   await areaEditor.locator(':scope>summary').click()
   await page.getByRole('button',{name:es?'Configurar horario colectivo':'Set business-wide hours',exact:true}).click();
   const hours=page.locator('.factory-schedule');await hours.waitFor();
   await hours.getByRole('button',{name:es?'Lun–Sáb':'Mon–Sat',exact:true}).click();
   assert.equal(await hours.locator('input[type=checkbox]:checked').count(),6);
   assert.equal(await hours.getByRole('checkbox',{name:es?'Domingo':'Sunday',exact:true}).isChecked(),false);
   await hours.locator('input[type=time]').nth(0).fill('09:30');await hours.locator('input[type=time]').nth(1).fill('17:30');
   await hours.getByRole('button',{name:es?'Aplicar horario':'Apply hours',exact:true}).click();
   await page.getByRole('button',{name:es?'Revisar y finalizar':'Review and finish',exact:true}).click();
   await page.locator('.wf-publication-review').waitFor();
   const policyFields=page.locator('.wf-publication-review textarea');assert.equal(await policyFields.count(),3);
   for(const [index,value] of Object.values(policies).entries())assert.equal(await policyFields.nth(index).inputValue(),value);
   assert.match(await page.locator('.wf-review-grid article').filter({hasText:es?'Horarios':'Hours'}).innerText(),es?/6 días abiertos/:/6 open days/);
   assert.equal(await page.locator('.wf-publication-review input:checked').count(),0);
   for(const input of await page.locator('.wf-publication-review input[type=checkbox]').all())await input.check();
   const create=page.getByRole('button',{name:es?'Crear mi cuenta':'Create my account',exact:true});
   await create.click();await page.getByRole('heading',{name:es?'Completa tu registro':'Complete your registration',exact:true}).waitFor();
   assert(createPayload);assert.equal(createPayload.orderData.client.email,email);assert.deepEqual(createPayload.orderData.business.policies,policies);assert.equal(createPayload.orderData.team.length,1);
   assert.equal(createPayload.orderData.team[0].serviceIds[0],createPayload.orderData.catalog[0].id);
   assert.equal(createPayload[mode==='trial'?'trialInviteToken':'complimentaryInviteToken'],token);
   assert.equal(createPayload.orderData.business.serviceMode,'mobile');assert.deepEqual(createPayload.orderData.business.serviceMunicipalities,['Bayamón']);
   assert.equal(createPayload.orderData.hours.Lunes.open,'09:30');assert.equal(createPayload.orderData.hours.Domingo.enabled,false);
   await page.reload();await page.getByRole('heading',{name:es?'Completa tu registro':'Complete your registration',exact:true}).waitFor();
   assert.equal(await page.locator('input[name=email]').inputValue(),email);assert(await page.locator('input[name=email]').getAttribute('readonly')!==null);
   await page.locator('input[name=repeatEmail]').fill(email);await page.locator('input[name=password]').fill('Fixture-password-123');await page.locator('input[name=repeatPassword]').fill('Fixture-password-456');
   const register=page.getByRole('button',{name:es?'Crear cuenta':'Create account',exact:true});await register.click();
   await page.getByRole('alert').filter({hasText:es?'Las contraseñas no coinciden.':'Passwords do not match.'}).waitFor();assert.equal(signupCalls,0);
   await page.locator('input[name=repeatPassword]').fill('Fixture-password-123');
   const reveal=page.getByRole('button',{name:es?'Mostrar contraseña':'Show password',exact:true});await reveal.click();assert.equal(await page.locator('input[name=password]').getAttribute('type'),'text');
   await page.getByRole('button',{name:es?'Ocultar contraseña':'Hide password',exact:true}).click();await register.click();
   await page.getByRole('status').filter({hasText:es?'Revisa tu email':'Check your email'}).waitFor();
   assert.equal(signupCalls,1);assert.equal(signupPayload.siteId,id);assert.equal(signupPayload.draftId,createPayload.draftId);assert.equal(signupPayload.email,email);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await page.goto(origin+'/cuenta#confirmation_token=fixture-confirmation');
   await page.getByRole('button',{name:es?'Confirmar cuenta':'Confirm account',exact:true}).click();
   await page.waitForURL(url=>url.pathname==='/client-admin');await page.locator('.gd-client-dashboard').waitFor();
   assert.equal(confirmed,true);assert.deepEqual(errors,[]);
   console.log('PASS conversational Builder, AI policies, invited email, grouped hours, register and confirmed portal',engine,width,theme,lang,mode);
  }catch(error){await page.screenshot({path:`${out}/onboarding-failure-${engine}.png`,fullPage:true});throw error}finally{await context.close()}
 }
}finally{await browser.close();await server?.close()}

