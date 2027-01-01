import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {factoryView,installFactoryFixture} from './qa-factory-conversation.mjs'
import {png} from './fixtures/factory-media.mjs'
const browser=await (process.env.QA_ENGINE==='webkit'?webkit:chromium).launch(
 process.env.QA_CHROME?{executablePath:process.env.QA_CHROME}:{})
try{
 const result=await sharp(Buffer.from([200,0,0,255,0,0,0,0]),{raw:{width:2,height:1,channels:4}}).webp().toBuffer()
 for(const [width,lang] of [[390,'es'],[1440,'en']]){
  const page=await browser.newPage({viewport:{width,height:844},serviceWorkers:'block',reducedMotion:width===390?'reduce':'no-preference'})
  page.setDefaultTimeout(12000)
  const calls=[]
  await installFactoryFixture(page,async()=>{
   if(width===390)await page.locator('.factory-photo').waitFor({state:'attached'})
   return {language:lang,reply:'Photo ready',business:{nameEn:'Table',category:'Restaurant'},design:{templateSlug:'brisa-cocina'},photoSubject:{index:0,subject:'empanadilla',outline:[[0,0],[1000,0],[500,1000]]}}
  })
  await page.route('**/.netlify/functions/factory-photo*',async route=>{
   const req=route.request(),method=req.method()
   if(!req.headers()['x-photo-key'])return route.fulfill({json:{code:'capability'}})
   assert.match(req.headers()['x-photo-key'],/^[0-9a-f]{64}$/)
   calls.push(method)
   if(method==='GET')return route.fulfill({contentType:'image/webp',body:result})
   if(req.url().endsWith('background'))return route.fulfill({status:202,body:''})
   if(method==='POST')assert.ok(req.postDataBuffer().includes('empanadilla'))
   return route.fulfill({json:{ok:true}})
  })
  await page.goto((process.env.QA_BASE||'http://127.0.0.1:5444')+'/builder')
  const composer=page.locator('vs-prompt'),input=composer.locator('textarea')
  await composer.locator('textarea:enabled').waitFor({state:'visible'})
  await composer.locator('input[type=file]').setInputFiles({name:'food.png',mimeType:'image/png',buffer:png})
  await input.fill('Remove background');await input.press('Enter')
  await page.getByText('Photo ready',{exact:true}).waitFor()
  const panel=page.locator('.factory-photo').first()
  await panel.waitFor()
  if(!await panel.evaluate(el=>el.open))await panel.locator('summary').first().click()
  assert.equal(await panel.locator('input').inputValue(),'empanadilla')
  assert.deepEqual(calls,[])
  await panel.getByRole('button',{name:/Quitar fondo|Remove background/}).click()
  await panel.getByRole('button',{name:/Añadir recorte|Add cutout/}).click()
  assert.deepEqual(calls,['POST','POST','GET','DELETE'])
  await page.locator('.factory-attachment').filter({hasText:'food-cutout.webp'}).locator('select').selectOption('hero')
  assert.equal(await page.locator('.factory-attachment').filter({hasText:'food.png'}).count(),1)
  const original=page.locator('.factory-photo').filter({hasText:'food.png'}).first()
  await original.locator('.wf-outline summary').click()
  await original.getByRole('button',{name:/Recortar original|Crop original/}).click()
  await original.locator('.factory-photo-pair img').nth(1).waitFor()
  const check=await original.locator('.factory-photo-pair img').last().evaluate(async img=>{
   await img.decode()
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
   ctx.drawImage(img,0,0)
   const sample=Array.from(ctx.getImageData(3,2,1,1).data)
   const corner=ctx.getImageData(0,7,1,1).data[3]
   ctx.drawImage(img.parentElement.firstElementChild,0,0)
   return {same:sample.toString()===Array.from(ctx.getImageData(3,2,1,1).data).toString(),corner}
  })
  assert.deepEqual(check,{same:true,corner:0})
  await original.getByRole('button',{name:/Añadir recorte|Add cutout/}).click()
  assert.equal(calls.length,4)
  const controls=page.locator('.wf-motion-controls')
  // The page opens with a modern cover; asking for the animated one shows it.
  await controls.locator('button').click()
  await controls.locator('select').last().selectOption({index:3})
  if(width<768)await factoryView(page,'preview')
  const scene=page.frameLocator('.wf-template-preview-frame').locator('.wf-food-scene')
  await scene.waitFor({state:'attached'})
  assert.equal(await scene.locator('img').count(),5)
  assert.match(await scene.locator('.wf-food-burger').getAttribute('src'),/^blob:/)
  assert.equal(await scene.locator('.wf-food-burger').evaluate(el=>getComputedStyle(el).animationName),width===390?'none':'wf-foodSmoothDrop')
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.locator('.factory-composer small[role=status]').filter({hasText:/Guardado|Saved/}).waitFor({state:'attached'})
  const oldSrc=await scene.locator('.wf-food-burger').getAttribute('src')
  await page.reload()
  await controls.locator('select').last().waitFor({state:'attached'})
  await scene.locator('.wf-food-burger').evaluate(img=>img.decode())
  const newSrc=await scene.locator('.wf-food-burger').getAttribute('src')
  assert.match(newSrc,/^blob:/);assert.notEqual(oldSrc,newSrc)
  assert.equal(calls.length,4)
  console.log('OK',width,lang)
  await page.close()
 }
}finally{await browser.close()}
