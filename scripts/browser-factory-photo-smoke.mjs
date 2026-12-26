import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {installFactoryFixture} from './qa-factory-conversation.mjs'
import {png} from './fixtures/factory-media.mjs'
const browser=await (process.env.QA_ENGINE==='webkit'?webkit:chromium).launch(
 process.env.QA_CHROME?{executablePath:process.env.QA_CHROME}:{})
try{
 const result=await sharp(Buffer.from([200,0,0,255,0,0,0,0]),{raw:{width:2,height:1,channels:4}}).webp().toBuffer()
 for(const [width,lang] of [[390,'es'],[1440,'en']]){
  const page=await browser.newPage({viewport:{width,height:844},serviceWorkers:'block',reducedMotion:'reduce'})
  page.setDefaultTimeout(12000)
  const calls=[]
  await installFactoryFixture(page,async()=>{
   if(width===390)await page.locator('.factory-photo').waitFor({state:'attached'})
   return {language:lang,reply:'Photo ready',photoSubject:{index:0,subject:'empanadilla'}}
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
  await input.waitFor({state:'visible'})
  await composer.locator('input[type=file]').setInputFiles({name:'food.png',mimeType:'image/png',buffer:png})
  await input.fill('Remove background');await input.press('Enter')
  await page.getByText('Photo ready',{exact:true}).waitFor()
  const panel=page.locator('.factory-photo').first()
  await panel.waitFor()
  if(!await panel.locator('input').isVisible())await panel.locator('summary').click()
  assert.equal(await panel.locator('input').inputValue(),'empanadilla')
  assert.deepEqual(calls,[])
  await panel.getByRole('button',{name:/Quitar fondo|Remove background/}).click()
  await panel.getByRole('button',{name:/Añadir recorte|Add cutout/}).click()
  assert.deepEqual(calls,['POST','POST','GET','DELETE'])
  await page.locator('.factory-attachment').filter({hasText:'food-cutout.webp'}).locator('select').selectOption('hero')
  assert.equal(await page.locator('.factory-attachment').filter({hasText:'food.png'}).count(),1)
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  console.log('OK',width,lang)
  await page.close()
 }
}finally{await browser.close()}
