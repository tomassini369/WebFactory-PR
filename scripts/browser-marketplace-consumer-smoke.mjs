import './qa-report-error.mjs'
import {assertLoginProgress} from './qa-login-progress.mjs'
import {CONSUMER_POLICY_VERSION} from '../netlify/lib/consumer-policy.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {preview} from 'vite'
import {chromium,webkit} from 'playwright'
// Closing needs the word and the right password; the copy of the data is a plain download.
async function checkCloseAccount(page,lang,width,theme){
 const es=lang==='es',panel=page.locator('dialog[open] .mk-close-account')
 assert.equal(await panel.getByRole('link',{name:es?'Descargar mis datos':'Download my data'}).getAttribute('href'),'/.netlify/functions/marketplace-account')
 await panel.getByRole('button',{name:es?'Cerrar mi cuenta':'Close my account',exact:true}).click()
 const send=panel.getByRole('button',{name:es?'Cerrar mi cuenta para siempre':'Close my account for good'})
 await panel.locator('input[name=closePassword]').fill('otra-clave')
 assert.equal(await send.isDisabled(),true)
 await panel.locator('input[name=closeWord]').fill(es?'eliminar':'delete')
 await send.click()
 await panel.getByRole('alert').filter({hasText:es?'contraseña no es correcta':'password is not correct'}).waitFor()
 for(const control of await panel.locator('a,button,input').all())if(await control.isVisible())assert((await control.boundingBox()).height>=43.5)
 assert(await panel.evaluate(node=>node.closest('dialog').scrollWidth<=node.closest('dialog').clientWidth+1))
 if(process.env.QA_SHOTS)await page.screenshot({path:process.env.QA_SHOTS+'/cerrar-'+width+'-'+theme+'-'+lang+'.png'})
}
const engine=process.env.QA_ENGINE||'chromium',widths=(process.env.QA_WIDTHS||'320,375,390,430,768,1024,1440').split(',').map(Number)
const port=Number(process.env.QA_PORT||5342)
const server=process.env.QA_ORIGIN?null:await preview({preview:{host:'127.0.0.1',port,strictPort:true}}),origin=process.env.QA_ORIGIN||`http://127.0.0.1:${port}`
const launch=engine==='webkit'?(process.env.QA_WEBKIT_PATH?{executablePath:process.env.QA_WEBKIT_PATH}:{}):(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:{})
const browser=await(engine==='webkit'?webkit:chromium).launch({...launch,...(process.env.QA_ORIGIN&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})}),artifact='/tmp/webfactory-marketplace-consumer';await mkdir(artifact,{recursive:true})
const fixture={slug:'qa-fixture',name:'QA fixture business',nameEn:'QA fixture business',nameEs:'Negocio de prueba QA',category:'barberias',categoryLabel:'Barbería',description:'Isolated test fixture',descriptionEs:'Datos aislados de prueba',descriptionEn:'Isolated test fixture',municipalities:['Arecibo'],locations:[{name:'QA location',municipalities:['Arecibo'],address:'Arecibo, PR',mapsUrl:'https://maps.google.com/?q=Arecibo',point:{lat:18.45,lng:-66.1}}],heroUrl:'/marketplace/old-san-juan-960.webp',logoUrl:'',galleryUrls:['/marketplace/old-san-juan-960.webp'],services:[{id:'test-service',name:'QA service',nameEn:'QA service',nameEs:'Servicio de prueba',price:20,type:'service',imageUrl:'/marketplace/old-san-juan-960.webp',requiresAppointment:true}]}
const qaBusiness={name:fixture.name,nameEs:fixture.nameEs,nameEn:fixture.nameEn,slug:fixture.slug,open:true},qaEntry={business:qaBusiness,image:'',timeZone:'America/Puerto_Rico',location:{name:'QA location',address:'Arecibo, PR',mapsUrl:'https://maps.google.com/?q=Arecibo'}}
const qaActivity={more:false,upcoming:[
 {...qaEntry,id:'1'.repeat(13)+'-'+'a'.repeat(64),kind:'booking',upcoming:true,status:'confirmed',title:{es:'Corte y barba',en:'Cut and beard'},at:new Date(Date.now()+50*36e5).toISOString(),professional:'Luis',manageUrl:'/.netlify/functions/manage-booking?token=qa',canChange:true,total:3500,paymentStatus:'due',receipt:false},
 {...qaEntry,id:'2'.repeat(13)+'-'+'b'.repeat(64),kind:'order',upcoming:true,status:'confirmed',title:{es:'Café',en:'Coffee'},at:new Date(Date.now()-36e5).toISOString(),total:3850,count:2,paymentStatus:'paid',receipt:true,track:{steps:['received','preparing','ready','completed'],at:1,method:'pickup'}},
 {...qaEntry,id:'3'.repeat(13)+'-'+'c'.repeat(64),kind:'waitlist',upcoming:true,status:'waiting',title:{es:'Manicura',en:'Manicure'},at:'2027-01-09',until:'2027-01-10'}],
 past:[{...qaEntry,id:'4'.repeat(13)+'-'+'d'.repeat(64),kind:'booking',upcoming:false,status:'completed',title:{es:'Corte',en:'Cut'},at:'2026-11-01T15:00:00Z',itemId:'cut',total:2500,paymentStatus:'paid_in_person',receipt:true}]}
const qaPoints={...qaBusiness,image:'',timeZone:'America/Puerto_Rico',balance:240,rewardPoints:300,rewardCents:500,expires:''}
const overflow=async p=>{
 const snapshot=await p.evaluate(()=>{
  const width=innerWidth,scrollWidth=document.documentElement.scrollWidth
  return {path:location.pathname,width,scrollWidth,overflow:scrollWidth>width+1?[...document.querySelectorAll('.mk-root *')].filter(n=>n.getBoundingClientRect().right>width+1&&getComputedStyle(n).position!=='absolute').slice(0,12).map(n=>{
   const style=getComputedStyle(n)
   return {tag:n.tagName,class:n.className,parent:n.parentElement?.className,href:n.getAttribute('href')?.split(/[?#]/)[0],text:n.textContent?.slice(0,140),width:n.getBoundingClientRect().width,font:style.font,whiteSpace:style.whiteSpace,display:style.display}
  }):[]}
 })
 if(snapshot.scrollWidth>snapshot.width+1){console.error(snapshot);await p.screenshot({path:artifact+'/overflow.png',fullPage:true})}
 assert(snapshot.scrollWidth<=snapshot.width+1,'No horizontal overflow')
}
// Signed-in consumers still navigate to the profile through the header menu,
// with no duplicate desktop/mobile account CTA in the focus order.
async function openSignedInProfileMenu(page,lang){
 const header=page.locator('.mk-header'),trigger=header.locator('.wf-public-menu > button')
 assert.equal(await header.locator('.wf-public-dropdown a[href="/webfactory-admin"]').count(),0,'No private admin destination in the signed-in public menu')
 const profileLink=header.locator('.wf-public-dropdown a[href="/cuenta#mi-perfil"]')
 await profileLink.waitFor({state:'attached'})
 assert.equal(await header.locator('.mk-phone-account,.mk-login,.mk-signup').count(),0,'Signed-in profile has no duplicate header CTA')
 assert.equal(await header.locator('a[href="/cuenta#mi-perfil"]').count(),1)
 await trigger.click()
 await profileLink.waitFor({state:'visible'})
 assert.equal((await profileLink.innerText()).trim(),lang==='es'?'Mi cuenta':'My account')
 const box=await profileLink.boundingBox()
 assert(box&&box.height>=44,'Profile remains a usable menu destination')
 await overflow(page)
 return profileLink
}
// One bar on every account screen: the same one as the Marketplace, never a second one.
async function openAccount(page){
 assert.equal(await page.locator('.mk-bottom-nav').count(),1)
 const side=page.locator('.mac-menu a[href="#mi-perfil"]')
 if(await side.isVisible()){await side.click();return page.locator('.mc-profile[data-overview=true]').waitFor()}
 const phone=page.locator('.mk-bottom-nav a[href="/cuenta#mi-perfil"]')
 if(await phone.isVisible())await phone.click()
 else{await page.locator('.wf-public-menu > button').click();await page.locator('.wf-public-dropdown a[href="/cuenta#mi-perfil"]').click()}
 await page.locator('.mc-profile[data-overview=true]').waitFor()
}
// Each line of the account opens on its own, keeps the text field readable and closes once saved.
async function editAccountField(page,title,value){
 await page.locator('#perfil .cc-row').filter({hasText:title}).click()
 const panel=page.locator('dialog.cc-panel[open]'),field=panel.locator('input,select')
 assert(await field.evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=16&&el.getBoundingClientRect().height>=44))
 if(await panel.locator('select').count())await field.selectOption(value);else await field.fill(value)
 await panel.locator('form > button').click()
 await panel.waitFor({state:'hidden'})
}
// A rounded SVG with padding can crop the Lucide glyph in WebKit. The
// decorative surface must be a separate element with an unclipped SVG.
async function assertIconDisc(disc,diameter,glyphSize,iconClass){
 await disc.waitFor({state:'visible'})
 const glyph=disc.locator(':scope > svg')
 assert.equal(await glyph.count(),1)
 if(iconClass)assert(await glyph.evaluate((node,name)=>node.classList.contains(name),iconClass),'Expected '+iconClass)
 const dimensions=await disc.evaluate(node=>{
  const svg=node.querySelector(':scope > svg'),outer=node.getBoundingClientRect(),inner=svg.getBoundingClientRect()
  const circle=getComputedStyle(node),icon=getComputedStyle(svg)
  return {diameter:outer.width,height:outer.height,glyphWidth:inner.width,glyphHeight:inner.height,
   dx:inner.x+inner.width/2-outer.x-outer.width/2,dy:inner.y+inner.height/2-outer.y-outer.height/2,
   discRadius:circle.borderRadius,iconRadius:icon.borderRadius,padding:icon.padding,overflow:icon.overflow,
   hidden:node.getAttribute('aria-hidden')}
 })
 for(const [name,value,expected] of [['disc width',dimensions.diameter,diameter],['disc height',dimensions.height,diameter],['glyph width',dimensions.glyphWidth,glyphSize],['glyph height',dimensions.glyphHeight,glyphSize],['horizontal center',dimensions.dx,0],['vertical center',dimensions.dy,0]]){
  assert(Math.abs(value-expected)<1,name+': '+JSON.stringify(dimensions))
 }
 assert.equal(dimensions.discRadius,'50%')
 assert.equal(dimensions.iconRadius,'0px')
 assert.equal(dimensions.padding,'0px')
 assert.equal(dimensions.overflow,'visible')
 assert.equal(dimensions.hidden,'true')
}
async function checkRegistrationHandoff(browser,origin,reduced){
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:reduced?'reduce':'no-preference'})
 const page=await context.newPage()
 page.setDefaultTimeout(12000)
 const registration=Promise.withResolvers(),authentication=Promise.withResolvers(),profile=Promise.withResolvers()
 let signedIn=false,submits=0
 try{
  await page.addInitScript(lang=>{
   localStorage.setItem('webfactory-language',lang)
   window.handoffMotion=[]
   const animate=Element.prototype.animate
   Element.prototype.animate=function(frames,options){
    if(this.closest('.wf-shimmer-handoff'))window.handoffMotion.push(Object.keys(frames)[0])
    return animate.call(this,frames,options)
   }
  },reduced?'es':'en')
  await page.route('**/.netlify/**',async route=>{
   const path=new URL(route.request().url()).pathname.split('/').pop()
   const reply=json=>route.fulfill({json})
   if(path==='settings')return reply({disable_signup:false,external:{email:true}})
   if(path==='portal-session')return reply({ok:true,user:signedIn?{id:'handoff-qa',email:'qa@example.invalid',roles:[],mfa:{required:false}}:null})
   if(path==='marketplace-register'){
    const payload=route.request().postDataJSON()
    assert.equal(payload.name,'QA User');assert.equal(payload.phone,'7875550199');assert.equal(payload.municipality,'Arecibo');assert.equal(payload.territory,'PR')
    submits++
    await registration.promise
    return reply({ok:true,confirmationRequired:false})
   }
   if(path==='portal-login'){
    await authentication.promise
    signedIn=true
    return reply({ok:true})
   }
   if(path==='marketplace-profile'){
    await profile.promise
    return reply({ok:true,profile:{name:'QA User',municipality:'',favorites:[],following:[],revision:0,needsAcceptance:false,restricted:false}})
   }
   return reply({ok:true,entries:[],ads:[],offers:[],truncated:false})
  })
  await page.goto(origin+'/cuenta?modo=crear',{waitUntil:'domcontentloaded'})
  const form=page.locator('.mk-auth-form:not([inert])')
  for(const [name,value] of Object.entries({name:'QA User',phone:'7875550199',email:'qa@example.invalid',repeatEmail:'wrong@example.invalid',password:'isolated test pass',repeatPassword:'isolated test pass'}))
   await form.locator('input[name='+name+']').fill(value)
  await form.locator('select[name=municipality]').selectOption('Arecibo')
  assert.equal(await form.locator('input[name=territory]').inputValue(),'Puerto Rico')
  assert(await form.locator('input[name=territory]').evaluate(input=>input.readOnly))
  await form.locator('input[type=checkbox]').nth(0).check()
  await form.locator('input[type=checkbox]').nth(1).check()
  const submit=form.locator(':scope > button')
  await submit.click()
  await form.locator('input[name=repeatEmail][aria-invalid=true]').waitFor()
  assert.equal(submits,0)
  await form.locator('input[name=repeatEmail]').fill('qa@example.invalid')
  await submit.click()
  await form.locator('button[aria-busy=true]').waitFor()
  assert.equal(await form.locator('input:not([readonly]):enabled,select:enabled').count(),0)
  assert(await submit.isDisabled())
  assert(await form.locator('input[name=territory]').evaluate(input=>input.readOnly))
  await page.evaluate(()=>{window.sameRegistrationPage=true;window.handoffMotion=[]})
  registration.resolve()
  const skeleton=page.locator('.wf-profile-skeleton')
  await skeleton.waitFor()
  assert.equal(await form.count(),0)
  const placeholder=await skeleton.elementHandle()
  authentication.resolve()
  await page.waitForURL('**/cuenta#mi-perfil')
  assert(await placeholder.evaluate(node=>node.isConnected))
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  profile.resolve()
  await page.locator('.mc-profile[data-overview=true]').waitFor()
  assert.equal(await skeleton.count(),0)
  assert(await page.evaluate(()=>window.sameRegistrationPage))
  const motion=await page.evaluate(()=>window.handoffMotion)
  if(reduced)assert.deepEqual(motion,[])
  else assert(motion.includes('maskPosition')&&motion.includes('backgroundPosition'))
  await page.locator('.wf-shimmer-handoff').waitFor({state:'detached'})
  assert.equal(submits,1)
  console.log('PASS registration → profile without invalid fields or reload, reduced motion',reduced)
 }finally{
  registration.resolve();authentication.resolve();profile.resolve()
  await context.close()
 }
}
try{
 for(const reduced of [false,true])await checkRegistrationHandoff(browser,origin,reduced)
 for(const width of widths)for(const theme of ['light','dark'])for(const lang of ['es','en']){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block',...(engine==='webkit'?{hasTouch:true}:{})})
  await context.addInitScript(({lang,theme})=>{if(window.top===window){localStorage.setItem('webfactory-language',lang);localStorage.setItem('webfactory-theme-v2',theme)}},{lang,theme})
  const page=await context.newPage(),errors=[],writes=[],resent=[],assetFailures=[];let releaseLogin;const loginGate=new Promise(resolve=>releaseLogin=resolve);let signedIn=false,rejectProfile=true,profile={name:'QA consumer',municipality:'',favorites:[],following:[],revision:0,needsAcceptance:true,restricted:false}
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',response=>{const url=new URL(response.url());if(url.origin===new URL(origin).origin&&/\.(?:js|css)$/.test(url.pathname)&&response.status()>=400)assetFailures.push({path:url.pathname,status:response.status(),requestId:response.headers()['x-nf-request-id']||null})})
  page.on('requestfailed',request=>{const url=new URL(request.url());if(url.origin===new URL(origin).origin&&/\.(?:js|css)$/.test(url.pathname))assetFailures.push({path:url.pathname,issue:request.failure()?.errorText||'request_failed'})})
  await page.route('**/.netlify/identity/settings',r=>r.fulfill({json:{disable_signup:false,autoconfirm:false,external:{email:true}}}))
  await page.route('**/.netlify/functions/**',async r=>{
   const path=new URL(r.request().url()).pathname.split('/').at(-1),p=r.request().method()==='POST'?r.request().postDataJSON():null
   if(path==='portal-login'){assert.equal(p.scope,'marketplace');if(p.email==='missing@example.invalid')return r.fulfill({status:401,json:{ok:false}});await loginGate;signedIn=true;return r.fulfill({json:{ok:true}})}
   if(path==='portal-session'){if(p?.action==='logout')signedIn=false;return r.fulfill({json:{ok:true,user:signedIn?{id:'qa-consumer',email:'consumer@example.invalid',name:'QA consumer',confirmedAt:'2026-10-23',roles:[],mfa:{required:false,verified:false}}:null}})}
   if(path==='marketplace-ads'&&r.request().method()==='GET'&&new URL(r.request().url()).searchParams.get('scope')==='public')return r.fulfill({json:{ok:true,ads:[]}})
   if(path==='marketplace-promotions'&&r.request().method()==='GET')return r.fulfill({json:{ok:true,offers:[]}})
   if(path==='marketplace-directory')return r.fulfill({json:{ok:true,entries:[fixture],truncated:false}})
   if(path==='marketplace-reviews'&&r.request().method()==='GET'){
    const params=new URL(r.request().url()).searchParams
    const reviews=params.get('rating')==='1'?[]:[{id:'a'.repeat(64),rating:5,alias:'QA',text:'Test',updatedAt:1700000000000,revision:1}]
    return r.fulfill({json:{ok:true,reviews,average:5,total:1,nextOffset:null,distribution:[0,0,0,0,1]}})
   }
   if(path==='marketplace-business')return r.fulfill({json:{ok:true,business:fixture}})
   if(path==='marketplace-activity'&&r.request().method()==='GET'){
    assert(signedIn);const params=new URL(r.request().url()).searchParams
    if(params.has('receipt'))return r.fulfill({json:{ok:true,status:'ready',timeZone:'America/Puerto_Rico',receipt:{receiptId:'qa-receipt',transactionId:'qa-order',total:3850,paymentStatus:'paid',createdAt:'2026-12-01T15:00:00Z',customer:{name:'',email:''},businessName:fixture.name,items:[{name:'QA item',quantity:2,unitAmount:1925,amount:3850}]}}})
    return r.fulfill({json:{ok:true,...(params.has('points')?{points:[qaPoints]}:qaActivity)}})
   }
   if(path==='marketplace-messages'&&r.request().method()==='GET'){
    const params=new URL(r.request().url()).searchParams
    if(params.get('scope')==='inbox')return r.fulfill({json:{ok:true,conversations:[]}})
    if(params.get('slug')===fixture.slug)return r.fulfill({json:{ok:true,messages:[]}})
   }
   if(path==='marketplace-account'&&p){assert.equal(p.confirmation,'ELIMINAR');return r.fulfill({json:{ok:true,...(p.password==='QaCorrecta1'?{deleted:true}:{reason:'password'})}})}
   if(path==='marketplace-register'&&p.action==='resend'){resent.push(p.email);return r.fulfill({status:202,json:{ok:true}})}
   if(path==='marketplace-register'){writes.push(p);return r.fulfill({status:202,json:{ok:true,confirmationRequired:true}})}
   if(path==='marketplace-profile'){
    if(!signedIn)return r.fulfill({status:401,json:{ok:false}})
    if(!p&&rejectProfile)return r.fulfill({status:rejectProfile===true?403:rejectProfile,json:{ok:false,...(rejectProfile===true?{code:'EMAIL_UNCONFIRMED'}:{})}})
    if(p){assert.equal(p.revision,profile.revision);writes.push(p);profile=p.action==='accept_policy'?{...profile,needsAcceptance:false,revision:profile.revision+1}:p.action==='delete_profile'?{name:'',municipality:'',favorites:[],following:[],revision:profile.revision+1,needsAcceptance:true,restricted:false}:p.action==='minor_review'?{name:'',municipality:'',favorites:[],following:[],revision:profile.revision+1,needsAcceptance:true,restricted:true}:p.action==='profile'?{...profile,name:p.name,municipality:p.municipality,revision:profile.revision+1}:{...profile,[p.action==='follow'?'following':'favorites']:p.saved?[fixture.slug]:[],revision:profile.revision+1}}
    return r.fulfill({json:{ok:true,profile}})
   }
   return r.fulfill({status:500,json:{ok:false,message:'Unexpected private request'}})
  })
  await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await page.locator('.mk-hero .mk-search-button').click();await page.locator('.mk-explore-header').waitFor();
  try{await page.locator('.wf-explore-card:not([data-sponsored])').waitFor()}catch(error){
   await page.screenshot({path:`${artifact}/load-failure-${width}-${theme}-${lang}-${engine}.png`,fullPage:true}).catch(()=>{});
   const rendered=await page.locator('body').innerText({timeout:2000}).catch(()=>'Page unavailable');
   console.error('CONSUMER_LOAD_FAILURE',JSON.stringify({engine,width,theme,lang,pageErrors:errors,assetFailures,rendered:rendered.slice(0,1800)}));throw error;
  }
  await overflow(page)
  const tile=page.locator('.wf-explore-card:not([data-sponsored])')
  assert((await tile.first().locator('.wf-explore-info').boundingBox()).width>=120,'The buttons never squeeze the name of the business')
  assert.equal(await tile.locator('.wf-explore-info > strong').innerText(),lang==='es'?fixture.nameEs:fixture.nameEn)
  await tile.locator('.wf-explore-primary').click()
  await page.waitForURL('**/#feed-negocios/qa-fixture')
  const feedProfile=page.locator('.mk-directory-feed .mk-reel header a')
  assert.equal(await feedProfile.getAttribute('href'),'/negocios/qa-fixture?desde=marketplace')
  assert((await feedProfile.getAttribute('aria-label')).startsWith(lang==='es'?'Ver perfil del negocio':'View business profile'))
  const feedCard=page.locator('.mk-directory-feed .mk-reel').first()
  const tools=feedCard.locator('.mp-actions>button')
  assert.equal(await tools.count(),3)
  for(const tool of await tools.all()){
   const box=await tool.boundingBox()
   assert(box && box.width>=44 && box.height>=44)
   await assertIconDisc(tool.locator(':scope > .mk-icon-disc'),48,22)
  }
  await assertIconDisc(tools.nth(2).locator(':scope > .mk-icon-disc'),48,22,'lucide-share-2')
  assert((await feedProfile.boundingBox()).height>=44)
  if(width===390){
   await page.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{window.sharedUrl=data.url}}))
   await tools.nth(2).click()
   assert.equal(await page.evaluate(()=>window.sharedUrl),new URL('/negocios/qa-fixture',origin).href)
  }
  await feedProfile.click();await page.locator('.mk-profile-intro').waitFor();assert.equal(new URL(page.url()).pathname,'/negocios/qa-fixture');const visitorReturn=page.locator('.wf-consumer-return');await visitorReturn.waitFor();assert.equal(await visitorReturn.getAttribute('href'),'/');await overflow(page)
  assert.equal(await page.locator('.mk-business-tools > :is(a,button)').count(),3)
  for(const tool of await page.locator('.mk-business-tools > :is(a,button)').all()){
   await assertIconDisc(tool.locator(':scope > .mk-icon-disc'),48,22)
  }
  await assertIconDisc(page.locator('.mk-business-tools [data-action="share"] > .mk-icon-disc'),48,22,'lucide-share-2')

  // The profile shows who they are and the reviews; products and services stay on the business website.
  assert.equal(await page.locator('.mk-service-grid,.mk-profile-tabs,#servicios').count(),0)
  await page.locator('#informacion').waitFor();assert.equal(await page.locator('.mk-bottom-nav').isVisible(),width<768)
  const reviews=page.locator('#resenas')
  await reviews.locator('.wf-review-card').waitFor()
  await reviews.locator('.wf-review-login').waitFor()
  assert.equal(await reviews.locator('[role=meter]').count(),5)
  const visitsLink=reviews.locator('.wf-review-visits a[href="/cuenta#resenas"]')
  await visitsLink.locator('svg.lucide-star').waitFor()
  assert.equal(await visitsLink.locator('svg').count(),1)
  assert.equal(await visitsLink.locator('svg.lucide-calendar-days').count(),0)

  if(width===390){
   const businessUrl=new URL('/negocios/qa-fixture',origin).href
   await page.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{window.sharedUrl=data.url}}))
   await page.locator('.mk-business-tools [data-action="share"]').click()
   assert.equal(await page.evaluate(()=>window.sharedUrl),businessUrl)
   await reviews.locator('.wf-review-actions button').last().click()
   assert.equal(await page.evaluate(()=>window.sharedUrl),businessUrl+'?review='+'a'.repeat(64)+'#resenas')
   await page.evaluate(()=>{
    Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{throw new DOMException('Cancelled','AbortError')}})
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async url=>{window.copiedUrl=url}}})
   })
   await page.locator('.mk-business-tools [data-action="share"]').click()
   assert.equal(await page.evaluate(()=>window.copiedUrl),undefined)
   assert.equal(await page.locator('.wf-confirmation').count(),0)
   await page.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:undefined}))
   await page.locator('.mk-business-tools [data-action="share"]').click()
   assert.equal(await page.evaluate(()=>window.copiedUrl),businessUrl)
   await page.locator('.wf-confirmation').filter({hasText:/Enlace copiado|Link copied/}).waitFor()
   await page.locator('.wf-confirmation').waitFor({state:'detached',timeout:6000})
   const search=reviews.locator('input[type=search]')
   await reviews.locator('.cc-search button').first().click()
   await search.fill('Test')
   await reviews.locator('.wf-review-results[aria-busy=false]').waitFor()
   assert(await search.evaluate(el=>el===document.activeElement))
   await reviews.locator('.wf-review-filters select').selectOption('1')
   await reviews.locator('.wf-review-results[aria-busy=false]:empty').waitFor({state:'attached'})
   await reviews.locator('summary').first().click()
   await overflow(page)
  }
  await page.locator('.mk-gallery-open').click();assert(await page.locator('.mk-gallery-dialog').evaluate(n=>n.open));await page.keyboard.press('Escape');assert(!await page.locator('.mk-gallery-dialog').evaluate(n=>n.open))
  const siteLink=page.locator('.mk-ficha-main');assert.equal(await siteLink.innerText(),lang==='es'?'Ver su página':'View website');assert.equal(await page.locator('.mk-profile-actions > :is(a,button)').count(),2,'No booking on the profile');assert((await siteLink.boundingBox()).height>=44)
  const siteUrl=new URL(await siteLink.getAttribute('href'),origin);assert.equal(siteUrl.pathname,'/sites/qa-fixture');assert.equal(siteUrl.searchParams.get('desde'),'marketplace')
  await page.locator('.mk-profile-actions').getByRole('link',{name:lang==='es'?'Enviar mensaje':'Send message',exact:true}).click();await page.locator('.mk-auth-card input[type=email]').waitFor();
  assert.equal(new URL(page.url()).pathname,'/cuenta');assert.equal(new URL(page.url()).hash,'#mensajes');await overflow(page)
  const accessCard=page.locator('.mk-auth-card:not(.consumer-access-loading)');await accessCard.waitFor()
  const loginBox=await accessCard.boundingBox(), loginField=await accessCard.locator('input[type=email]').boundingBox(), loginSubmit=await accessCard.locator('.mk-auth-form > button').boundingBox()
  assert(loginBox&&loginBox.width<=421&&loginBox.x>=-1&&loginBox.x+loginBox.width<=width+1,'Consumer access card is fluid and capped')
  if(width>=1024)assert(loginBox.height<=650,'Consumer desktop login stays compact')
  assert(loginField&&loginField.height>=44&&loginSubmit&&loginSubmit.height>=44,'Login controls keep accessible touch dimensions')
  assert.equal(await page.locator('.mk-header .mk-phone-account,.mk-header .mk-login,.mk-header .mk-signup').count(),0);assert(await page.getByLabel(lang==='es'?'Recordarme':'Remember me').isVisible())
  assert.equal(await page.locator('.mk-header .wf-public-dropdown a[href="/webfactory-admin"]').count(),0,'No private admin link on consumer login')
  await page.locator('input[name=email]').fill('missing@example.invalid')
  await page.locator('input[name=password]').fill('QA fixture password only')
  await page.locator('.mk-auth-form > button').click()
  await page.getByRole('alert').filter({hasText:lang==='es'?'No pudimos iniciar sesión':'Sign-in failed'}).waitFor()
  assert.equal(new URL(page.url()).searchParams.get('modo'),null)
  await page.locator('.mk-auth-links button').first().click()
  await page.locator('input[name=name]').waitFor()
  assert.equal(await page.locator('input[name=password]').inputValue(),'')
  assert.equal(new URL(page.url()).searchParams.get('modo'),'crear')
  const strength=page.locator('.wf-password-strength'),strengthMeter=strength.locator('meter')
  await strengthMeter.waitFor();assert.equal(await strength.count(),1,'Registration has exactly one strength indicator')
  assert.equal(await strengthMeter.getAttribute('value'),'0','Strength is visible before typing')
  await page.locator('input[name=password]').fill('abc')
  assert.equal(await strengthMeter.getAttribute('value'),'1')
  await page.locator('input[name=password]').fill('fixture-only-strong-password')
  assert.equal(await strengthMeter.getAttribute('value'),'4')
  assert(await strengthMeter.evaluate(el=>{const box=el.getBoundingClientRect();return box.width>0&&box.height>=8&&getComputedStyle(el).visibility==='visible'}))
  await page.locator('input[name=password]').fill('')
  const registerBox=await accessCard.boundingBox();assert(registerBox&&registerBox.width<=421&&registerBox.x>=-1&&registerBox.x+registerBox.width<=width+1,'Registration shares the responsive width');await overflow(page)
  assert.equal(signedIn,false)
  assert.equal(writes.length,0)
  await page.locator('input[name="name"]').fill('QA consumer');await page.locator('input[name=phone]').fill('7875550199');await page.locator('select[name=municipality]').selectOption('Arecibo');await page.locator('input[name=repeatEmail]').fill('consumer@example.invalid');await page.locator('input[name=repeatPassword]').fill('QA fixture password only');await page.locator('input[name="email"]').fill('consumer@example.invalid');await page.locator('input[name="password"]').fill('QA fixture password only');await page.locator('.mk-auth-form input[type="checkbox"]').nth(0).check();await page.locator('.mk-auth-form input[type="checkbox"]').nth(1).check();await page.locator('.mk-auth-form > button').click();await page.locator('[role="status"]').filter({hasText:lang==='es'?'Revisa':'Check'}).waitFor();await page.locator('.mk-resend').click();await page.locator('.mk-resend-note[role=status]').waitFor();assert.deepEqual(resent,['consumer@example.invalid']);assert.equal(writes.length,1,'Asking for the link again never registers twice');await overflow(page);assert.equal(writes[0].phone,'7875550199');assert.equal(writes[0].municipality,'Arecibo');assert.equal(writes[0].territory,'PR');assert.equal(writes[0].acceptedTerms,true);assert.equal(writes[0].adult,true);assert.equal(writes[0].policyVersion,CONSUMER_POLICY_VERSION)
  await page.locator('input[name="password"]').fill('QA fixture password only');await page.locator('.mk-auth-form > button').click();try{await assertLoginProgress(page)}finally{releaseLogin()}await page.getByRole('alert').filter({hasText:lang==='es'?'Confirma tu correo':'Confirm your email'}).waitFor();assert.equal(await page.getByRole('heading',{name:'Log In',exact:true}).count(),0);assert.equal(await page.locator('.mac-pending a[href^="#"]').count(),0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.equal(await page.locator('#perfil').count(),0);assert.equal(writes.length,1,'Login failure must not create a consumer profile');const askAgain=page.locator('.mac-pending').getByRole('button',{name:lang==='es'?'Reenviar correo':'Resend email',exact:true}),before=resent.length;await askAgain.click();await page.locator('.mac-pending').getByRole('status').filter({hasText:lang==='es'?'enlace nuevo':'new link'}).waitFor();assert.equal(resent.length,before+1);rejectProfile=503;await page.getByRole('button',{name:lang==='es'?'Ya lo confirmé':'I confirmed it',exact:true}).click();await page.getByRole('heading',{name:lang==='es'?'No pudimos abrir tu cuenta':'We could not open your account',exact:true}).waitFor();assert.equal(await page.locator('.mk-account-title').count(),1);const retry=page.getByRole('button',{name:lang==='es'?'Intentar de nuevo':'Try again',exact:true});rejectProfile=403;await retry.click();await page.getByRole('heading',{name:lang==='es'?'Confirma tu correo':'Confirm your email',exact:true}).waitFor({state:'detached'});await retry.waitFor();rejectProfile=401;await retry.click();await page.getByRole('heading',{name:lang==='es'?'Tu sesión venció':'Your session expired',exact:true}).waitFor();await page.locator('.mac-pending .mac-orange').filter({hasText:lang==='es'?'Iniciar sesión':'Sign in'}).waitFor();rejectProfile=503;await page.reload();await retry.waitFor();rejectProfile=false;await page.getByRole('button',{name:lang==='es'?'Intentar de nuevo':'Try again',exact:true}).click();const eligibility=page.locator('.mac-pending form');await eligibility.waitFor();assert.equal(await page.getByRole('heading',{name:'Log In',exact:true}).count(),0);assert.equal(await page.locator('#perfil').count(),0);await eligibility.locator('input[type=checkbox]').nth(0).check();await eligibility.locator('input[type=checkbox]').nth(1).check();const openedThread=page.waitForResponse(r=>{const url=new URL(r.url());return r.request().method()==='GET'&&url.pathname.endsWith('/marketplace-messages')&&url.searchParams.get('slug')===fixture.slug});
  await eligibility.locator('button').click();
  const messagesScreen=page.locator('main.mc-messages')
  assert.equal((await openedThread).status(),200,'Sign-in and eligibility preserve the intended conversation')
  await messagesScreen.getByRole('heading',{name:lang==='es'?fixture.nameEs:fixture.nameEn,exact:true}).waitFor()
  assert.equal(await page.locator('.mc-profile').count(),0,'The conversation opens as its own screen')
  // The conversation fills the screen; on phones its own arrow leads to the list, and the list to the account.
  if(width<=900)await messagesScreen.getByRole('link',{name:lang==='es'?'Volver a conversaciones':'Back to conversations',exact:true}).click()
  await messagesScreen.getByRole('heading',{name:lang==='es'?'Mensajes':'Messages',exact:true}).waitFor()
  await messagesScreen.getByRole('link',{name:lang==='es'?'Volver a mi cuenta':'Back to my account',exact:true}).click()
  await page.waitForURL('**/cuenta#mi-perfil')
  const overview=page.locator('.mc-profile[data-overview=true]')
  await overview.waitFor()
  if(await page.evaluate(()=>document.documentElement.dataset.wfTheme)!==theme){await page.locator('.mk-header .wf-menu-trigger').click();await page.locator('.mk-header .wf-public-dropdown .wf-mode-pair').click();await page.keyboard.press('Escape')}
  await page.waitForFunction(t=>document.documentElement.dataset.wfTheme===t,theme)
  for(const section of ['me-gusta','resenas','favoritos']){
   await page.evaluate(key=>{location.hash=key},section)
   const tabs=page.locator('.cs-pane .cc-tabs button')
   const emptyDisc=icon=>page.locator('.cs-pane .cc-empty > .mk-icon-disc').filter({has:page.locator('svg.'+icon)})
   if(section==='resenas')await assertIconDisc(emptyDisc('lucide-message-square-text'),58,26,'lucide-message-square-text')
   await tabs.last().click()
   assert.equal(await tabs.last().getAttribute('aria-pressed'),'true')
   const emptyIcon=section==='resenas'?'lucide-message-square-text':'lucide-tag'
   await assertIconDisc(emptyDisc(emptyIcon),58,26,emptyIcon)
   await overflow(page)
   await openAccount(page)
   await overview.waitFor()
  }
  // Bookings, orders, waiting list and points come from what this email booked and bought.
  const next=overview.locator('.mac-entry:visible');assert.equal(await next.count(),width>=850?2:1);assert.match(await next.first().innerText(),lang==='es'?/Cita confirmada[\s\S]*Corte y barba/:/Booking confirmed[\s\S]*Cut and beard/)
  assert.equal(await overview.locator('.mac-tiles a').count(),4);assert.match(await overview.locator('.mac-tiles a[href="#puntos"]').innerText(),lang==='es'?/En 1 negocio/:/At 1 business/)
  await overview.locator('.mac-tiles a[href="#pedidos"]').click()
  const order=page.locator('.mac-entry');await order.waitFor();assert.equal(await order.count(),1);assert.equal(await order.locator('.mac-steps li').count(),4);assert.equal(await order.locator('.mac-steps [data-done]').count(),2)
  await order.getByRole('button',{name:lang==='es'?'Ver recibo':'View receipt'}).click();await page.locator('.wf-buyer-receipt[open]').waitFor();await page.keyboard.press('Escape');await page.locator('.wf-buyer-receipt').waitFor({state:'detached'})
  await page.locator('.mac-filter a[href="#actividad"]').click();await page.waitForFunction(()=>document.querySelectorAll('.mac-entry').length===3);await overflow(page)
  await page.locator('.mac-switch button').last().click();await page.locator('.mac-entry a[href="/sites/qa-fixture?item=cut"]').waitFor()
  await openAccount(page);await overview.waitFor();await overview.locator('.mac-tiles a[href="#puntos"]').click();assert.match(await page.locator('.mac-points').innerText(),lang==='es'?/240[\s\S]*Te faltan 60 para \$5/:/240[\s\S]*You need 60 more for \$5/);await overflow(page)
  await openAccount(page);await overview.waitFor()
  for(const control of await overview.locator('a:visible,button:visible').all()){const box=await control.boundingBox();assert(box.width>=44&&box.height>=43.5,'Every action of the account is easy to touch')}
  const summary=await overview.locator('.mc-profile-summary').boundingBox()
  const settings=await overview.locator('.mc-profile-settings').boundingBox()
  assert(summary&&settings)
  if(width>=850)assert(settings.x>=summary.x+summary.width,'Desktop settings sit beside the profile')
  else assert(settings.y>=summary.y+summary.height-1,'Mobile settings follow the profile')
  await overflow(page)

  await page.getByRole('link',{name:lang==='es'?'Editar cuenta':'Edit account',exact:true}).click();await page.locator('#perfil').waitFor();await overflow(page)
  const signOutLabel=lang==='es'?'Cerrar sesión':'Sign out'
  const profileExit=page.locator('.cs-pane').getByRole('button',{name:signOutLabel,exact:true})
  const rowStyle=node=>node.evaluate(el=>{const css=getComputedStyle(el);return [css.color,css.backgroundColor,css.borderRadius,css.borderTopWidth,css.borderBottomWidth,css.minHeight,css.fontWeight]})
  const expectedExitStyle=await rowStyle(profileExit)
  assert(parseFloat(expectedExitStyle[5])>=44 && parseFloat(expectedExitStyle[2])>0)
  assert.equal(await profileExit.locator('svg').count(),1)
  await page.locator('#perfil .cc-row').filter({hasText:lang==='es'?'Acceso y seguridad':'Sign-in and security'}).click()
  await page.locator('dialog[open] .mk-security').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('dialog[open]').waitFor({state:'hidden'})
  await page.locator('.wf-public-menu > button').click()
  const menuExit=page.locator('.wf-public-dropdown').getByRole('button',{name:signOutLabel,exact:true})
  assert((await menuExit.boundingBox()).height>=44)
  assert.equal(await menuExit.locator('svg').count(),1)
  await page.keyboard.press('Escape')

  await editAccountField(page,lang==='es'?'Municipio':'Municipality','Arecibo');assert.equal(profile.municipality,'Arecibo')
  await editAccountField(page,lang==='es'?'Nombre':'Name','Updated QA consumer');await page.waitForFunction(()=>document.querySelector('.wf-confirmation[role="status"]')?.textContent?.match(/guardado|saved/));assert.equal(profile.name,'Updated QA consumer')
  await page.goto(origin+'/negocios/qa-fixture#resenas',{waitUntil:'domcontentloaded'})
  await page.locator('.wf-consumer-return[href="/cuenta#inicio"]').waitFor()
  await reviews.locator('.wf-review-visits').waitFor()
  assert.equal(await reviews.locator('.wf-review-login').count(),0)
  await openSignedInProfileMenu(page,lang)
  await page.keyboard.press('Escape')
  await page.goto(origin+'/cuenta?negocio=qa-fixture',{waitUntil:'domcontentloaded'})
  const query=page.locator('.mk-profile-discovery-start .mk-query-field input')
  await query.focus()
  const scene=page.locator('.mk-profile-street-page > .cb-scene');await scene.waitFor();assert.equal(await page.locator('.cb-scene').count(),1,'Profile home reuses one scene');assert.equal(await scene.getAttribute('aria-hidden'),'true');
  // The scene can be in the page a moment before its stylesheet when only the document was awaited.
  await page.waitForFunction(()=>{const el=document.querySelector('.mk-profile-street-page > .cb-scene');return el&&getComputedStyle(el).position==='fixed'},null,{timeout:15000});assert.equal(await scene.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
  assert.equal(await query.evaluate(el=>getComputedStyle(el).outlineStyle),'none')
  assert.deepEqual(await query.evaluate(el=>[el.closest('.cc-search-integrated'),el.closest('.mk-search-integrated')].map(node=>getComputedStyle(node).outlineStyle)),['none','none'],'No extra profile search focus outline')
  assert.equal(await page.locator('.mp-stream .mk-skeleton-expanded').count(),0)
  await page.locator('.mk-profile-discovery-start .mk-search-button').focus()
  assert(await page.locator('.mk-profile-discovery-start .mk-search-button').evaluate(el=>el===document.activeElement&&getComputedStyle(el).outlineStyle!=='none'))
  const linked=page.locator('.mk-linked-business')
  await linked.locator('[data-action="favorite"]').click()
  await linked.locator('[data-action="favorite"][aria-pressed=true]').waitFor()
  await linked.locator('[data-action="follow"]').click()
  await linked.locator('[data-action="follow"][aria-pressed=true]').waitFor()
  await query.fill('QA fixture');const homeSearch=page.locator('.mk-profile-discovery-start'),homeUrl=page.url();await homeSearch.locator('select[name=categoria]').selectOption('barberias');await homeSearch.locator('select[name=municipio]').selectOption('Arecibo');await homeSearch.locator('.mk-more-filters summary').click();await homeSearch.locator('input[name=min]').fill('10');await homeSearch.locator('input[name=max]').fill('25');await homeSearch.locator('.mk-filter-apply').click();assert.equal(await page.locator('.mk-profile-exploration').count(),0,'Profile filters do not navigate before search');assert.equal(page.url(),homeUrl);assert.equal(await homeSearch.locator('.mk-more-filters').getAttribute('open'),null);await homeSearch.locator('.mk-search-button').click();await page.locator('.mk-profile-exploration .mk-explore-header').waitFor();assert.equal(await page.locator('.mk-bottom-nav').count(),1,'Exploration keeps the one bottom bar of the Marketplace');assert.equal(await page.locator('.mk-bottom-nav a[aria-current=page]').getAttribute('href'),'/#explorar');assert.equal(await page.locator('.cb-scene').count(),0,'Exploration retains its clean feed canvas');assert.equal(new URL(page.url()).hash,'#explorar');const selectedFilters=new URL(page.url()).searchParams;for(const [key,value] of Object.entries({q:'QA fixture',categoria:'barberias',municipio:'Arecibo',min:'10',max:'25'}))assert.equal(selectedFilters.get(key),value);assert.equal(await page.locator('form[role=search]').count(),1);await overflow(page)
  const exploreQuery=page.locator('.mk-explore-header input[type=search]');await exploreQuery.click();assert.deepEqual(await exploreQuery.evaluate(el=>[el,el.closest('.cc-search-integrated'),el.closest('.mk-search-integrated')].map(node=>getComputedStyle(node).outlineStyle)),['none','none','none'],'No extra focus rectangle in authenticated exploration')
  await page.locator('.wf-explore-switch').waitFor();await page.locator('.wf-explore-card').first().waitFor();
  await page.evaluate(()=>{Object.defineProperty(navigator.geolocation,'getCurrentPosition',{configurable:true,value:ok=>queueMicrotask(()=>ok({coords:{latitude:18.45,longitude:-66.1}}))})});await page.locator('.mk-more-filters summary').click();await page.locator('.mk-filter-panel select[name=municipio]').selectOption('__nearby');await page.keyboard.press('Escape');const profileRadius=page.locator('.mk-nearby-controls input[type=range]');await profileRadius.waitFor();assert.equal(await profileRadius.getAttribute('aria-valuetext'),'5 mi');await profileRadius.press('Home');await page.locator('.wf-explore-card').first().waitFor();assert.equal(await page.locator('.wf-explore-card').count(),1);await overflow(page)
  await page.locator('.mk-explore-tabs a[href="#explorar-negocios"]').click();await page.locator('.cs-feed .cs-card').first().waitFor();assert.equal(await profileRadius.getAttribute('aria-valuetext'),'1 mi','Nearby radius survives account feed navigation');await profileRadius.press('End');assert.match(await profileRadius.getAttribute('aria-valuetext'),/Todo Puerto Rico|All Puerto Rico/,'Account uses the same whole-island slider');await page.locator('.mk-more-filters summary').click();await page.locator('.mk-filter-panel select[name=municipio]').selectOption('Arecibo');await page.keyboard.press('Escape');assert.equal(await profileRadius.count(),0);await page.locator('.mk-explore-back').click();await page.locator('.mk-profile-discovery-start').waitFor();await scene.waitFor();assert.equal(await page.locator('.cb-scene').count(),1);
  await openAccount(page);await overview.locator('.mac-stats a[href="#favoritos"]').click()
  const savedRow=page.locator('#favoritos .mk-collection-row')
  await savedRow.locator('a').click()
  const profileReturn=page.locator('.wf-consumer-return')
  await profileReturn.waitFor()
  assert.equal(await profileReturn.getAttribute('href'),'/cuenta#favoritos')
  await page.locator('.mk-business-tools [data-action="favorite"][aria-pressed=true]').waitFor()
  await page.locator('.mk-business-tools [data-action="follow"][aria-pressed=true]').click()
  await page.locator('.mk-business-tools [data-action="follow"][aria-pressed=false]').waitFor()
  assert.deepEqual(profile.following,[])
  assert.equal(await page.locator('.mk-account-message,.wf-confirmation').count(),0)
  assert.deepEqual(profile.favorites,[fixture.slug])
  await profileReturn.click()
  await savedRow.locator('[data-action="favorite"][aria-pressed=true]').click()
  await savedRow.waitFor({state:'detached'})
  assert.equal(await page.locator('.mk-account-message,.wf-confirmation').count(),0)
  assert.deepEqual(profile.favorites,[])
  if(width<=767){await page.locator('.wf-public-menu > button').click();assert.equal(await page.locator('.wf-public-menu > button').getAttribute('aria-expanded'),'true');await page.keyboard.press('Escape');assert.equal(await page.locator('.wf-public-menu > button').getAttribute('aria-expanded'),'false')}
  await openAccount(page)
  await page.locator('.mac-identity .cf').waitFor()
  await page.getByRole('link',{name:lang==='es'?'Editar cuenta':'Edit account',exact:true}).click();page.on('dialog',d=>d.accept());await page.locator('#perfil .cc-row').filter({hasText:lang==='es'?'Privacidad del perfil':'Profile privacy'}).click();await checkCloseAccount(page,lang,width,theme);await page.getByRole('button',{name:lang==='es'?'Reportar perfil de menor':'Report underage profile',exact:true}).click();await page.locator('[role=alert]').filter({hasText:lang==='es'?'en revisión':'under review'}).waitFor();assert.equal(await page.locator('#perfil').count(),0);assert.deepEqual(profile.favorites,[]);await overflow(page);await page.goto(origin+'/');const profileLink=page.locator('.mk-bottom-nav a[href="/cuenta#mi-perfil"]');await profileLink.waitFor({state:'attached'});const label=lang==='es'?'Cuenta':'Account';assert.equal(await profileLink.textContent(),label);const menuProfileLink=await openSignedInProfileMenu(page,lang);await menuProfileLink.click();await page.waitForURL('**/cuenta#mi-perfil');await page.locator('.mac-pending-quiet').waitFor();await page.locator('.wf-public-menu > button').click();await page.locator('.wf-public-dropdown').getByRole('button',{name:lang==='es'?'Cerrar sesión':'Sign out',exact:true}).click();await page.locator('.mk-auth-card').waitFor();assert.equal(signedIn,false)
  await page.goto(origin+'/');await page.locator('.mk-bottom-nav a[href="#marketplace-content"]').waitFor({state:'attached'});await page.locator('.mk-root:not([data-skeleton]) .mk-header .mk-login[href="/cuenta"]').waitFor({state:'attached'});assert.equal(await page.locator('.mk-bottom-nav a[href="/cuenta#mi-perfil"]').count(),0);assert.equal((await page.locator('.mk-header .mk-phone-account').textContent()).trim(),lang==='es'?'Iniciar sesión':'Log In');assert.equal((await page.locator('.mk-header .mk-login').textContent()).trim(),lang==='es'?'Iniciar sesión':'Log In')
  assert.equal(await page.locator('.mk-header .wf-public-dropdown a[href="/webfactory-admin"]').count(),0,'No private admin link on the public Marketplace')
  if([390,1440].includes(width))await page.screenshot({path:artifact+'/consumer-'+width+'-'+theme+'-'+lang+'-'+engine+'.png',fullPage:true})
  assert.deepEqual(errors,[]);assert(writes.every(p=>!p.role&&!p.siteId&&!p.userId));await context.close();console.log('PASS consumer signup/login/profile/favorites/logout and business gallery/catalog',width,theme,lang,engine)
 }
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),page=await context.newPage()
 await page.route('**/.netlify/functions/portal-session',r=>r.fulfill({json:{ok:true,user:null}}));await page.route('**/.netlify/identity/settings',r=>r.fulfill({json:{disable_signup:true,external:{}}}));await page.goto(origin+'/cuenta?modo=crear');await page.locator('.mk-auth-card [role="alert"]').waitFor();assert(!await page.locator('.mk-auth-form > button').isEnabled());await context.close()
 console.log('PASS unavailable registration fails closed without changing Identity settings')
}finally{await browser.close();if(server)await new Promise(resolve=>server.httpServer.close(resolve))}

