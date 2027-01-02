import './qa-report-error.mjs'
import {setTemplateLanguage} from './qa-template-header.mjs'
import {installFactoryFixture,factoryTurn,factoryView,fixtureBusiness} from './qa-factory-conversation.mjs'
import {finishChoices} from './qa-food-extras.mjs'
import assert from 'node:assert/strict'
import {createServer,preview} from 'vite'
import {chromium} from 'playwright'
import {defaultPageStyle,isMusicStyle,pageStylesFor} from '../shared/page-styles.mjs'
const server=await createServer({server:{middlewareMode:true},appType:'custom'})
const production=await preview({preview:{host:'127.0.0.1',port:5191,strictPort:true}})
const {templateConfigs}=await server.ssrLoadModule('/src/templateData.ts')
const {genreConfig}=await server.ssrLoadModule('/src/artist-genres/genres.ts')
const {tradeConfig}=await server.ssrLoadModule('/src/trade-styles/trades.ts')
const {localizeTemplate}=await server.ssrLoadModule('/src/templateI18n.ts')
const launch=()=>chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--single-process']}:undefined)
const cases=process.env.QA_TEMPLATE_SLUG?templateConfigs.filter(config=>config.slug===process.env.QA_TEMPLATE_SLUG):templateConfigs
assert(cases.length>0,'Choose an existing template slug')
let checked=0
// A template with page styles opens with one; its classic look keeps the same functions.
const jobs=cases.flatMap(base=>pageStylesFor(base.slug).length?[[base,''],[base,'clasico']]:[[base,'']])
try{
 for(const [base,look] of jobs)for(const lang of ['en','es']){
  const styled=pageStylesFor(base.slug).length>0&&!look,hero=styled?'.ag-cover':'.template-hero',reserve=styled?'.ag-actions [data-do=book]':'.template-hero-actions .template-solid',browse=styled?'.ag-actions [data-do=browse]':'.template-hero-actions .template-glass'
  const localized=localizeTemplate(base,lang),wear=defaultPageStyle(base.slug),config=styled?(isMusicStyle(wear)?genreConfig:tradeConfig)(localized,wear,lang==='es'):localized
  const browser=await launch()
  const page=await browser.newPage({viewport:{width:lang==='en'?390:1280,height:900}})
  try{
   console.log('Checking template functions',config.slug,look||'style',lang)
   await page.goto('http://127.0.0.1:5191/templates/'+config.slug+(look?'?estilo='+look:''))
   await page.locator(hero+' h1').waitFor()
   await setTemplateLanguage(page,lang)
   const menuTrigger=page.locator('.wf-storefront-header .wf-menu-trigger'),menuNav=page.locator('.wf-storefront-header .wf-public-dropdown')
   {
    assert.equal(await menuTrigger.locator('.wf-menu-burger > span').count(),3)
    assert.ok(await menuTrigger.evaluate(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width>=44&&r.height>=44&&s.borderTopWidth==='0px'&&s.backgroundColor==='rgba(0, 0, 0, 0)'}))
    assert.equal(await menuNav.getAttribute('inert'),'')
    await menuTrigger.press('Enter')
    await menuNav.waitFor({state:'visible'})
    await page.waitForFunction(()=>{const nav=document.querySelector('.wf-storefront-header .wf-public-dropdown');return nav&&getComputedStyle(nav).opacity==='1'})
    assert.equal(await menuNav.getAttribute('inert'),null)
    assert.ok(await menuNav.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1}))
    await page.keyboard.press('Escape')
    await menuNav.waitFor({state:'hidden'})
    assert.ok(await menuTrigger.evaluate(el=>document.activeElement===el))
   }
   assert.equal(await page.locator('.template-location-map iframe').count(),0,'No Google iframe before an explicit choice');await page.locator('.template-map-consent button').click();assert.equal(await page.locator('.template-location-map iframe').count(),1,'Demo includes sample map')
   assert.equal(await page.locator('.template-header-actions .template-cart-button').count(),config.cartEnabled?1:0)
   assert.equal(await page.locator(reserve).count(),config.bookingEnabled?1:0,`${config.slug}/${lang}: hero reservation action`)
   for(const selector of ['.template-function-showcase','.template-feature-strip','.template-catalog-gateway','.template-booking-showcase'])assert.equal(await page.locator(selector).count(),0,'No repeated feature blocks')
   assert.equal(await page.getByRole('button',{name:styled&&isMusicStyle(wear)?(lang==='es'?'Reservar fecha':'Book a date'):config.bookingLabel,exact:true}).count(),Number(config.bookingEnabled),'One primary reservation action')
   assert.equal(await page.locator('.template-highlights .template-solid,.template-highlights .template-glass').count(),0,'Highlights do not repeat catalog actions')
   await page.locator(browse).click()
   await page.locator('.template-catalog-modal').waitFor()
   for(const item of config.items){
    const card=page.locator('.template-catalog-card').filter({has:page.getByRole('heading',{name:item.name,exact:true})})
    assert.equal(await card.locator('.template-solid').count(),item.appointment?Number(config.bookingEnabled):Number(config.cartEnabled&&item.purchasable!==false),`${config.slug}/${lang}: action for ${item.id}`)
   }
   await page.locator('.catalog-close').click()
   for(const employee of config.employees){
    const matching=config.items.find(item=>item.appointment&&(item.employeeIds?.includes(employee.id)??item.employees?.some(name=>employee.name.startsWith(name))))
    if(config.employees.length>1)await page.locator('.team-card-dots').getByRole('button',{name:employee.name,exact:true}).click()
    await page.waitForFunction(name=>document.querySelector('.team-card[data-active=true] h3')?.textContent===name,employee.name)
    const team=page.locator('.team-card[data-active=true]').filter({has:page.getByRole('heading',{name:employee.name,exact:true})})
    if(!config.bookingEnabled||!matching)assert.equal(await team.locator('.team-card-book').count(),0,'Unavailable appointments have no booking action')
    else{
     await team.locator('.team-card-book').click()
     await page.locator('.template-booking-modal').waitFor()
     const selected=page.locator('.template-choice-grid .selected')
     assert.ok((await selected.textContent()).startsWith(employee.name),`${config.slug}/${lang}: team preselection`)
     assert.equal(await page.locator('.template-booking-modal h2').textContent(),matching.name)
     await page.locator('.template-booking-modal .template-modal-close').click()
    }
   }
   if(config.bookingEnabled){
    await page.locator(reserve).click()
    const choices=page.locator('.template-choice-grid button')
    if(await choices.count())await choices.first().click()
    await page.locator('.wf-month-day.has-availability').first().click()
    await page.locator('.template-time-grid button:not(:disabled)').first().click()
    await page.locator('.template-confirm-booking').click()
    const service=config.items.find(item=>item.appointment)
    const requiresPayment=(service.deposit??service.price)>0
    const checkout=page.locator('.template-booking-checkout')
    assert.equal(await checkout.count(),Number(requiresPayment),'Free reservations skip the payment checkout')
    assert.equal(await page.locator('.template-booking-modal .wf-checkout-payment').count(),Number(requiresPayment),'Only paid reservations display payment methods')
    if(requiresPayment){
      assert.deepEqual(await checkout.locator('.wf-checkout-payment input[type=radio]').evaluateAll(inputs=>inputs.map(i=>i.value)),['stripe','ath_movil'])
      await checkout.locator('input[autocomplete=name]').fill('QA customer')
      await checkout.locator('input[autocomplete=email]').fill('qa@example.invalid')
      await checkout.locator('.template-booking-actions .template-solid').click()
    }
    await page.locator('.template-booking-verified .template-solid').click()
    if((service.deposit??service.price)>0){
      await page.locator('.wf-buyer-receipt[open]').waitFor()
      assert.match(await page.locator('.wf-buyer-receipt>header small').innerText(),/DEMO|DEMOSTRACI/)
      await page.locator('.wf-buyer-receipt>header button').click()
    }else{
      await page.locator('.template-booking-confirmed').waitFor()
      await page.locator('.template-booking-modal .template-modal-close').click()
    }
   }
   const product=config.items.find(item=>!item.appointment&&item.purchasable!==false)
   if(config.cartEnabled&&product){
    await page.locator(browse).click()
    const add=page.locator('.template-catalog-card').filter({has:page.getByRole('heading',{name:product.name,exact:true})}).locator('.template-solid')
    await add.scrollIntoViewIfNeeded()
    // Playwright may scroll again to expose the button before dispatching the click.
    // Capture the user's actual position at activation, not before that adjustment.
    await add.evaluate(button=>button.addEventListener('click',()=>{window.__catalogReturnPosition=button.closest('.template-catalog-modal').scrollTop},{once:true}))
    await add.click()
    await finishChoices(page)
    const catalogPosition=await page.evaluate(()=>window.__catalogReturnPosition)
    await page.locator('.wf-universal-checkout').getByRole('button',{name:/^(?:Close checkout|Cerrar checkout)$/}).click()
    await page.locator('.template-catalog-modal').waitFor({state:'visible'})
    assert.equal(await page.locator('.template-catalog-modal').evaluate(el=>el.scrollTop),catalogPosition,config.slug+'/'+lang+': Cart returns to the same catalog position')
    assert.ok((await page.locator('.template-header .template-cart-button').textContent()).includes('1'),'Cart keeps the item')
    await page.locator('.catalog-close').click()
    await page.locator('.template-header .template-cart-button').click()
    const checkout=page.locator('.wf-universal-checkout')
    const ath=checkout.getByRole('radio',{name:'ATH Móvil',exact:true})
    await ath.check();assert(await ath.isChecked())
    await checkout.locator('form>button[type=submit]').click()
    await page.locator('.wf-buyer-receipt[open]').waitFor()
    assert.match(await page.locator('.wf-buyer-receipt .receipt-header').first().innerText(),/DEMO|DEMOSTRACI/)
    await page.locator('.wf-buyer-receipt>header button').click()
   }
   assert.equal(await page.locator('.template-demo-contact').count(),0)
   await installFactoryFixture(page,body=>{
    const state=body.current
    assert.equal(state.design.templateSlug,config.slug)
    assert.equal(state.business.category,base.category)
    assert.equal(state.features.products,base.items.some(item=>item.type==='product'))
    assert.equal(state.features.services,base.items.some(item=>item.type!=='product'))
    assert.equal(state.features.bookings,base.bookingEnabled)
    assert.equal(state.features.cart,base.cartEnabled)
    assert.equal(state.features.form,false)
    assert.deepEqual(state.catalog,[]);assert.deepEqual(state.team,[])
    return {language:lang,reply:'Template defaults verified.',business:fixtureBusiness('Isolated template fixture',base.category)}
   })
   await page.goto('http://127.0.0.1:5191/builder?template='+config.slug)
   await page.locator('.factory-workspace').waitFor()
   await factoryTurn(page,'Confirm template defaults','Template defaults verified.')
   await factoryView(page,'preview')
   await page.frameLocator('iframe.wf-template-preview-frame').locator('.template-site').waitFor()
   assert.equal(await page.evaluate(()=>localStorage.getItem('webfactory-v3-builder-draft')),null)
   checked++
   if(checked%10===0)console.log(`Completed ${checked}/${jobs.length*2} functional cases`)
  }catch(error){console.error('Template function failure',JSON.stringify({slug:config.slug,lang,url:page.url(),headings:await page.locator(hero+' h1').allTextContents().catch(()=>[]),hero:await page.locator('.template-hero-actions').allInnerTexts().catch(()=>[])}));throw error}finally{await browser.close()}
 }
 const preservedBrowser=await launch()
 try{
  const page=await preservedBrowser.newPage()
  await page.addInitScript(()=>{if(window===window.top)localStorage.setItem('webfactory-v3-builder-draft',JSON.stringify({business:{name:'Stale browser draft'},catalog:[{id:'stale'}]}))})
  let ownCatalogId,ownTeamId
  await installFactoryFixture(page,(body,turn)=>{
   const state=body.current
   if(turn===1){
    assert.equal(state.business.name,'','Old persisted draft is not resurrected')
    assert.deepEqual(state.catalog,[])
    return {reply:'Own configuration saved.',business:fixtureBusiness('Existing business','Barber'),features:{products:false,services:true,cart:false,bookings:false,calendar:false,form:true},catalog:[{type:'service',nameEn:'Own service',nameEs:'Own service',descriptionEn:'Fixture',descriptionEs:'Fixture',price:20,requiresAppointment:false,duration:30}],team:[{name:'Own team',roleEn:'Professional',roleEs:'Professional',serviceIndexes:[0]}]}
   }
   if(turn===2){
    ownCatalogId=state.catalog[0].id;ownTeamId=state.team[0].id
    return {reply:'Template changed.',design:{templateSlug:'luna-market'}}
   }
   assert.equal(turn,3)
   assert.equal(state.design.templateSlug,'luna-market')
   assert.equal(state.business.category,'Barber');assert.equal(state.features.cart,false);assert.equal(state.features.products,false);assert.equal(state.features.bookings,false);assert.equal(state.features.form,true)
   assert.equal(state.catalog[0].id,ownCatalogId);assert.equal(state.team[0].id,ownTeamId);assert.deepEqual(state.team[0].serviceIds,[ownCatalogId])
   return {reply:'Own configuration retained.'}
  })
  await page.goto('http://127.0.0.1:5191/builder?template=northline-barber')
  await factoryTurn(page,'Create my own configuration','Own configuration saved.')
  await factoryTurn(page,'Change only the template','Template changed.')
  await factoryTurn(page,'Confirm my own items and team','Own configuration retained.')
  assert.equal(await page.evaluate(()=>localStorage.getItem('webfactory-v3-builder-draft')),null)
 }finally{await preservedBrowser.close()}
 assert.equal(checked,jobs.length*2,'Every requested template and language completed')
 console.log(`Template functions: ${checked} template/language cases passed; commerce actions, employee preselection and fresh Builder defaults verified`)
}finally{await server.close();await new Promise(resolve=>production.httpServer.close(resolve))}
