import {distritoFadePreview} from './seed-preview-barber.mjs'
import {selectPortalSection,posPart,setPortalLanguage} from './qa-workspace-navigation.mjs'
import {siteRoleCapabilities} from '../netlify/lib/client-auth.mjs'
import {readFile} from 'node:fs/promises'
import {createDashboardAppearanceHandler} from '../netlify/functions/dashboard-appearance.mjs'
import assert from 'node:assert/strict'

// Only exercise local builds. No provider requests or deploy sessions.
export async function distritoScreens(browser,origin,shots){
 const {site}=await distritoFadePreview('qa@example.test','acct_fixture')
 const user={id:'distrito-qa',email:'qa@example.test',userMetadata:{full_name:'Alex Rivera'},user_metadata:{full_name:'Alex Rivera'},app_metadata:{},mfa:{required:false}}
 const role='owner'
 const records=new Map(),versions=new Map();const storage={get:async k=>structuredClone(records.get(k)||null),getWithMetadata:async k=>records.has(k)?{data:structuredClone(records.get(k)),etag:String(versions.get(k))}:null,getMetadata:async k=>records.has(k)?{etag:String(versions.get(k))}:null,setJSON:async(k,v,o)=>{if(o.onlyIfNew&&records.has(k)||o.onlyIfMatch&&o.onlyIfMatch!==String(versions.get(k)))return {modified:false};records.set(k,structuredClone(v));versions.set(k,(versions.get(k)||0)+1);return {modified:true}}}
const appearance=createDashboardAppearanceHandler({store:()=>storage,siteAccess:async()=>({user}),platformAccess:async()=>user})
 const checkoutUrl=origin+'/pay/distrito-fade/qa-only'
 const customer={name:'Cliente Demo',email:'demo@example.invalid',phone:''}
 const totals={items:[{id:'fade',nameEs:'Corte regular / Fade',nameEn:'Haircut / Fade',quantity:1,unitAmount:2500}],subtotal:2500,discount:0,tax:288,tip:0,total:2788,taxIncluded:false}
 const ctx=await browser.newContext({viewport:{width:1440,height:1050},locale:'es-PR',serviceWorkers:'block',reducedMotion:'reduce'})
 await ctx.addInitScript(()=>{localStorage.setItem('webfactory-theme-v2','dark');localStorage.setItem('wf-customer-display-language','es')})
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),name=url.pathname.split('/').at(-1)
  if(url.origin!==origin)return route.abort()
  if(!url.pathname.startsWith('/.netlify/functions/'))return route.continue()
  if(name==='public-payment-link'&&req.method()==='GET')return route.fulfill({json:{ok:true,locale:'es',business:{name:site.business.name,logo:''},paymentMethods:{stripe:true,ath_movil:true},link:{title:'Corte regular / Fade',description:'Prueba de pago · Incluye $2.88 de IVU',amount:totals.total,currency:'usd',allowQuantity:false}}})
  if(name==='client-pos-checkout')return route.fulfill({json:{ok:true,transactionId:'qa-fade',checkoutUrl}})
  if(name==='client-pos-status')return route.fulfill({json:{ok:true,transaction:{transactionId:'qa-fade',status:'pending',paymentStatus:'pending',amountTotal:totals.total}}})
  if(name==='marketplace-audience'){
   const since=Date.now()-6*86400000
   const days=Array.from({length:7},(_,i)=>new Date(since+i*86400000).toISOString().slice(0,10))
   return route.fulfill({json:{ok:true,days,since,prior:{gained:0,lost:0},totals:{starts:62,visits:48,chats:9,calls:3,directions:1,whatsapp:0,bookings:0,orders:1,gained:4,lost:0,likes:12,saved:7},followers:24,favorites:7,sources:{},locations:[],promotions:[],daily:{}}})
  }
  if(name==='client-customer-display')return route.fulfill({json:{ok:true,paired:true,sequence:1,payment:'pending',business:{siteId:site.siteId,nameEs:site.business.name,nameEn:site.business.name,accent:'#25272d'},totals,checkout:{url:checkoutUrl}}})
  if(name==='client-stripe-status')return route.fulfill({json:{ok:true,configured:true,webhookConfigured:true,connected:true,capabilityStatus:'active'}})
  if(name==='client-asset'){
   const image=site.catalog.find(item=>item.imageAssetKey===url.searchParams.get('key'))?.imageAssetKey
   if(!image)return route.fulfill({status:404,body:''})
   return route.fulfill({contentType:'image/webp',body:await readFile(new URL('../preview/fixtures/faro-norte/images/'+image.split('/').pop(),import.meta.url))})
  }
  if(name==='dashboard-appearance'){
  const response=await appearance(new Request(req.url(),{method:req.method(),headers:await req.allHeaders(),...(!['GET','HEAD'].includes(req.method())?{body:req.postDataBuffer()}: {})}));return route.fulfill({status:response.status,headers:{...Object.fromEntries(response.headers),etag:'W/"cdn-rewritten-validator"'},body:Buffer.from(await response.arrayBuffer())})
 }

  if(req.method()!=='GET'&&name!=='portal-session')return route.fulfill({status:403,body:'{}'})
 let data={ok:true,records:[],customers:[],receipts:[],movements:[],adjustments:[],analytics:{},offers:[],campaigns:[],claims:[],cases:[],reviews:[]}
 if(name==='portal-session')data={ok:true,user}
 if(name==='client-admin')data=url.searchParams.has('siteId')?{ok:true,site,membership:{role,capabilities:siteRoleCapabilities(role)},posOperations:{cashierEnabled:true,displayEnabled:true,profile:'auto',revision:0}}:{ok:true,sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name,status:'published'}]}
 if(name==='client-v3-admin'&&url.searchParams.get('collection')==='customers')data={ok:true,records:[{customerId:'qa-customer',name:'Cliente Demo',email:'fixture@example.invalid',totalSpent:5500,orderCount:1,bookingCount:0}]};
 if(name==='client-commerce-admin')data={ok:true,orders:[{transactionId:'qa-paid',kind:'order',amountTotal:2788,paymentStatus:'paid',status:'confirmed',createdAt:new Date().toISOString(),customer:{name:'Cliente Demo'}}],bookings:[]}

  return route.fulfill({json:data})
 })
 const capture=async(page,key)=>{
  await page.evaluate(()=>document.fonts.ready)
  await page.screenshot({path:shots+'/distrito-'+key+'.png',animations:'disabled',fullPage:true})
 }
 const page=await ctx.newPage()
 page.setDefaultTimeout(12000)
 try {
  await page.goto(origin+'/pay/distrito-fade/qa-only')
  await page.getByLabel('Nombre',{exact:true}).fill(customer.name)
  await page.getByLabel('Correo electrónico',{exact:true}).fill(customer.email)
  await page.setViewportSize({width:390,height:844})
  assert.equal(await page.locator('.link-methods input').count(),2)
  await page.getByLabel('Correo electrónico',{exact:true}).blur()
  await capture(page,'movil')
  await page.setViewportSize({width:1280,height:940})
  await page.goto(origin+'/customer-display')
  await page.locator('.kiosk-checkout-qr img').waitFor()
  await capture(page,'cliente')
  await page.setViewportSize({width:1440,height:1050})
  await page.goto(origin+'/client-admin')
  await page.locator('.wf-original-workspace .g-stage').waitFor()
  await setPortalLanguage(page,'es')
  await selectPortalSection(page,'Resumen')
  await page.locator('.wf-original-workspace .g-stage').waitFor()
  await page.getByText('Visitas al negocio',{exact:true}).first().waitFor()
  await capture(page,'panel')
  await selectPortalSection(page,'POS')
  const pos=page.locator('.pos-workspace')
  await pos.locator('.pos-product').filter({hasText:'Corte regular / Fade'}).click()
  await posPart(page,'details')
  await pos.getByLabel('Nombre',{exact:true}).fill(customer.name)
  await pos.getByLabel('Email',{exact:true}).fill(customer.email)
  await posPart(page,'sale')
  await pos.locator('select').filter({has:page.locator('option[value=stripe_qr]')}).selectOption('stripe_qr')
  await pos.locator('[data-training=pos-pay]').click()
  await pos.locator('.kiosk-checkout-qr img').waitFor()
  await pos.locator('.kiosk-checkout-qr img').scrollIntoViewIfNeeded()
  await pos.getByText(/Pendiente de verificación.*27[.,]88/).waitFor()
  await capture(page,'pos')
  await pos.locator('.kiosk-checkout-qr img').scrollIntoViewIfNeeded()
  await page.screenshot({path:shots+'/distrito-cajero.png',animations:'disabled'})
 }catch(error){
  await capture(page,'diagnostico')
  throw error
 }finally{await ctx.close()}
}
