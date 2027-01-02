import {kioskStep} from './qa-workspace-navigation.mjs'
import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {kioskFixture} from './fixtures/kiosk-fixture.mjs'
import {listCoupons,saveCoupon} from '../netlify/lib/coupons.mjs'

// Kiosk coupons with the real handler and rules over the isolated kiosk fixture. Never contacts live endpoints.
const port=Number(process.env.QA_PORT||5257),shots=process.env.QA_SHOTS,origin=`http://127.0.0.1:${port}`
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
let browser
try {
 browser=await chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const [width,lang,theme,enabled] of [[320,'en','light',true],[390,'es','dark',true],[1440,'es','light',true],[390,'es','light',false]]) {
  const t=(sp,en)=>lang==='es'?sp:en,f=kioskFixture(origin),coupon=(terms={})=>({code:'KIOSCO50',kind:'percent',value:50,minimumCents:2000,maxUses:1,places:enabled?['kiosk']:['pos','online'],...terms})
  f.setMode('in_person');await saveCoupon(f.store,f.site,coupon(),{create:true,now:f.now()});await f.admin('configure',{enabled:true})
  const {pairUrl}=await (await f.admin('create',{locationId:'branch'})).json()
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'}),page=await context.newPage(),errors=[],asked=[];let cookie=''
  page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(([value,mode])=>{localStorage.setItem('wf-kiosk-language',value);for(const key of ['site','platform','client','kiosk'])localStorage.setItem('webfactory-theme-v3-'+key,mode)},[lang,theme])
  await page.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),name=new URL(request.url()).pathname.split('/').at(-1)
   if(name==='client-asset')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><path fill="#89a" d="M0 0h4v3H0z"/></svg>'})
   if(name!=='client-kiosk')return route.fulfill({json:{ok:true}})
   const body=request.method()==='POST'?request.postData():undefined;if(body)asked.push(JSON.parse(body).action)
   const response=await f.handler(new Request(request.url(),{method:request.method(),headers:{...await request.allHeaders(),origin,cookie},body}));if(response.headers.get('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0]
   await route.fulfill({status:response.status,json:await response.json()})
  })
  await page.goto(pairUrl);await page.getByRole('button',{name:t('Vincular este kiosco','Pair this kiosk')}).click()
  const product=page.locator('.kiosk-product').first(),cart=page.locator('.kiosk-cart'),field=cart.locator('.kiosk-coupon'),code=field.getByLabel(t('¿Tienes un cupón?','Have a coupon?')),apply=field.getByRole('button',{name:t('Aplicar','Apply')})
  await product.locator('.kiosk-add').click();await kioskStep(page,'order');await cart.locator('li').waitFor()
  if(!enabled){while(!asked.includes('coupons'))await page.waitForTimeout(50);await page.waitForLoadState('networkidle');assert.equal(await field.count(),0,'No field without a kiosk coupon');assert.deepEqual(errors,[]);await context.close();console.log('PASS',width,lang,'no kiosk coupon');continue}
  await code.fill('NOPE');await apply.click();await field.getByRole('alert').filter({hasText:t('No encontramos ese cupón.','We could not find that coupon.')}).waitFor()
  for(const target of [code,apply])assert((await target.boundingBox()).height>=43.9,'Touch targets stay at 44px')
  await code.fill('kiosco 50');await code.press('Enter');await field.getByText(t('Añade $10.00 más','Add $10.00 more')).waitFor()
  await kioskStep(page,'catalog');await product.locator('.kiosk-add').click();await kioskStep(page,'order');const totals=cart.locator('dl');await totals.filter({hasText:'−$10.00'}).filter({hasText:'$11.15'}).waitFor()
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
  if(shots){await field.evaluate(element=>element.scrollIntoView({block:'center'}));await page.screenshot({path:`${shots}/kiosco-${width}-${theme}.png`})}
  const fill=async()=>{await kioskStep(page,'pay');await cart.getByLabel(t('Nombre','Name')).fill('Fixture');await cart.getByLabel('Email').fill('fixture@example.invalid')},send=cart.locator('form>button.kiosk-primary')
  // The Owner changes the discount meanwhile: nothing is charged and the screen stays free.
  await saveCoupon(f.store,f.site,coupon({value:25}),{create:false,now:f.now()});await fill();await send.click();await page.locator('.kiosk-error').waitFor();assert.equal(f.calls(),0)
  const remove=field.getByRole('button',{name:t('Quitar cupón','Remove coupon')});await page.waitForFunction(()=>!document.querySelector('.kiosk-coupon button')?.disabled,null,{timeout:12000});await kioskStep(page,'order');await remove.click();await code.fill('KIOSCO50');await apply.click();await totals.filter({hasText:'−$5.00'}).waitFor()
  await fill();await send.click();await page.locator('.kiosk-result').filter({hasText:'−$5.00'}).filter({hasText:'KIOSCO50'}).waitFor();assert.equal(f.calls(),1)
  assert.equal((await listCoupons(f.store,f.site,f.now()))[0].pending,1)
  // The next customer starts clean, and the spent coupon hides the field.
  const before=asked.filter(action=>action==='coupons').length;await page.getByRole('button',{name:t('Nueva orden','New order')}).click();await product.locator('.kiosk-add').click();while(asked.filter(action=>action==='coupons').length===before)await page.waitForTimeout(50)
  await field.waitFor({state:'detached'});assert.equal(await totals.filter({hasText:'−$'}).count(),0)
  assert.deepEqual(errors,[]);await context.close();console.log('PASS',width,lang,theme,'kiosk coupon')
 }
} finally {await browser?.close();await server.close()}
