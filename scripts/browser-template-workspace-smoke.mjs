import './qa-report-error.mjs'
import {setTemplateLanguage} from './qa-template-header.mjs'
import {themeControl} from './qa-theme-control.mjs'
import {factoryLanguage,installFactoryFixture,factoryTurn,factoryView,fixtureBusiness} from './qa-factory-conversation.mjs'
import {pageStylesFor} from '../shared/page-styles.mjs'
import {finishChoices} from './qa-food-extras.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
const server=await createServer({server:{host:'127.0.0.1',port:5188,strictPort:true}})
await server.listen()
const origin='http://127.0.0.1:5188'
const {templateConfigs,templateVisualStyle}=await server.ssrLoadModule('/src/templateData.ts')
const {localizeTemplate}=await server.ssrLoadModule('/src/templateI18n.ts')
const {getNativeTemplate}=await server.ssrLoadModule('/shared/template-library.mjs')
const representatives=[...new Map(templateConfigs.map(t=>[templateVisualStyle(t.category),t])).values()]
const launch=()=>chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--single-process','--no-sandbox']}:undefined)
async function geometry(page,selector){return page.locator(selector).evaluateAll(elements=>elements.filter(e=>e.getBoundingClientRect().width>0).map(e=>{const r=e.getBoundingClientRect();return {text:e.textContent,width:r.width,height:r.height}}))}
async function noOverflow(page,label){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${label}: horizontal overflow`)}
let checked=0
try{
 for(const width of [320,390,767,768,1024,1440]){
  const browser=await launch()
  try{
   const page=await browser.newPage({viewport:{width,height:900}})
   const errors=[];page.on('pageerror',e=>errors.push(e.message))
   await page.goto(origin+'/templates');await page.locator('.template-card').first().waitFor()
   for(const theme of ['light','dark']){
    const current=await page.locator('html').getAttribute('data-wf-theme')
    const trigger=page.locator('.wf-platform-header .wf-menu-trigger'),menu=page.locator('.wf-platform-header .wf-public-dropdown')
    if(current!==theme){await trigger.click();await themeControl(menu).click();await page.waitForFunction(t=>document.documentElement.dataset.wfTheme===t,theme);await trigger.press('Escape')}
    for(const lang of ['en','es']){
    await trigger.click()
    const switcher=menu.getByRole('switch',{name:/English language|Idioma inglés/})
    if(await switcher.isChecked()!==(lang==='en'))await switcher.press('Space')
    await page.waitForFunction(l=>document.documentElement.lang===l,lang)
    await trigger.press('Escape')
    await noOverflow(page,`library ${width}/${lang}`)
    for(const box of await geometry(page,'.wf-platform-header .wf-menu-trigger,.template-group-list button,.templates-page .template-card-actions a'))assert.ok(box.width>=43.5&&box.height>=43.5,`library target ${width}: ${JSON.stringify(box)}`)
    if(width<768)assert.equal(await page.locator('.template-card-grid').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),1)
    await page.locator('.template-group-list button').last().click()
    assert.equal(await page.locator('.template-group-list [aria-pressed="true"]').count(),1)
    const card=page.locator('.template-card').first()
    const href=await card.locator('a.primary').getAttribute('href');const config=templateConfigs.find(t=>href.endsWith(t.slug))
    assert.equal(await card.locator('p').textContent(),localizeTemplate(config,lang).description)
    const style=page.getByLabel(lang==='es'?'Estilo base':'Base style',{exact:true})
    await style.selectOption('Luxury')
    assert.equal(await page.locator('.template-card').count(),0,'Care category has no luxury base')
    await page.locator('.template-empty button').click()
    assert.equal(await page.locator('.template-card').count(),templateConfigs.length)
    await style.selectOption('Luxury')
    const expected=templateConfigs.filter(t=>getNativeTemplate(t.slug).defaultStyle==='Luxury')
    const cards=page.locator('.template-card')
    assert.equal(await cards.count(),expected.length)
    for(let index=0;index<expected.length;index++){
     const native=getNativeTemplate(expected[index].slug),entry=cards.nth(index)
     assert.equal(await entry.locator('a.primary').getAttribute('href'),'/builder?template='+native.slug)
     assert.equal(await entry.locator('.template-resource-details dd').first().textContent(),lang==='es'?'Lujo':'Luxury')
     const names=lang==='es'?{products:'Productos',services:'Servicios',cart:'Carrito',bookings:'Reservaciones'}:{products:'Products',services:'Services',cart:'Cart',bookings:'Bookings'}
     assert.equal(await entry.locator('.template-resource-details dd').last().textContent(),Object.keys(names).filter(k=>native.defaults[k]).map(k=>names[k]).join(' · '))
    }
    await noOverflow(page,`filtered library ${width}/${lang}`)
    await style.selectOption('all')
    checked++
   }
   }
   await page.evaluate(()=>scrollTo(0,0))
   if(process.env.QA_SCREENSHOTS&&[390,1440].includes(width))await page.screenshot({path:`/tmp/templates-library-${width}.png`,fullPage:true})
   assert.deepEqual(errors,[])
  }finally{await browser.close()}
 }
 for(const baseConfig of representatives)for(const width of [320,390,1280]){
  const config=localizeTemplate(baseConfig,'en'),start='/builder?template='+config.slug+(pageStylesFor(config.slug).length?'&estilo=clasico':'')
  const browser=await launch()
  try{
   const page=await browser.newPage({viewport:{width,height:900}})
   await page.goto(origin+'/templates/'+config.slug+'?estilo=clasico');await page.locator('.template-hero h1').waitFor()
   await setTemplateLanguage(page,'en')
   await noOverflow(page,`demo ${config.slug}/${width}`)
   for(const box of await geometry(page,'.wf-storefront-header .wf-menu-trigger,.template-cart-button'))assert.ok(box.width>=43.5&&box.height>=43.5,`demo target ${config.slug}/${width}: ${JSON.stringify(box)}`)
   {await page.locator('.wf-storefront-header .wf-menu-trigger').click();assert.equal(await page.locator('.wf-storefront-header .wf-menu-trigger').getAttribute('aria-expanded'),'true');await page.locator('.wf-storefront-header .wf-public-dropdown a').first().click();assert.equal(await page.locator('.wf-storefront-header .wf-menu-trigger').getAttribute('aria-expanded'),'false')}
   assert.equal(await page.locator('.template-highlights article').count(),Math.min(3,config.items.length))
   if(process.env.QA_SCREENSHOTS&&width===390)await page.screenshot({path:`/tmp/template-hero-${templateVisualStyle(config.category)}.png`})
   if(config.items.length){
    await page.locator('.template-hero-actions .template-glass').click()
    await page.locator('.template-catalog-modal').waitFor()
    const buyable=config.items.find(item=>!item.appointment&&item.purchasable!==false)
    if(config.cartEnabled&&buyable){
     const card=page.locator('.template-catalog-modal .template-catalog-card').filter({has:page.getByRole('heading',{name:buyable.name,exact:true})})
     await card.locator('.template-solid').click()
     await finishChoices(page)
     await page.locator('.wf-universal-checkout').waitFor()
     assert.ok((await page.locator('.wf-universal-checkout').textContent()).includes(buyable.name))
     assert.equal(await page.locator('.wf-universal-checkout .wf-checkout-section').count(),2)
     assert.equal(await page.locator('.wf-universal-checkout input[type=radio]:checked').count(),1)
     await noOverflow(page,`checkout ${config.slug}/${width}`)
     await page.locator('.wf-universal-checkout').getByRole('button',{name:'Close checkout',exact:true}).click()
     await page.locator('.template-catalog-modal').waitFor({state:'visible'})
     await page.locator('.catalog-close').click()
    }else await page.locator('.template-catalog-modal .catalog-close').click()
    if(config.bookingEnabled){await page.locator('.template-hero-actions .template-solid').click();await page.locator('.template-booking-modal').waitFor();await page.locator('.template-booking-modal .template-modal-close').click()}
    if(process.env.QA_SCREENSHOTS&&width===390){await page.locator('#services').scrollIntoViewIfNeeded();await page.screenshot({path:`/tmp/template-catalog-${templateVisualStyle(config.category)}.png`})}
   }
   const selectors=['.template-hero','.template-hero>img','.template-hero-content','.template-hero-content h1','.template-highlights']
   const readStyle=e=>{const c=getComputedStyle(e);return {display:c.display,columns:c.gridTemplateColumns,fontSize:c.fontSize,position:c.position,borderRadius:c.borderRadius}}
   const demoStyles=[]
   if(width!==320)for(const selector of selectors)demoStyles.push(await page.locator(selector).evaluate(readStyle))
   await installFactoryFixture(page,body=>{
    assert.equal(body.current.design.templateSlug,config.slug)
    assert.deepEqual(body.current.catalog,[],'Template URL must not seed sample inventory')
    return {reply:'Template fixture configured.',business:{...fixtureBusiness(config.shortName,config.category),descriptionEn:config.description,descriptionEs:config.description,address:'123 Main St, Arecibo',mapsUrl:'https://www.google.com/maps?q=Arecibo'},features:{products:true,services:true,cart:config.cartEnabled,bookings:config.bookingEnabled,maps:true},catalog:config.items.map(item=>({type:item.type==='product'?'product':'service',nameEn:item.name,nameEs:item.name,descriptionEn:item.description,descriptionEs:item.description,price:item.price,requiresAppointment:Boolean(item.appointment),duration:item.duration||30}))}
   })
   assert.equal(await page.locator('.wf-template-notice a').last().getAttribute('href'),start)
   await page.goto(origin+start);await page.locator('.factory-workspace').waitFor()
   await factoryLanguage(page,'en')
   await factoryTurn(page,'Configure the supplied template fixture','Template fixture configured.')
   await factoryView(page,'preview');await page.frameLocator('iframe').locator('.template-hero').waitFor()
   const expected=width<768?'mobile':width<1024?'tablet':'desktop'
   assert.equal(await page.locator('.wf-device-switcher [aria-pressed="true"]').getAttribute('class'),'selected')
   assert.ok(await page.locator('.wf-template-preview-shell').evaluate((e,expected)=>e.classList.contains(expected),expected))
   const frame=page.frames().find(f=>f.parentFrame())
   assert.equal(await frame.evaluate(()=>innerWidth),expected==='mobile'?390:expected==='tablet'?768:1280)
   assert.ok(await frame.locator('.template-site').evaluate((e,style)=>e.classList.contains('visual-'+style),templateVisualStyle(config.category)))
   assert.equal(await frame.locator('.template-site').evaluate(e=>e.style.getPropertyValue('--template-accent')),config.accent)
   await noOverflow(page,`builder ${config.slug}/${width}`)
   assert.ok(await frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'iframe overflow')
   assert.equal(await frame.locator('.template-highlights article').count(),Math.min(3,config.items.length))
   assert.equal(await frame.locator('.template-location-map iframe').count(),0,'No Google iframe before an explicit choice');await frame.locator('.template-map-consent button').click();assert.equal(await frame.locator('.template-location-map iframe').count(),1,'Builder displays configured map')
   for(const selector of ['.template-feature-strip','.template-catalog-gateway','.template-booking-showcase'])assert.equal(await frame.locator(selector).count(),0)
   const purchasable=config.items.find(item=>!item.appointment&&item.purchasable!==false)
   if(config.cartEnabled&&purchasable){
    await frame.locator('.template-hero-actions .template-glass').click()
    const add=frame.locator('.template-catalog-card').filter({has:frame.getByRole('heading',{name:purchasable.name,exact:true})}).locator('.template-solid')
    await add.scrollIntoViewIfNeeded()
    const catalogPosition=await frame.locator('.template-catalog-modal').evaluate(el=>el.scrollTop)
    await add.click()
    await frame.locator('.cs-checkout').waitFor()
    await frame.locator('.cs-checkout > header > button').click()
    await frame.locator('.template-catalog-modal').waitFor({state:'visible'})
    assert.equal(await frame.locator('.template-catalog-modal').evaluate(el=>el.scrollTop),catalogPosition,'Builder cart returns to same catalog position')
    assert.ok((await frame.locator('.template-cart-button').textContent()).includes('1'),'Builder cart keeps the item')
    const original=await page.locator('iframe.wf-template-preview-frame').elementHandle()
    await factoryView(page,'chat')
    await factoryView(page,'preview')
    assert(await original.evaluate(el=>el.isConnected),'Factory preserves the same preview instance')
    assert.ok((await frame.locator('.template-cart-button').textContent()).includes('1'),'View switching preserves the cart')
    await frame.locator('.catalog-close').click()
   }
   if(width!==320){for(let i=0;i<selectors.length;i++)assert.deepEqual(await frame.locator(selectors[i]).evaluate(readStyle),demoStyles[i],`${config.slug}/${width}: demo and Builder style parity for ${selectors[i]}`)}
   if(process.env.QA_SCREENSHOTS&&width===390)await page.screenshot({path:`/tmp/templates-builder-${templateVisualStyle(config.category)}.png`})
   await page.locator('.wf-device-switcher button').first().click()
   assert.equal(await frame.evaluate(()=>innerWidth),1280)
   checked++
  }finally{await browser.close()}
 }
 console.log(`Template workspace browser checks: ${checked} library and demo/Builder cases passed`)
}finally{await server.close()}

