import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {createStorefrontCouponHandler} from '../netlify/functions/storefront-coupon.mjs'
import {holdCoupon,quoteCoupon,saveCoupon} from '../netlify/lib/coupons.mjs'

// Online store coupons with the real rules and public handler over an in-memory store. Fixtures only; never contacts live endpoints.
const port=Number(process.env.QA_PORT||5256),shots=process.env.QA_SHOTS,now=Date.parse('2026-12-30T18:20:00Z'),origin=`http://127.0.0.1:${port}`
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
function memory() {
 const data=new Map()
 return {async get(key){return structuredClone(data.get(key)?.value??null)},async getWithMetadata(key){const row=data.get(key);return row?{data:structuredClone(row.value),etag:String(row.etag)}:null},
  async setJSON(key,value,{onlyIfMatch,onlyIfNew}={}){const row=data.get(key);if(onlyIfNew&&row||onlyIfMatch&&String(row?.etag)!==onlyIfMatch)return {modified:false};data.set(key,{value:structuredClone(value),etag:(row?.etag||0)+1});return {modified:true}},
  async *list({prefix}){yield {blobs:[...data.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))}}}
}
let browser
try {
 browser=await chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const [width,lang,theme,online] of [[320,'en','light',true],[390,'es','dark',true],[1440,'es','light',true],[390,'es','light',false]]) {
  const es=lang==='es',t=(sp,en)=>es?sp:en,store=memory(),orders=[]
  const site={siteId:'store-coupon',slug:'store-coupon',servicePlan:{billingModel:'complimentary'},business:{name:'Tienda QA',category:'Retail'},design:{templateSlug:'brisa-cocina',primary:'#5a194d',secondary:'#e8aa35'},features:{products:true,cart:true},catalog:[{id:'gel',type:'product',name:'Gel',nameEn:'Gel',nameEs:'Gel',price:12,inventory:10,description:'QA',imageUrl:'/portal-gold-waves.webp'}],employees:[],settings:{locale:lang,timezone:'America/Puerto_Rico'},hours:{},paymentRules:{productPayment:'in_person'}}
  await saveCoupon(store,site,{code:'VERANO10',kind:'percent',value:10,minimumCents:2000,maxUses:1,places:online?['online']:['pos','kiosk']},{create:true,now})
  const handler=createStorefrontCouponHandler({getStore:()=>store,clock:()=>now,getSite:async()=>site})
  const page=await (await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',colorScheme:theme})).newPage(),errors=[];page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(mode=>localStorage.setItem('webfactory-theme-v3-site',mode),theme)
  const dialogs=[];page.on('dialog',dialog=>{dialogs.push(dialog.message());void dialog.accept()})
  await page.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').at(-1);let status=200,json={ok:true}
   if(name==='public-client-site')json={ok:true,site}
   if(name==='storefront-coupon'){const response=await handler(new Request(url,{method:request.method(),headers:{Origin:url.origin},...(request.method()==='POST'?{body:request.postData()}:{})}));status=response.status;json=await response.json()}
   if(name==='create-client-checkout')try {
    const body=request.postDataJSON(),subtotal=body.items.reduce((sum,item)=>sum+item.quantity*1200,0),sale={subtotal,customer:body.customer,transactionId:'txn-'+orders.length,channel:'online',now},quote=await quoteCoupon(store,site,body,sale)
    await holdCoupon(store,site,quote,sale);orders.push(quote?.cents||0);json={ok:true,transactionId:sale.transactionId,status:'confirmed'}
   }catch(error){status=error.status||500;json={ok:false,message:error.message}}
   await route.fulfill({status,json})
  })
  await page.goto(`${origin}/sites/store-coupon`);await page.locator('.template-hero').waitFor()
  const add=async()=>{const shelf=page.locator('.template-catalog-modal');if(!await shelf.isVisible())await page.locator('.template-hero-actions .template-glass').click();await page.locator('.template-catalog-modal .template-catalog-card .template-solid').first().click()}
  const checkout=page.locator('.wf-universal-checkout'),code=checkout.getByLabel(t('¿Tienes un cupón?','Have a coupon?')),apply=checkout.getByRole('button',{name:t('Aplicar','Apply')})
  await add();await checkout.waitFor()
  if(!online){await page.waitForLoadState('networkidle');assert.equal(await code.count(),0,'No coupon field while the store has none online');assert.deepEqual(errors,[]);await page.context().close();console.log('PASS',width,lang,'POS-only coupon stays out of the store');continue}
  await code.fill('NOEXISTE');await apply.click();await checkout.getByRole('alert').filter({hasText:t('No encontramos ese cupón.','We could not find that coupon.')}).waitFor()
  for(const target of [code,apply])assert((await target.boundingBox()).height>=43.9,'Touch targets stay at 44px')
  // Enter applies the code and never sends the order.
  await code.fill('verano 10');await code.press('Enter');await checkout.getByText(t('Añade $8.00 más','Add $8.00 more')).waitFor();assert.equal(orders.length,0)
  await checkout.locator('.template-modal-close,header>button').first().click();await add()
  const coupon=checkout.locator('.wf-store-coupon');await coupon.filter({hasText:'−$2.40'}).filter({hasText:'$21.60'}).waitFor()
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);assert(await checkout.evaluate(element=>element.scrollWidth<=element.clientWidth+1),'The checkout does not overflow')
  const line=await coupon.locator('.wf-store-coupon-applied').boundingBox(),sum=await coupon.locator(':scope>strong').boundingBox(),box=await checkout.locator('.cs-cart-line').first().boundingBox()
  assert(sum.y>=line.y+line.height-1&&Math.abs(line.width-box.width)<2&&Math.abs(sum.width-box.width)<2,'The coupon and its total use full rows, like the cart lines: '+JSON.stringify({line,sum,box}))
  if(shots){await coupon.scrollIntoViewIfNeeded();await page.screenshot({path:`${shots}/tienda-${width}-${theme}.png`})}
  await checkout.locator('input[name=customerName]').fill('Fixture');await checkout.locator('input[name=customerEmail]').fill('fixture@example.invalid')
  // The Owner changes the discount meanwhile: another total is never charged.
  await saveCoupon(store,site,{code:'VERANO10',kind:'percent',value:5,minimumCents:2000,maxUses:1,places:['online']},{create:false,now})
  await checkout.locator('form>button[type=submit]').click();await checkout.locator('.cs-error').waitFor();assert.equal(orders.length,0)
  await coupon.getByRole('button',{name:t('Quitar cupón','Remove coupon')}).click();await code.fill('VERANO10');await apply.click();await coupon.filter({hasText:'−$1.20'}).waitFor()
  await checkout.locator('form>button[type=submit]').click();await checkout.waitFor({state:'detached'});assert.deepEqual(orders,[120]);assert.equal(dialogs.length,1)
  // Its only use is spent, so the next cart no longer offers the field.
  await add();await checkout.waitFor();await code.waitFor({state:'detached'});await page.waitForLoadState('networkidle');assert.equal(await code.count(),0)
  assert.deepEqual(errors,[]);await page.context().close();console.log('PASS',width,lang,theme,'online coupon')
 }
} finally {await browser?.close();await server.close()}
