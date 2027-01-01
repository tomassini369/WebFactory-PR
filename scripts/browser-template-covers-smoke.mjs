import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {preview} from 'vite'
import {chromium,webkit} from 'playwright'
import {setTemplateLanguage} from './qa-template-header.mjs'

// The three cover samples open only with ?muestra=nueva; the templates in use stay as they are.
const port=Number(process.env.QA_PORT||7013),base='http://127.0.0.1:'+port+'/templates/'
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const engine=process.env.QA_ENGINE==='webkit'?webkit:chromium
const browser=await engine.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
const travel=page=>page.locator('.wfc').evaluate(node=>Number(node.style.getPropertyValue('--p')||0))
const toEnd=page=>page.evaluate(()=>{const n=document.querySelector('.wfc');scrollTo({top:n.getBoundingClientRect().top+scrollY+n.offsetHeight-(n.dataset.pinned?innerHeight:0),behavior:'instant'})})
const shot=(page,name)=>process.env.QA_SHOTS&&page.screenshot({path:process.env.QA_SHOTS+'/'+name+'.png'})
try{
 for(const slug of ['northline-barber','mesa-viva','agua-clara-plumbing'])for(const width of (process.env.QA_WIDTHS||'320,390,1440').split(',').map(Number)){
  const page=await browser.newPage({viewport:{width,height:width<600?844:900}}),errors=[],where=slug+' '+width
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(base+slug);await page.locator('.template-hero h1').waitFor()
  assert.equal(await page.locator('.wfc').count(),0,where+' keeps the current cover without the sample address')
  await page.goto(base+slug+'?muestra=nueva');await page.locator('.wfc h1').waitFor()
  for(const lang of ['en','es']){
   await setTemplateLanguage(page,lang);await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}))
   await page.waitForFunction(()=>Number(document.querySelector('.wfc').style.getPropertyValue('--p'))<.02)
   const view=await page.evaluate(()=>{
    const main=document.querySelector('.wfc-main').getBoundingClientRect()
    return {wide:document.documentElement.scrollWidth-innerWidth,bottom:innerHeight-main.bottom,mains:document.querySelectorAll('.wfc-main').length,
     small:[...document.querySelectorAll('.wfc button')].filter(b=>b.getBoundingClientRect().height<44).length,
     text:Math.min(...[...document.querySelectorAll('.wfc :is(p,button,.wfc-tag)')].map(n=>parseFloat(getComputedStyle(n).fontSize)))}
   })
   assert.ok(view.wide<=1&&view.bottom>=0&&view.mains===1&&view.small===0&&view.text>=16,where+' '+lang+' '+JSON.stringify(view))
  }
  await shot(page,slug+'-'+width+'-inicio')
  await toEnd(page);await page.waitForFunction(()=>Number(document.querySelector('.wfc').style.getPropertyValue('--p'))>.97)
  await shot(page,slug+'-'+width+'-final')
  await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await page.waitForFunction(()=>Number(document.querySelector('.wfc').style.getPropertyValue('--p'))<.02)
  if(slug==='agua-clara-plumbing'){
   const split=page.locator('.wfc-split');await split.scrollIntoViewIfNeeded()
   const slider=split.getByRole('slider');await slider.focus();await slider.press('Home')
   assert.equal(await split.evaluate(n=>getComputedStyle(n).getPropertyValue('--cut').trim()),'0%')
   const box=await split.boundingBox();await page.mouse.click(box.x+box.width*.8,box.y+Math.min(box.height/2,120))
   assert.ok(Math.abs(Number(await slider.inputValue())-80)<6,where+' follows the finger')
  }
  await page.locator('.wfc-main').click();await page.locator('.template-booking-modal').waitFor()
  assert.deepEqual(errors,[],where);await page.close()
 }
 const still=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
 for(const slug of ['northline-barber','mesa-viva','agua-clara-plumbing']){
  await still.goto(base+slug+'?muestra=nueva');await still.locator('.wfc h1').waitFor()
  await toEnd(still);await still.waitForTimeout(150)
  assert.equal(await travel(still),0,slug+' does not follow the scroll with reduced motion')
  assert.ok(await still.locator('.wfc').evaluate(n=>n.offsetHeight<innerHeight*1.6))
  await still.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await shot(still,slug+'-quieto')
 }
 console.log('Template cover samples smoke passed')
}finally{await browser.close();await server.close()}
