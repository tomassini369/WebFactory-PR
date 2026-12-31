import {kioskStep} from './qa-workspace-navigation.mjs'
import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {kioskFixture} from './fixtures/kiosk-fixture.mjs'
import {createStorefrontPointsHandler} from '../netlify/functions/storefront-points.mjs'
import {customerPoints,earnPoints,pointsCustomerId,savePointsRules} from '../netlify/lib/points.mjs'
import {assertPointsProof,pointsStep} from '../netlify/lib/points-proof.mjs'
import {quoteSaleDiscount} from '../netlify/lib/sale-discount.mjs'

// Points in the online store and the kiosk with the real rules, handlers and codes over in-memory stores. Emails stay in an array.
const port=Number(process.env.QA_PORT||5260),shots=process.env.QA_SHOTS,origin=`http://127.0.0.1:${port}`,email='fixture@example.invalid'
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
const rules={enabled:true,perDollar:1,rewardPoints:100,rewardCents:500,expiryMonths:0}
async function give(store,site,now) {
 await savePointsRules(store,site,rules,now-1000)
 await earnPoints(site.siteId,{transactionId:'old',subtotal:25000,paidAt:new Date(now).toISOString()},pointsCustomerId({email}),store)
}
let browser
try {
 browser=await chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const [width,lang,theme,member] of [[320,'en','light',false],[390,'es','dark',false],[1440,'es','light',false],[390,'es','light',true]]) {
  const t=(sp,en)=>lang==='es'?sp:en,mail=[],deliver=async message=>{mail.push(message)},code=()=>mail.at(-1).text.match(/\b\d{6}\b/)[0]
  const open=async()=>{const page=await (await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',colorScheme:theme})).newPage(),errors=[];page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>void dialog.accept())
   await page.addInitScript(([value,mode])=>{localStorage.setItem('wf-kiosk-language',value);for(const key of ['site','platform','client','kiosk'])localStorage.setItem('webfactory-theme-v3-'+key,mode)},[lang,theme]);return {page,errors}}
  // Wrong code first, then the right one, then the reward. Returns with the points in use.
  const prove=async(page,panel)=>{
   const input=panel.getByLabel(t('Código','Code')),see=panel.getByRole('button',{name:t('Ver mis puntos','See my points')})
   await panel.getByRole('button',{name:t('Usar mis puntos','Use my points')}).click();await panel.getByRole('status').filter({hasText:t('Si ese email tiene puntos','If that email has points')}).waitFor();assert.equal(mail.at(-1).to,email)
   assert(!(await panel.innerText()).includes('250'),'No balance before the code');assert.equal(await see.isDisabled(),true)
   await input.fill(String((Number(code())+1)%1e6).padStart(6,'0'));await see.click();await panel.getByRole('alert').filter({hasText:t('Ese código no sirve','That code does not work')}).waitFor()
   await input.fill(code());for(const target of [input,see])assert((await target.boundingBox()).height>=43.9,'Touch targets stay at 44px')
   if(shots){await panel.evaluate(element=>element.scrollIntoView({block:'center'}));await page.screenshot({path:`${shots}/codigo-${page.url().includes('/sites/')?'tienda':'kiosco'}-${width}-${theme}.png`})}
   await input.press('Enter')
  }
  const use=async(page,panel,name)=>{
   await panel.getByText(t('Tienes 250 puntos','You have 250 points')).waitFor();await panel.getByRole('button',{name:t('Usar 200 puntos','Use 200 points')}).click();await panel.getByRole('button',{name:t('Quitar puntos (−$10.00)','Remove points (−$10.00)')}).waitFor()
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
   if(shots){await panel.evaluate(element=>element.scrollIntoView({block:'center'}));await page.screenshot({path:`${shots}/${name}-${width}-${theme}.png`})}
  }
  {
   const store=kioskFixture(origin).store,now=Date.now(),orders=[],site={siteId:'store-points',slug:'store-points',servicePlan:{billingModel:'complimentary'},business:{name:'Tienda QA',category:'Retail'},design:{templateSlug:'brisa-cocina',primary:'#5a194d',secondary:'#e8aa35'},features:{products:true,cart:true},catalog:[{id:'gel',type:'product',name:'Gel',nameEn:'Gel',nameEs:'Gel',price:12,inventory:10,description:'QA',imageUrl:'/portal-gold-waves.webp'}],employees:[],settings:{locale:lang,timezone:'America/Puerto_Rico'},hours:{},paymentRules:{productPayment:'in_person'}}
   await give(store,site,now)
   const handler=createStorefrontPointsHandler({getStore:()=>store,getSite:async()=>site,deliver,ready:()=>true,pause:0,account:async()=>member?{email,confirmedAt:'2026-01-01'}:null}),{page,errors}=await open()
   await page.route('**/.netlify/functions/**',async route=>{
    const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').at(-1);let status=200,json={ok:true}
    if(name==='public-client-site')json={ok:true,site}
    if(name==='storefront-points'){const response=await handler(new Request(url,{method:'POST',headers:{Origin:url.origin},body:request.postData()}));status=response.status;json=await response.json()}
    if(name==='create-client-checkout')try{
     const body=request.postDataJSON(),sale={subtotal:body.items.reduce((sum,item)=>sum+item.quantity*1200,0),customer:body.customer,transactionId:'txn-'+orders.length,channel:'online'}
     if(body.points)await assertPointsProof(store,site,body.customer.email,body.pointsToken);const discount=await quoteSaleDiscount(store,site,body,sale);await discount.hold(sale);orders.push(discount.record);json={ok:true,transactionId:sale.transactionId,status:'confirmed'}
    }catch(error){status=error.status||500;json={ok:false,message:error.message}}
    await route.fulfill({status,json})
   })
   await page.goto(`${origin}/sites/store-points`);await page.locator('.template-hero').waitFor()
   const add=async()=>{const shelf=page.locator('.template-catalog-modal');if(!await shelf.isVisible())await page.locator('.template-hero-actions .template-glass').click();await page.locator('.template-catalog-modal .template-catalog-card .template-solid').first().click()}
   const checkout=page.locator('.wf-universal-checkout'),panel=checkout.locator('.wf-store-points'),field=checkout.locator('input[name=customerEmail]')
   await add();await checkout.waitFor();await checkout.locator('.template-modal-close,header>button').first().click();await add();await panel.waitFor()
   if(!member){await panel.getByRole('button',{name:t('Usar mis puntos','Use my points')}).click();await panel.getByRole('alert').filter({hasText:t('Escribe primero tu email','Enter your email first')}).waitFor()}
   await checkout.locator('input[name=customerName]').fill('Fixture');await field.fill(email)
   if(!member)await prove(page,panel);await use(page,panel,'tienda');await checkout.getByText('$14.00').waitFor()
   // Another email never keeps the balance on screen.
   await field.fill('other@example.invalid');assert.equal(await panel.getByText('250').count(),0);await field.fill(email);await panel.getByRole('button',{name:t('Usar 200 puntos','Use 200 points')}).click()
   await checkout.locator('form>button[type=submit]').click();await checkout.waitFor({state:'detached'});assert.equal(orders[0].pointsUsed,200);assert.equal((await customerPoints(store,site,{email})).balance,50);assert.equal(mail.length,member?0:1)
   assert.deepEqual(errors,[]);await page.context().close();console.log('PASS',width,lang,theme,member?'signed-in customer needs no code':'online points')
  }
  if(member)continue
  const f=kioskFixture(origin,{pointsCode:(input,options)=>pointsStep(input,{...options,ready:()=>true,pause:0,deliver})});f.setMode('in_person');await give(f.store,f.site,f.now());await f.admin('configure',{enabled:true})
  const {pairUrl}=await (await f.admin('create',{locationId:'branch'})).json(),{page,errors}=await open();let cookie=''
  await page.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),name=new URL(request.url()).pathname.split('/').at(-1)
   if(name==='client-asset')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><path fill="#89a" d="M0 0h4v3H0z"/></svg>'})
   if(name!=='client-kiosk')return route.fulfill({json:{ok:true}})
   const response=await f.handler(new Request(request.url(),{method:request.method(),headers:{...await request.allHeaders(),origin,cookie},body:request.method()==='POST'?request.postData():undefined}));if(response.headers.get('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0]
   await route.fulfill({status:response.status,json:await response.json()})
  })
  await page.goto(pairUrl);await page.getByRole('button',{name:t('Vincular este kiosco','Pair this kiosk')}).click()
  const product=page.locator('.kiosk-product').first(),cart=page.locator('.kiosk-cart'),panel=cart.locator('.kiosk-points'),totals=cart.locator('dl')
  for(let i=0;i<2;i++)await product.locator('.kiosk-add').click();await kioskStep(page,'pay');await cart.getByLabel(t('Nombre','Name')).fill('Fixture');await cart.getByLabel('Email').fill(email)
  await prove(page,panel);await use(page,panel,'kiosco');await totals.filter({hasText:'−$10.00'}).filter({hasText:'$11.15'}).waitFor()
  await cart.locator('form>button.kiosk-primary').click();await page.locator('.kiosk-result').filter({hasText:'−$10.00'}).filter({hasText:t('Puntos','Points')}).waitFor();assert.equal((await customerPoints(f.store,f.site,{email},f.now())).balance,50)
  // The next customer sees nothing from the last one.
  await page.getByRole('button',{name:t('Nueva orden','New order')}).click();await product.locator('.kiosk-add').click();await kioskStep(page,'pay');await panel.getByRole('button',{name:t('Usar mis puntos','Use my points')}).waitFor();assert.equal(await cart.getByLabel('Email').inputValue(),'');assert.equal(await totals.filter({hasText:'−$'}).count(),0)
  assert.deepEqual(errors,[]);await page.context().close();console.log('PASS',width,lang,theme,'kiosk points')
 }
} finally {await browser?.close();await server.close()}
