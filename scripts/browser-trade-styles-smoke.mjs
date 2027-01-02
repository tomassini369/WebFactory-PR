import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {preview} from 'vite'
import {chromium,webkit} from 'playwright'
import {coveredName,loudNotTappable,weakText} from './qa-readable-text.mjs'
import {isMusicStyle,pageStyles} from '../shared/page-styles.mjs'

// The sample page of each trade in each of its styles.
const port=Number(process.env.QA_PORT||7022),base='http://127.0.0.1:'+port+'/templates/'
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const isWebkit=process.env.QA_ENGINE==='webkit'
const launch=()=>(isWebkit?webkit:chromium).launch(isWebkit?undefined:{...(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH}:{}),args:['--no-sandbox']})
let browser=await launch()
const open=async(width,address,options={})=>{
 const context=await browser.newContext({viewport:{width,height:width<600?844:900},...options}),page=await context.newPage(),errors=[];page.setDefaultTimeout(15000)
 await context.addInitScript(()=>localStorage.setItem('webfactory-language','es'))
 page.on('pageerror',error=>errors.push(error.message))
 await page.goto(base+address);return {page,errors,close:()=>context.close()}
}
const food=['brisa-cocina','mesa-viva','sazon-en-ruedas','masa-y-miga'],shops=['luna-market'],studios=['atelier-nueve','fuerza-local']
const check=async(style,slug,width)=>{
 const where=style.id+' on '+slug+' '+width,{page,errors,close}=await open(width,slug+'?estilo='+style.id)
 const readable=async(root,what)=>assert.deepEqual(await page.evaluate(weakText,root),[],where+' '+what+' is easy to read')
 await page.locator('.ag-'+style.id+' .ag-cover h1').waitFor();await page.evaluate(()=>document.fonts.ready)
 // the object finishes its first movement
 await page.waitForTimeout(3600)
 assert.deepEqual(await page.evaluate(coveredName),[],where+' shows the whole name in front of everything')
 const view=await page.evaluate(()=>({wide:document.documentElement.scrollWidth-innerWidth,cut:[...document.querySelectorAll('.ag-copy h1 span')].some(n=>{const r=n.getBoundingClientRect();return r.left<-2||r.right>innerWidth}),
  small:[...document.querySelectorAll('.ag-cover :is(button,summary,a),.hl-nav button')].filter(n=>!n.closest('.ag-facts p')&&n.checkVisibility()&&!n.closest('details:not([open]) ul')&&n.getBoundingClientRect().height<44).map(n=>n.className+n.textContent.slice(0,30)+Math.round(n.getBoundingClientRect().height)),facts:document.querySelectorAll('.ag-facts>div').length,broken:[...document.images].filter(n=>n.complete&&!n.naturalWidth).length}))
 assert.ok(view.wide<=1&&!view.cut&&!view.small.length&&view.facts===3&&!view.broken,where+' '+JSON.stringify(view))
 assert.equal(await page.locator('.ag-picker select').evaluate(node=>getComputedStyle(node).colorScheme),'light',where+' keeps the style picker light on its white bar')
 await readable('','page');assert.deepEqual(await page.evaluate(loudNotTappable),[],where+' keeps the loud colour for what can be tapped')
 if(process.env.QA_SHOTS)await page.screenshot({path:`${process.env.QA_SHOTS}/${style.id}-${slug}-${width}.png`})
 const switcher=page.locator('.ag-object[aria-pressed]')
 if(await switcher.count()){await switcher.click();assert.equal(await switcher.getAttribute('aria-pressed'),'false',where+' obeys the tap')}
 if(style.id==='hogar'){const range=page.locator('.ts-split input');await range.fill('20');assert.equal(await page.locator('.ts-split').evaluate(node=>node.style.getPropertyValue('--cut')),'20%')}
 if(style.id==='costa'||['perla','fresco'].includes(style.id)){const before=await page.locator('.ts-plate>span,.ts-orbit,.ts-bento').first().innerText();const spot=await page.locator('.ts-plate,.ts-orbit,.ts-bento').boundingBox();await page.mouse.click(spot.x+spot.width/2,spot.y+spot.height/2);await page.waitForFunction(text=>document.querySelector('.ts-plate>span,.ts-orbit,.ts-bento').innerText!==text,before)}
 if(['esmalte','tinte'].includes(style.id)){
  // Every tap tries the next color.
  const shown=()=>page.evaluate(()=>document.querySelector('.cr-hair')?.style.filter||document.querySelector('.ts-esmalte-object').style.getPropertyValue('--polish')),before=await shown()
  await page.locator('.ag-object').click();assert.notEqual(await shown(),before,where+' tries another color')
 }
 const first=page.locator('.ts-picks button,.ts-board button').first()
 await first.click()
 const shop=shops.includes(slug),sells=shop||studios.includes(slug),opened=food.includes(slug)||sells?'.template-detail-modal':'.template-booking-modal'
 const sheet=page.locator(opened);await sheet.waitFor()
 await readable(opened,'first choice')
 if(sells){
  // A shop sells: the product goes to the cart.
  await sheet.locator('.template-detail-actions button').first().click();await page.locator('.cs-cart-line').first().waitFor()
  await page.waitForTimeout(600);await readable('.cs-checkout-overlay','cart');await page.keyboard.press('Escape');await page.locator('.cs-checkout-overlay').waitFor({state:'detached'})
 }else{await sheet.locator('.template-modal-close').click();await sheet.waitFor({state:'detached'})}
 // A shop offers no booking; a studio sells its pieces and also books its workshops.
 if(shop)assert.equal(await page.locator('.ag-actions [data-do=book]').count(),0,where+' has no booking button')
 else{
 await page.locator('.ag-actions [data-do=book]').click()
 const booking=page.locator('.template-booking-modal');await booking.waitFor()
 if(await booking.locator('.template-choice-grid button').count())await booking.locator('.template-choice-grid button').first().click()
 await booking.locator('.wf-month-calendar-heading button').last().click();await booking.locator('.wf-month-day.has-availability').first().click();await booking.locator('.template-time-grid button').first().click()
 await readable('.template-booking-modal','chosen time');await booking.locator('.template-modal-close').click();await booking.waitFor({state:'detached'})
 }
 await page.locator('.ag-actions [data-do=browse]').click();await page.locator('.template-catalog-modal').waitFor();await readable('.template-catalog-modal','catalog')
 await page.locator('.catalog-close').click();await page.locator('.template-catalog-modal').waitFor({state:'detached'})
 await page.locator('.wf-menu-trigger').click();await page.locator('.wf-public-dropdown').waitFor();await readable('.wf-public-dropdown','menu')
 assert.deepEqual(await page.locator('a[href^="/builder?template="]').evaluateAll(links=>links.map(link=>link.getAttribute('href'))),Array(2).fill(`/builder?template=${slug}&estilo=${style.id}`),where+' starts the website with the style being looked at')
 assert.deepEqual(errors,[],where);await close()
}
try{
 const only=process.env.QA_ONLY?.split(','),styles=pageStyles.filter(style=>!isMusicStyle(style.id)&&(!only||only.includes(style.id)))
 const jobs=(process.env.QA_WIDTHS||'320,390,1440').split(',').flatMap(width=>styles.flatMap(style=>(Number(width)===390?style.templates:style.templates.slice(0,1)).map(slug=>()=>check(style,slug,Number(width)).catch(error=>{error.stack=style.id+' on '+slug+' '+width+': '+error.stack;throw error}))))
 jobs.push(async()=>{for(const slug of new Set(styles.flatMap(style=>style.templates))){
  const {page,close}=await open(390,slug+'?estilo=clasico');await page.locator('.template-hero h1').waitFor();assert.equal(await page.locator('.ag,.hl-clean').count(),0,slug+' keeps its classic look');await close()
 }})
 jobs.push(async()=>{const {page,close}=await open(390,'brisa-cocina?mesa=5');await page.locator('.cs-table-banner').waitFor();assert.equal(await page.locator('.ag-main').innerText(),'Pedir a la Mesa 5');assert.deepEqual(await page.evaluate(weakText,''),[]);await close()})
 jobs.push(async()=>{const {page,close}=await open(390,'sazon-en-ruedas?estilo=taco');const table=page.locator('.ag-picker button');assert.equal(await page.locator('.cs-table-banner').count(),0);await table.click();await page.locator('.cs-table-banner').waitFor();assert.equal(await page.locator('.ag-main').innerText(),'Pedir a la Mesa 5','the truck also serves its tables');assert.match(page.url(),/estilo=taco.*mesa=5/);assert.deepEqual(await page.evaluate(weakText,''),[]);await table.click();await page.locator('.cs-table-banner').waitFor({state:'detached'});assert.equal(await page.locator('.ag-main').innerText(),'Ordenar');await close()})
 jobs.push(async()=>{const {page,close}=await open(390,'northline-barber?estilo=maquina',{reducedMotion:'reduce'});await page.locator('.ts-maquina[data-on]').waitFor();assert.equal(await page.locator('.ts-hair').evaluate(node=>getComputedStyle(node).animationName),'none');assert.match(await page.locator('.ts-hair').evaluate(node=>getComputedStyle(node).clipPath),/100%/);await close()})
 // A fresh browser every 30 pages: one WebKit process does not last through the whole list on the CI machine.
 while(jobs.length){
  const batch=jobs.splice(0,30)
  await Promise.all(Array.from({length:isWebkit?2:4},async()=>{for(let job;(job=batch.shift());)await job()}))
  if(jobs.length){await browser.close();browser=await launch()}
 }
 console.log('Trade page styles smoke passed')
}finally{await browser.close();await server.close()}
