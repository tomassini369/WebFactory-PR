import './qa-report-error.mjs'
import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import {factoryView,factoryLanguage,factoryTheme,factoryTurn,installFactoryFixture} from './qa-factory-conversation.mjs'
import {png,mp3} from './fixtures/factory-media.mjs'
const base=process.env.QA_BASE||'http://127.0.0.1:5444'
const engine=process.env.QA_ENGINE==='webkit'?webkit:chromium
const launchBrowser=()=>engine.launch(engine===chromium&&process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--single-process','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader']}: {})
let browser=await launchBrowser()
try{
 for(const width of (process.env.FACTORY_QA_WIDTHS?.split(',').map(Number)??[320,375,390,430,768,1024,1440]))for(const lang of ['en','es'])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:820},serviceWorkers:'block'})
  try{
   await page.addInitScript(({lang,theme})=>{if(window===window.top){localStorage.setItem('webfactory-language',lang);localStorage.setItem('webfactory-theme-v2',theme)}},{lang,theme})
   let turns=0,uploads=0,creates=0,resetDialogs=0,acceptReset=false
   // Use the same terminal SSE contract as the production conversational endpoint.
   // The shared parser's separate legacy JSON regression remains in the Node suite.
   await installFactoryFixture(page,(body,turn)=>{
    turns=turn
    assert.equal(body.language,turn===1?lang:'en')
    assert.ok(turn===1||turn===2,'Only the two expected fixture turns are permitted')
    if(turn===2){assert.equal(body.current.business.name,'Factory Fixture');assert.equal(body.history.length,2);assert.equal(body.prompt,'Sí')}
    return {estimate:{tokens:5813,credits:2.3},language:turn===1?'en':'es',reply:turn===1?'What else?':'¿Algo más?',summaryEn:'Draft',summaryEs:'Borrador',business:turn===1?{nameEn:'Factory Fixture',nameEs:'Factory Fixture',contactName:'Fixture owner',email:'owner@example.invalid',category:'Restaurant'}:{},design:turn===1?{templateSlug:'brisa-cocina',primary:'#112233'}:{}}
   })
   await page.route('**/.netlify/functions/upload-builder-asset',route=>{uploads++;return route.abort()})
   await page.route('**/.netlify/functions/request-saas-site',route=>{creates++;return route.abort()})
   page.on('dialog',async dialog=>{if(dialog.type()==='beforeunload'){await dialog.accept();return}resetDialogs++;if(acceptReset)await dialog.accept();else await dialog.dismiss()})
   await page.goto(base+'/builder')
   const composer=page.locator('vs-prompt')
   await composer.locator('textarea').waitFor({state:'visible'})
   const attach=composer.getByRole('button',{name:/^Attach files$|^Adjuntar archivos$/})
   const send=composer.getByRole('button',{name:/^Send message$|^Enviar mensaje$/})
   assert.ok(await send.isDisabled(),'Send remains disabled in a new conversation')
   for(const button of [attach,send]){
    const box=await button.boundingBox(),icon=await button.locator('svg').boundingBox()
    assert.ok(box&&icon&&box.width>=44&&box.height>=44,'Composer circular action touch targets')
    assert.ok(Math.abs(box.x+box.width/2-icon.x-icon.width/2)<1&&Math.abs(box.y+box.height/2-icon.y-icon.height/2)<1,'Vector icon is centered in its circle')
   }
   if(width===390&&theme==='dark'){
    const chooserPromise=page.waitForEvent('filechooser')
    await attach.click()
    await (await chooserPromise).setFiles([])
    await composer.locator('.tb__picker-panel').waitFor({state:'hidden'})
    assert.ok(await attach.locator('.tb__icon').evaluate(el=>getComputedStyle(el).animationName==='factory-radio-select'&&getComputedStyle(el,'::before').animationName==='factory-radio-particles'),'Opening the native picker triggers shared motion')
    await page.emulateMedia({reducedMotion:'reduce'})
    assert.ok(await attach.locator('.tb__icon').evaluate(el=>getComputedStyle(el).animationName==='none'&&getComputedStyle(el,'::before').animationName==='none'))
    await page.emulateMedia({reducedMotion:'no-preference'})
   }
   const composerBox=await composer.boundingBox();assert.ok(composerBox&&composerBox.y>=0&&composerBox.y+composerBox.height<=821,'composer must be visible inside viewport')
   assert.equal(await page.locator('.builder-head').count(),0)
   assert.equal(await page.locator('.wf-builder-nav').count(),0)
   const header=page.locator('.wf-creation-header'),trigger=header.locator('.wf-public-menu > button'),menu=header.locator('.wf-public-dropdown')
   assert.equal(await header.locator('.wf-public-menu').count(),1)
   assert.equal(await page.locator('.factory-top .wf-public-menu').count(),0,'Workspace actions remain visible')
   assert.equal(await trigger.getAttribute('aria-expanded'),'false')
   assert.equal(await menu.isVisible(),false)
   assert.equal(await header.locator('.header-actions > .langs,.header-actions > .wf-marketplace-return,.header-actions > .wf-mode-pair,.header-actions > a').count(),0,'All platform actions are inside the top menu')
   const target=await trigger.boundingBox();assert.ok(target.width>=44&&target.height>=44)
   const borderless=()=>trigger.evaluate(el=>{const css=getComputedStyle(el);return css.borderTopWidth==='0px'&&css.backgroundColor==='rgba(0, 0, 0, 0)'&&css.boxShadow==='none'})
   assert.ok(await borderless(),'Only the menu icon is visible before opening')
   assert.equal(await trigger.locator('.wf-menu-burger > span').count(),3,'Three animated hamburger lines')
   assert.equal(await menu.getAttribute('inert'),'','Closed dropdown is noninteractive')
   assert.equal(await page.locator('.factory-top .factory-identity,.factory-workspace .factory-logo').count(),0,'No duplicate workspace identity')
   assert.equal(await page.locator('.factory-preview-empty img,.factory-preview-empty .factory-logo').count(),0)
   const mark=page.locator('.factory-wordmark');await mark.waitFor({state:'visible'})
   await mark.evaluate(img=>img.decode())
   assert.ok(await mark.evaluate(img=>img.complete&&img.naturalWidth===1536&&img.naturalHeight===1024&&img.src.includes('factory-ai-welcome')),'New supplied artwork must load unaltered')
   const actions=page.locator('.factory-actions'),actionButtons=actions.getByRole('button')
   assert.equal(await actionButtons.count(),2,'Composer actions remain separate native buttons')
   assert.equal(await actions.getByRole('radio').count(),0)
   assert.equal(await actionButtons.first().isDisabled(),true)
   // Initial review is disabled until a business name exists.
   assert.equal(await actionButtons.last().isDisabled(),true)
   assert.equal(await actions.locator('.factory-action-name[data-activated]').count(),0)
   const [leftAction,rightAction]=await Promise.all([actionButtons.first().boundingBox(),actionButtons.last().boundingBox()])
   assert.ok(leftAction&&rightAction&&leftAction.height>=44&&rightAction.height>=44&&leftAction.width>=44&&rightAction.width>=44)
   assert.ok(leftAction.x+leftAction.width+4<=rightAction.x,'Undo and Review retain separated left/right layout')
   assert.ok(await actionButtons.last().locator('.factory-action-name').evaluate(el=>getComputedStyle(el).backgroundColor==='rgb(40, 95, 166)'),'Review retains the current primary accent')
   const notice=page.locator('.factory-welcome small')
   assert.ok(await notice.evaluate(el=>{const box=el.getBoundingClientRect(),log=el.closest('.factory-messages').getBoundingClientRect();return box.top>=log.top-1&&box.bottom<=log.bottom+1}),'Welcome privacy notice is visible, not clipped at standard phone/desktop height')
   await trigger.focus();await page.keyboard.press('Enter');await menu.waitFor({state:'visible'})
   await page.waitForFunction(()=>{const el=document.querySelector('.wf-creation-header .wf-public-dropdown');return el&&getComputedStyle(el).opacity==='1'&&getComputedStyle(el).transform==='matrix(1, 0, 0, 1, 0, 0)'})
   assert.equal(await menu.getAttribute('inert'),null)
   await page.waitForFunction(()=>{const lines=document.querySelectorAll('.wf-creation-header .wf-menu-burger > span');if(lines.length!==3)return false;const [a,b,c]=Array.from(lines,line=>new DOMMatrix(getComputedStyle(line).transform));return Math.abs(a.b-Math.SQRT1_2)<.01&&Math.abs(b.b+Math.SQRT1_2)<.01&&c.e<-44})
   assert.ok(await borderless(),'The close icon also has no decorative box')
   const marketplace=menu.locator('a.wf-return-to-page')
   assert.ok(await marketplace.isVisible())
   assert.equal(await marketplace.getAttribute('href'),'/crear')
   assert.equal(await marketplace.innerText(),lang==='es'?'Volver a la página':'Return to page')
   assert.equal(await marketplace.locator('svg').count(),1)
   const menuRows=await menu.locator('[role=navigation] > a,.wf-public-menu-preference').all()
   assert.equal(menuRows.length,4)
   const rowLefts=await Promise.all(menuRows.map(row=>row.evaluate(el=>el.getBoundingClientRect().left+parseFloat(getComputedStyle(el).paddingLeft))))
   assert.ok(Math.max(...rowLefts)-Math.min(...rowLefts)<2,'Menu entries and preference labels share an alignment')
   assert.ok(await menu.evaluate(el=>{const box=el.getBoundingClientRect();return box.left>=0&&box.right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1}),'Menu stays within the viewport')
   assert.ok(await menu.getByRole('link',{name:/Log In|Iniciar sesión/}).isVisible())
   assert.ok(await menu.locator('.wf-menu-language').isVisible()&&await menu.locator('.wf-mode-pair').isVisible())
   const switchSizes=await menu.locator('.wf-menu-language,.wf-mode-pair').evaluateAll(([language,theme])=>{
    const langBox=language.getBoundingClientRect(),themeBox=theme.getBoundingClientRect(),themeTrack=theme.querySelector('span').getBoundingClientRect()
    const track=getComputedStyle(language,'::after')
    return {langWidth:langBox.width,themeWidth:themeTrack.width,langHeight:langBox.height-parseFloat(track.top)-parseFloat(track.bottom),themeHeight:themeTrack.height,langTarget:langBox.height,themeTarget:themeBox.height,langRight:langBox.right,themeRight:themeBox.right}
   })
   assert.equal(switchSizes.langWidth,76);assert.equal(switchSizes.themeWidth,76)
   assert.equal(switchSizes.langHeight,36);assert.equal(switchSizes.themeHeight,36)
   assert.ok(switchSizes.langTarget>=44&&switchSizes.themeTarget>=44&&Math.abs(switchSizes.langRight-switchSizes.themeRight)<1,'Uniform, aligned switch tracks and accessible touch targets')
   await page.keyboard.press('Escape');assert.equal(await trigger.getAttribute('aria-expanded'),'false')
   await menu.waitFor({state:'hidden'})
   assert.equal(await menu.getAttribute('inert'),'')
   if(width===390){
    await page.emulateMedia({reducedMotion:'reduce'})
    await trigger.click()
    assert.ok(await trigger.locator('.wf-menu-burger > span').first().evaluate(el=>getComputedStyle(el).transitionDuration==='0s'))
    assert.ok(await menu.evaluate(el=>getComputedStyle(el).transitionDuration==='0s'))
    await page.locator('.factory-top').click({position:{x:3,y:3}})
    await menu.waitFor({state:'hidden'})
    assert.equal(await trigger.getAttribute('aria-expanded'),'false','Outside tap dismisses the dropdown')
    await trigger.focus()
    await page.emulateMedia({reducedMotion:'no-preference'})
   }
   assert.ok(await trigger.evaluate(el=>document.activeElement===el),'Escape returns focus to the menu trigger')
   await factoryLanguage(page,lang==='en'?'es':'en');await factoryLanguage(page,lang)
   await factoryTheme(page,theme==='light'?'dark':'light');await factoryTheme(page,theme)
   const controls=page.locator('.factory-view-controls'),radios=controls.getByRole('radio')
   const reset=controls.getByRole('button',{name:/^Reset$|^Reiniciar$/})
   assert.equal(await radios.count(),width<768?2:3)
   assert.equal(await reset.count(),1,'Reset remains a momentary button')
   assert.equal(await controls.locator('input[type=radio]:checked').count(),1)
   for(const control of await controls.locator('label,.factory-radio-reset').all()){
    const box=await control.boundingBox();assert.ok(box&&box.height>=44&&box.width>=44,'Workspace action touch targets')
   }
   assert.ok(await controls.evaluate(el=>{const box=el.getBoundingClientRect();return box.left>=0&&box.right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+2}),'Segmented control stays within viewport')
   await factoryView(page,'chat')
   await radios.first().focus()
   await page.keyboard.press('ArrowRight')
   await page.locator('.factory-workspace[data-view=preview]').waitFor()
   assert.equal(await radios.nth(1).isChecked(),true,'Native keyboard radio selection')
   const devices=page.locator('.factory-device-controls'),deviceButtons=devices.getByRole('button')
   assert.equal(await deviceButtons.count(),3)
   for(const [index,label] of (lang==='es'?['Escritorio','Tableta','Móvil']:['Desktop','Tablet','Mobile']).entries()){
    const button=deviceButtons.nth(index),box=await button.boundingBox()
    assert.equal(await button.getAttribute('aria-label'),label)
    assert.equal(await button.locator('svg').count(),1)
    assert.ok(box&&box.width>=44&&box.height>=44,'Responsive device action touch target')
    assert.ok(await button.locator('svg').isVisible())
   }
   const initialDevice=width<768?2:width<1024?1:0
   assert.equal(await deviceButtons.nth(initialDevice).getAttribute('aria-pressed'),'true')
   assert.equal(await deviceButtons.nth(initialDevice).getAttribute('class'),'selected')
   await deviceButtons.nth(1).focus();await page.keyboard.press('Enter')
   assert.equal(await deviceButtons.nth(1).getAttribute('aria-pressed'),'true')
   assert.ok(await deviceButtons.nth(1).locator('.factory-device-surface').evaluate(el=>getComputedStyle(el).animationName==='factory-radio-select'&&getComputedStyle(el,'::after').animationName==='factory-radio-particles'),'Device uses shared selection and particles')
   await deviceButtons.nth(2).click()
   assert.equal(await deviceButtons.nth(2).getAttribute('aria-pressed'),'true')
   assert.equal(await devices.locator('button[aria-pressed=true]').count(),1)
   await deviceButtons.nth(0).click()
   assert.equal(await deviceButtons.nth(0).getAttribute('aria-pressed'),'true')
   assert.equal(await reset.getAttribute('aria-pressed'),null)
   await reset.click()
   assert.equal(resetDialogs,1)
   assert.equal(await page.locator('.factory-workspace').getAttribute('data-view'),'preview','Cancel reset preserves the current view')
   assert.equal(await radios.nth(1).isChecked(),true)
   await factoryView(page,width<768?'chat':'split')
   const activeLabel=controls.locator('input:checked + .factory-radio-name')
   await page.waitForFunction(()=>{const el=document.querySelector('.factory-view-controls input:checked + .factory-radio-name');return el&&getComputedStyle(el).backgroundColor==='rgb(40, 95, 166)'},{},{timeout:3000})
   assert.ok(await activeLabel.evaluate(el=>getComputedStyle(el).animationName==='factory-radio-select'&&getComputedStyle(el,'::before').animationName==='factory-radio-particles'),'Original selection and particle animations are wired')
   if(width===390&&lang==='en'){
    await page.emulateMedia({reducedMotion:'reduce'})
    assert.ok(await activeLabel.evaluate(el=>getComputedStyle(el).animationName==='none'&&getComputedStyle(el,'::before').animationName==='none'),'Reduced motion removes decorative animation')
    await page.emulateMedia({reducedMotion:'no-preference'})
   }
   if(width===390&&theme==='dark'){
     await page.setViewportSize({width,height:680})
     const compactComposer=await composer.boundingBox()
     assert.ok(compactComposer&&compactComposer.y+compactComposer.height<=681,'Composer fits a compact iPhone-sized viewport')
     await notice.scrollIntoViewIfNeeded()
     assert.ok(await notice.evaluate(el=>{const box=el.getBoundingClientRect(),log=el.closest('.factory-messages').getBoundingClientRect();return box.top>=log.top-1&&box.bottom<=log.bottom+1}),'Privacy notice stays reachable')
     await page.setViewportSize({width,height:820})
   }
   assert.ok(await page.locator('.factory-workspace').evaluate(el=>el.scrollWidth<=el.clientWidth+2))
   if((width===390||width===1440)&&theme==='dark'){
    if(width===390&&lang==='en'){
     // Verify the actual error/retry behavior in the affected mobile WebKit case.
     // One isolated failure must not apply a draft or consume a conversation turn.
     await page.route('**/api/builder-ai',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({ok:false})}),{times:1})
     const input=composer.locator('textarea')
     await input.fill('Create a restaurant')
     await send.click()
     await page.locator('.factory-error').filter({hasText:'Factory AI is not available in this environment.'}).waitFor()
     assert.equal(await input.inputValue(),'Create a restaurant','Failed request preserves the message for retry')
     assert.equal(await page.locator('.factory-message').count(),0,'Failed request is not treated as conversation history')
     assert.equal(turns,0)
     assert.equal(await actions.getByRole('button',{name:'Review and finish',exact:true}).isDisabled(),true,'Failed request does not populate the draft')
    }
    await factoryTurn(page,'Create a restaurant','What else?',width<768?'button':'keyboard')
    assert.equal(turns,1)
    assert.doesNotMatch(await page.locator('.factory-messages').innerText(),/5813|estimated credits|créditos estimados/)
    assert.ok(await send.locator('.tb__icon').evaluate(el=>getComputedStyle(el).animationName==='factory-radio-select'&&getComputedStyle(el,'::after').animationName==='factory-radio-particles'),'Sending by button or keyboard uses shared motion')
    await factoryView(page,'preview')
    for(const [index,device,frameWidth] of [[0,'desktop',1280],[1,'tablet',768],[2,'mobile',390]]){
     await deviceButtons.nth(index).click()
     const frame=page.locator('.wf-template-preview-shell.'+device+' iframe')
     await frame.waitFor({state:'visible'})
     assert.equal(await frame.evaluate(el=>parseInt(el.style.width,10)),frameWidth,'Device control changes the actual preview viewport')
    }
    await deviceButtons.nth(0).click()
    await factoryView(page,width<768?'chat':'split')
    const reviewAction=actions.getByRole('button',{name:'Review and finish',exact:true})
    await reviewAction.waitFor()
    await reviewAction.focus()
    await page.keyboard.press('Enter')
    await page.locator('.factory-review').waitFor({state:'visible'})
    const backAction=actions.getByRole('button',{name:'Back to chat',exact:true})
    const animated=backAction.locator('.factory-action-name')
    assert.ok(await animated.evaluate(el=>getComputedStyle(el).animationName==='factory-radio-select'&&getComputedStyle(el,'::before').animationName==='factory-radio-particles'),'Composer action uses the same selection and particle animation')
    assert.equal(await actions.getByRole('button',{name:'Undo',exact:true}).isDisabled(),true)
    await page.emulateMedia({reducedMotion:'reduce'})
    await backAction.click()
    await page.locator('.factory-review').waitFor({state:'detached'})
    assert.ok(await reviewAction.locator('.factory-action-name').evaluate(el=>getComputedStyle(el).animationName==='none'&&getComputedStyle(el,'::before').animationName==='none'),'Composer actions honor reduced motion')
    await page.emulateMedia({reducedMotion:'no-preference'})
    await factoryTurn(page,'Sí','¿Algo más?',width<768?'button':'keyboard')
    assert.equal(turns,2)
    assert.equal(await composer.getAttribute('lang'),'es')
    const undoAction=actions.getByRole('button',{name:'Deshacer',exact:true})
    await page.evaluate(()=>new MutationObserver((_,observer)=>{
     if(![...document.querySelectorAll('.factory-message')].some(el=>el.textContent.includes('Se deshicieron')))return
     observer.disconnect();window.qaUndoStatus=[...document.querySelectorAll('[role=status]')].map(el=>el.textContent).join(' ')
    }).observe(document.body,{subtree:true,childList:true,characterData:true}))
    await undoAction.click()
    await page.getByText('Se deshicieron los últimos cambios del borrador.',{exact:true}).waitFor()
    assert.doesNotMatch(await page.evaluate(()=>window.qaUndoStatus),/Guardado en|Saved in/,'A new change never shows under the previous "Saved"')
    assert.ok(await undoAction.locator('.factory-action-name').evaluate(el=>getComputedStyle(el).animationName==='factory-radio-select'&&getComputedStyle(el,'::after').animationName==='factory-radio-particles'),'Undo triggers the same motion without becoming a selected view')
    assert.equal(uploads,0);assert.equal(creates,0)
    assert.equal(await page.evaluate(()=>localStorage.getItem('webfactory-v3-builder-draft')),null)
    // While it still says "Saving…" the page warns before leaving; reload once it is saved.
    await page.getByRole('status').filter({hasText:/^(Guardado en esta pestaña|Saved in this tab)/}).waitFor()
    if(width===390&&lang==='en'){
     acceptReset=true
     await Promise.all([page.waitForEvent('domcontentloaded'),reset.click()])
     assert.equal(resetDialogs,2,'Confirm reset discards the temporary conversation')
    }else await page.reload()
    await composer.locator('textarea').waitFor()
    if(width===390&&lang==='en'){
     assert.equal(await page.getByText('¿Algo más?',{exact:true}).count(),0)
     await composer.locator('textarea:enabled').waitFor()
    }else await page.getByText('Se deshicieron los últimos cambios del borrador.',{exact:true}).waitFor()
    assert.equal(await composer.locator('textarea').inputValue(),'')
   }
  }catch(error){
   throw new Error('Factory viewport matrix failed: '+width+'px '+lang+' '+theme,{cause:error})
  }finally{await page.close();if(process.env.CHROMIUM_EXECUTABLE_PATH&&engine===chromium){await browser.close();browser=await launchBrowser()}}
 }
 // The actual UI is exercised with deterministic provider and upload fixtures.
 const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'})
 try{
  await page.addInitScript(()=>{if(window===window.top)localStorage.setItem('webfactory-language','en')})
  let turn=0,uploaded=[],finalRequests=0
  const baseProposal={language:'en',reply:'',business:{},design:{},features:{},catalog:[],team:[],questions:[],hours:{},payments:{methods:{}},policies:{}}
  const business={nameEn:'Media Fixture',nameEs:'Media Fixture',contactName:'Fixture Owner',email:'owner@example.invalid',slug:'media-fixture',category:'Music Artist'}
  const output=(route,proposal)=>route.fulfill({status:200,contentType:'text/event-stream',body:[{type:'reply',language:'en',text:proposal.reply.slice(0,7)},{type:'reply',language:'en',text:proposal.reply},{type:'complete',proposal}].map(event=>'data: '+JSON.stringify(event)+'\n\n').join('')})
  await page.route('**/api/builder-ai',async route=>{
   const body=route.request().postDataJSON();turn++
   assert.match(route.request().headers()['accept'],/text\/event-stream/)
   let proposal={...baseProposal}
   if(turn===1)proposal={...proposal,reply:'Tell me which images to use.',business,design:{templateSlug:'sonido-vivo-artist',primary:'#112233'},features:{cart:true,bookings:false,form:true},catalog:[{type:'service',nameEn:'Fixture performance',nameEs:'Actuación de prueba',price:100,descriptionEn:'Fixture',descriptionEs:'Prueba',requiresAppointment:false,duration:45}],team:[{name:'Fixture performer',roleEn:'Artist',roleEs:'Artista',serviceIndexes:[0]}],payments:{methods:{inPerson:true},productPayment:'in_person',bookingPayment:'in_person'},policies:{privacy:'Fixture privacy notice.',terms:'Fixture purchase terms.',refund:'Fixture refund policy.'}}
   else if(turn===2){
    assert.equal(body.current.business.name,'Media Fixture')
    assert.equal(body.attachments.length,4)
    assert.equal(body.attachments[3].document,'Fixture media notes')
    assert.equal(body.attachments[2].type,'audio/mpeg')
    assert.equal(body.attachments.filter(a=>a.preview).length,2)
    proposal={...proposal,reply:'Where should the second image go?',mediaAssignments:[{index:0,target:'logo'},{index:2,target:'music'}]}
   }else if(turn===3){
    // Unassigned media from the previous turn is sent again without selecting the file again.
    assert.equal(body.attachments.length,1)
    assert.equal(body.attachments[0].name,'cover.png')
    assert.equal(body.current.music.length,1)
    proposal={...proposal,reply:'The second image is ready for the song cover.',mediaAssignments:[{index:0,target:'cover:'+body.current.music[0].id}]}
   }else assert.fail('Unexpected provider turn')
   await output(route,proposal)
  })
  await page.route('**/.netlify/functions/upload-builder-asset',async route=>{
   const data=route.request().postDataBuffer().toString('latin1')
   const draft=/name="draftId"\r\n\r\n([a-zA-Z0-9-]+)/.exec(data)?.[1]
   const item=/name="itemId"\r\n\r\n([^\r\n]+)/.exec(data)?.[1]
   assert.ok(draft&&item)
   const audio=item.startsWith('track-')&&!item.startsWith('track-cover')&&data.includes('filename="fixture.mp3"')
   const key='drafts/'+draft+'/'+item+'-'+(uploaded.length+1)
   uploaded.push({key,item,audio})
   await route.fulfill({json:{ok:true,assetKey:key,fileName:audio?'fixture.mp3':'fixture.png',contentType:audio?'audio/mpeg':'image/png',size:128}})
  })
  await page.route('**/.netlify/functions/request-saas-site',async route=>{
   finalRequests++
   const data=route.request().postDataJSON()
   assert.ok(data.publicationReview.termsAccepted&&data.publicationReview.contentReviewed&&data.publicationReview.policiesReviewed)
   assert.equal(data.orderData.music.tracks.length,1)
   assert.equal(data.orderData.music.tracks[0].audioAssetKey,uploaded.find(a=>a.audio).key)
   assert.ok(data.orderData.music.tracks[0].coverAssetKey.startsWith('drafts/'+data.draftId+'/'))
   assert.ok(data.orderData.business.logoAssetKey.startsWith('drafts/'+data.draftId+'/'))
   // Intentional failure after inspecting the payload: no account or business is created.
   await route.fulfill({status:400,json:{ok:false,message:'Fixture stopped before creation.'}})
  })
  page.on('dialog',dialog=>dialog.accept())
  await page.goto(base+'/builder')
  const composer=page.locator('vs-prompt')
  const input=composer.locator('textarea')
  await input.fill('Create an artist website')
  await input.press('Enter')
  await page.getByText('Tell me which images to use.',{exact:true}).waitFor()
  await composer.locator('input[type=file]').setInputFiles([{name:'logo.png',mimeType:'image/png',buffer:png},{name:'cover.png',mimeType:'image/png',buffer:png},{name:'fixture.mp3',mimeType:'audio/mpeg',buffer:mp3},{name:'notes.txt',mimeType:'text/plain',buffer:Buffer.from('Fixture media notes')}])
  await input.fill('Use the logo and song, and read my notes')
  await input.press('Enter')
  await page.getByText('Where should the second image go?',{exact:true}).waitFor()
  assert.equal(uploaded.length,0);assert.equal(finalRequests,0)
  await input.fill('Use the second image as the song cover')
  await input.press('Enter')
  await page.getByText('The second image is ready for the song cover.',{exact:true}).waitFor()
  assert.equal(uploaded.length,0);assert.equal(finalRequests,0)
  await page.getByRole('button',{name:'Review and finish'}).click()
  const reviews=page.locator('.factory-review .wf-review-check input')
  assert.equal(await reviews.count(),3)
  for(let i=0;i<3;i++)await reviews.nth(i).check()
  const create=page.getByRole('button',{name:'Create my account',exact:true})
  await Promise.all([page.waitForResponse(r=>r.url().includes('/request-saas-site')),create.click()])
  await page.getByText('Fixture stopped before creation.',{exact:true}).waitFor()
  assert.equal(finalRequests,1);assert.equal(uploaded.length,3)
  await Promise.all([page.waitForResponse(r=>r.url().includes('/request-saas-site')),create.click()])
  await page.getByText('Fixture stopped before creation.',{exact:true}).waitFor()
  assert.equal(finalRequests,2);assert.equal(uploaded.length,3,'retry must reuse staged assets')
  assert.equal(await page.evaluate(()=>localStorage.getItem('webfactory-v3-builder-draft')),null)
 }finally{await page.close()}
 console.log('Factory streaming, media follow-up, consent, staged payload and retry smoke configured')

 console.log('Factory conversation viewport, context, language and temporary draft smoke passed')
}finally{await browser.close()}

