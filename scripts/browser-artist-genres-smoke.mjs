import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {preview} from 'vite'
import {chromium,webkit} from 'playwright'

// The artist page styles open only with ?muestra=nueva; the template in use stays as it is.
const port=Number(process.env.QA_PORT||7014),base='http://127.0.0.1:'+port+'/templates/'
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const isWebkit=process.env.QA_ENGINE==='webkit'
const browser=await (isWebkit?webkit:chromium).launch(isWebkit?undefined:{...(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH}:{}),args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']})
const ids=['electronica','pop','orquesta','covers','urbano','trap','rock','tropical']
const open=async(width,address,options={})=>{
 const context=await browser.newContext({viewport:{width,height:width<600?844:900},...options}),page=await context.newPage(),errors=[]
 await context.addInitScript(()=>localStorage.setItem('webfactory-language','es'))
 page.on('pageerror',error=>errors.push(error.message))
 await page.goto(base+address);return {page,errors,close:()=>context.close()}
}
// Text against the plain colour behind it, for the blocks that sit on one colour.
const weakText=root=>{
 // Measure the finished colour, not one halfway through a change.
 for(const change of document.getAnimations())if(change instanceof CSSTransition)change.finish()
 const canvas=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
 const rgba=value=>{canvas.clearRect(0,0,1,1);canvas.fillStyle=value;canvas.fillRect(0,0,1,1);return [...canvas.getImageData(0,0,1,1).data]}
 const light=([r,g,b])=>[r,g,b].map(v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0)
 const behind=node=>{for(;node;node=node.parentElement){const color=rgba(getComputedStyle(node).backgroundColor);if(color[3]>250)return color}return [255,255,255,255]}
 const parts='.ag-main,.ag-player strong,.ag-player span,.ag-facts p,.ag-facts small,.ag-facts summary,.template-section-heading p,.template-story-copy :is(h2,p),.template-contact :is(h2,p,strong,small,button),.team-card[data-active=true] :is(h3,small,li,.team-card-book),.hl-clean .is-active :is(h3,.meta-text),.template-footer :is(strong,span,a)'
 // Inside a menu or a window every word counts, except the language switch, which inverts its own colours.
 const nodes=root?[...document.querySelectorAll(root+' *')].filter(node=>[...node.childNodes].some(child=>child.nodeType===3&&child.textContent.trim())&&!node.closest('.wf-menu-language,option,[aria-hidden=true]')):[...document.querySelectorAll(parts)]
 return nodes.filter(node=>node.textContent.trim()&&node.getClientRects().length&&!(node.closest('.ag-trap')&&node.closest('.is-active'))).map(node=>{
  const a=light(rgba(getComputedStyle(node).color)),b=light(behind(node))
  return {text:node.textContent.trim().slice(0,30),in:node.className||node.parentElement.className,ratio:Math.round((Math.max(a,b)+.05)/(Math.min(a,b)+.05)*10)/10}
 }).filter(row=>row.ratio<4.5)
}
// 60% main, 30% second, 10% loud: the loud colour belongs only to what can be tapped.
const loudNotTappable=()=>{
 const canvas=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
 const rgb=value=>{canvas.clearRect(0,0,1,1);canvas.fillStyle=value;canvas.fillRect(0,0,1,1);return [...canvas.getImageData(0,0,1,1).data].join()}
 const loud=rgb(getComputedStyle(document.querySelector('.ag')).getPropertyValue('--accent').trim())
 return [...document.querySelectorAll('.ag main *,.ag footer *')].filter(node=>node.getClientRects().length&&!node.closest('button,a,input,summary,select,.ag-object,.glass-card-wrapper,.team-card-dots')).filter(node=>{
  const style=getComputedStyle(node)
  return rgb(style.backgroundColor)===loud||(rgb(style.color)===loud&&[...node.childNodes].some(child=>child.nodeType===3&&child.textContent.trim()))
 }).map(node=>node.className||node.tagName)
}
const check=async(id,width)=>{
 const where=id+' '+width,{page,errors,close}=await open(width,'sonido-vivo-artist?muestra=nueva&estilo='+id)
 await page.locator('.ag-'+id+' .ag-cover h1').waitFor();await page.evaluate(()=>document.fonts.ready)
 const view=await page.evaluate(()=>{
  const box=s=>document.querySelector(s).getBoundingClientRect(),name=[...document.querySelectorAll('.ag-copy h1 span')].map(n=>n.getBoundingClientRect())
  return {wide:document.documentElement.scrollWidth-innerWidth,cut:name.some(r=>r.left<-2||r.right>innerWidth+14),
   small:[...document.querySelectorAll('.ag-cover :is(button,summary,input),.hl-nav button')].filter(n=>n.getBoundingClientRect().height<44).length,
   facts:document.querySelectorAll('.ag-facts>div').length,social:document.querySelectorAll('.ag-facts .template-social a').length,order:box('.ag-player').top<box('.ag-facts').top}
 })
 assert.ok(view.wide<=1&&!view.cut&&view.small===0&&view.facts===3&&view.social>2&&view.order,where+' '+JSON.stringify(view))
 assert.deepEqual(await page.evaluate(weakText,""),[],where+' text is easy to read')
 assert.deepEqual(await page.evaluate(loudNotTappable),[],where+' keeps the loud colour for what can be tapped')
 if(process.env.QA_SHOTS)await page.screenshot({path:process.env.QA_SHOTS+'/'+id+'-'+width+'.png',fullPage:true})
 if(!isWebkit){
  await page.locator('.ag-play').click();await page.locator('.ag-cover[data-playing]').waitFor()
  await page.waitForFunction(()=>document.querySelector('.ag-cover audio').currentTime>.2)
  await page.locator('#team').scrollIntoViewIfNeeded();await page.locator('.ag-mini').click()
  await page.waitForFunction(()=>document.querySelector('.ag-cover audio').paused)
 }
 const active=page.locator('.hl-clean .is-active')
 assert.equal(await active.locator('button').count(),0,where+' keeps the actions inside the card')
 const first=await active.getAttribute('aria-label')
 await page.locator('.hl-nav button').last().click()
 await page.waitForFunction(label=>document.querySelector('.hl-clean .is-active')?.getAttribute('aria-label')!==label,first)
 await active.focus();await active.press('Enter')
 const dialog=page.locator('.wf-carousel-dialog[open]');await dialog.waitFor()
 await dialog.getByRole('button',{name:'Me gusta',exact:true}).waitFor()
 await dialog.getByRole('button',{name:'Reservar',exact:true}).click()
 const booking=page.locator('.template-booking-modal'),readable=async(root,what)=>assert.deepEqual(await page.evaluate(weakText,root),[],where+' '+what+' is easy to read')
 await booking.waitFor();await readable('.template-booking-modal','booking')
 await booking.locator('.template-choice-grid button').nth(1).click()
 await booking.locator('.wf-month-calendar-heading button').last().click()
 await booking.locator('.wf-month-day.has-availability').first().click()
 await booking.locator('.template-time-grid button').first().click()
 await readable('.template-booking-modal','chosen time')
 await booking.locator('.template-confirm-booking').click();await booking.locator('.template-customer-grid').waitFor()
 await readable('.template-booking-modal','checkout')
 await booking.locator('.template-booking-actions .template-solid').click();await booking.locator('.template-booking-verified').waitFor()
 await readable('.template-booking-modal','payment')
 await booking.locator('.template-modal-close').click();await booking.waitFor({state:'detached'})
 await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}))
 await page.locator('.ag-more').click();await page.locator('.template-catalog-modal').waitFor()
 await readable('.template-catalog-modal','catalog')
 await page.locator('.catalog-close').click();await page.locator('.template-catalog-modal').waitFor({state:'detached'})
 await page.locator('.wf-menu-trigger').click();await page.locator('.wf-public-dropdown').waitFor()
 await readable('.wf-public-dropdown','menu')
 assert.deepEqual(errors,[],where);await close()
}
try{
 const jobs=(process.env.QA_WIDTHS||'320,390,1440').split(',').flatMap(width=>ids.map(id=>[id,Number(width)]))
 await Promise.all(Array.from({length:isWebkit?2:4},async()=>{for(let job;(job=jobs.shift());)await check(...job)}))

 const today=await open(390,'sonido-vivo-artist')
 await today.page.locator('.template-hero h1').waitFor()
 assert.equal(await today.page.locator('.ag,.ag-picker,.hl-clean').count(),0,'the template in use keeps its design')
 await today.page.locator('.template-music').waitFor();await today.close()

 const change=await open(390,'sonido-vivo-artist?muestra=nueva')
 await change.page.locator('.ag-electronica .ag-cover').waitFor()
 await change.page.locator('.ag-picker select').selectOption('rock')
 await change.page.locator('.ag-rock .ag-amp').waitFor()
 assert.ok(change.page.url().endsWith('estilo=rock'));await change.close()

 const still=await open(390,'sonido-vivo-artist?muestra=nueva&estilo=pop',{reducedMotion:'reduce'})
 await still.page.locator('.ag-cd .ag-spin').waitFor()
 assert.equal(await still.page.locator('.ag-cd .ag-spin').evaluate(node=>getComputedStyle(node).animationName),'none');await still.close()
 console.log('Artist page styles smoke passed')
}finally{await browser.close();await server.close()}
