import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {toDataURL} from 'qrcode'
import {preview} from 'vite'
import {chromium,webkit} from 'playwright'
const port=Number(process.env.QA_PORT||5231),server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}}),root=`http://127.0.0.1:${port}`,safari=process.env.QA_ENGINE==='webkit'
const browser=await(safari?webkit.launch():chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined))
const output='/tmp/webfactory-pay-page';await mkdir(output,{recursive:true})
const token='abcdefghijklmnopqrstuvwxyz123456',ana={name:'Ana Rivera',email:'ana@example.invalid',phone:true}
const base={status:'open',mine:false,business:{name:'Tienda de prueba',nameEs:'Tienda de prueba',nameEn:'Test shop',slug:'qa-shop',logoUrl:''},items:[{name:'Camisa',quantity:1,unitAmount:2500},{name:'Gorra con un nombre bastante largo para una sola línea',quantity:2,unitAmount:500}],subtotal:3500,discount:0,tax:403,taxIncluded:false,tip:0,total:3903,charge:3903,rest:null,points:35,expiresAt:'',account:null}
const receipt={receiptId:'qa-receipt',transactionId:'qa-order',createdAt:new Date().toISOString(),total:3903,subtotal:3500,tax:403,discounts:0,tip:0,paymentStatus:'paid',paymentMethod:'card',customer:{name:'',email:''},businessName:'Tienda de prueba',items:[{name:'Camisa',quantity:1,unitAmount:2500,amount:2500}]}
const phoneWidths=(process.env.QA_WIDTHS||'320,390,1440').split(',').map(Number)
try{
 for(const width of phoneWidths)for(const [theme,lang] of [['light','es'],['dark','en']]){
  const es=lang==='es',t=(a,b)=>es?a:b,context=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce',serviceWorkers:'block'}),page=await context.newPage(),errors=[],asked=[]
  page.setDefaultTimeout(12000);page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(({theme,lang})=>{try{const now=new Date(),hour=now.getHours(),edge=new Date(now);if(hour>=19)edge.setDate(edge.getDate()+1);edge.setHours(hour>=6&&hour<19?19:6,0,0,0);localStorage.setItem('webfactory-theme-v3-market',theme+':'+edge.getTime());localStorage.setItem('webfactory-language',lang)}catch{/* The blank page between visits has no storage. */}},{theme,lang})
  let sale={...base},refuse=''
  await page.route('**/.netlify/functions/**',route=>{
   const url=new URL(route.request().url())
   if(!url.pathname.endsWith('/pay-link'))return route.fulfill({status:401,json:{ok:false,message:'No session'}})
   const body=route.request().postDataJSON();asked.push(body);assert.equal(body.token,token);assert(!url.search,'The code never travels in the address')
   if(body.action==='pay')return refuse?route.fulfill({status:409,json:{ok:false,message:refuse}}):route.fulfill({json:{ok:true,url:'https://checkout.stripe.com/c/pay/qa'}})
   return sale?route.fulfill({json:{ok:true,sale}}):route.fulfill({status:404,json:{ok:false,message:'This payment code is no longer available. / Este código de pago ya no está disponible.'}})
  })
  await page.route('https://checkout.stripe.com/**',route=>route.fulfill({contentType:'text/html',body:'<h1>Card page</h1>'}))
  const open=async(next,search='')=>{sale=next;await page.goto('about:blank');await page.goto(`${root}/pagar${search}#${token}`);await page.locator('.pay-page .mac-card').first().waitFor();assert.equal(await page.locator('html').getAttribute('data-wf-theme'),theme)
   if(await page.locator('html').getAttribute('lang')!==lang){await page.locator('.pay-header button').click();await page.locator(`html[lang=${lang}]`).waitFor()}}
  const sound=async name=>{
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,name+' has sideways scroll')
   const small=await page.locator('.pay-page :is(a,button,input):visible').evaluateAll(nodes=>nodes.filter(node=>node.getBoundingClientRect().height<43.5).map(node=>node.outerHTML.slice(0,90)));assert.deepEqual(small,[],name)
   await page.screenshot({path:`${output}/${name}-${width}-${theme}.png`,fullPage:true})
  }
  const primary=page.locator('.pay-page .mac-orange'),paid=()=>asked.filter(body=>body.action==='pay')
  // A guest
  await open({...base});assert.equal(await page.locator('.pay-total dd').innerText(),'$39.03');await sound('guest')
  await primary.click();assert.equal(paid().length,0,'An empty form is never sent')
  await page.locator('input[name=name]').fill('Luis Prueba');await page.locator('input[name=email]').fill('luis@example.invalid');await primary.click();await page.waitForURL('https://checkout.stripe.com/**')
  assert.deepEqual(paid().at(-1),{action:'pay',token,useAccount:false,customer:{name:'Luis Prueba',email:'luis@example.invalid',phone:''}})
  // The same guest comes back without paying
  await open({...base,status:'paying'});assert.equal(await page.locator('input[name=email]').inputValue(),'luis@example.invalid')
  // Signed in
  await open({...base,account:ana});await page.getByText(t('Pagas como','Paying as')).waitFor();await page.getByText(ana.email,{exact:true}).waitFor();await page.getByText(t('Ganarás 35 puntos','You will earn 35 points')).waitFor();await sound('account')
  refuse='Someone is already paying this sale. / Alguien ya está pagando esta venta.';await primary.click();assert.equal(await page.locator('.pay-error').innerText(),t('Alguien ya está pagando esta venta.','Someone is already paying this sale.'));refuse=''
  await page.locator('.pay-other').click();await page.locator('.pay-form').waitFor();await page.locator('.pay-other').click()
  await primary.click();await page.waitForURL('https://checkout.stripe.com/**');assert.deepEqual(paid().at(-1),{action:'pay',token,useAccount:true})
  // Someone else has it
  await open({...base,account:ana,status:'paying'});await page.evaluate(()=>sessionStorage.clear());await open({...base,account:ana,status:'paying'});await page.getByText(t('Alguien ya está pagando esta venta','Someone is already paying this sale')).waitFor();assert.equal(await primary.count(),0)
  // Back from the card page: it waits for the server and never claims the payment by itself
  await open({...base,account:ana,mine:true,status:'paying'},'?listo=1');await page.getByText(t('Confirmando tu pago…','Confirming your payment…')).waitFor();assert.equal(await primary.count(),0);await sound('waiting')
  sale={...sale,status:'paid',receipt,timeZone:'America/Puerto_Rico'};await page.locator('.pay-done').waitFor();assert.equal(await page.locator('.pay-done strong').innerText(),'$39.03');await page.getByText(t('+35 puntos','+35 points')).waitFor();await sound('paid')
  await page.locator('.pay-rows button').click();await page.locator('.wf-buyer-receipt[open]').waitFor();assert.equal(await primary.getAttribute('href'),'/cuenta#pedidos')
  // A split sale, an expired code and an unknown one
  await open({...base,account:ana,charge:3000,rest:{method:'cash',cents:903}});assert.equal(await page.locator('.pay-now dd').innerText(),'$30.00')
  await open({...base,status:'closed'});await page.getByText(t('Este código venció o fue cancelado','This code expired or was cancelled')).waitFor();assert.equal(await primary.count(),0);await sound('closed')
  await open(null);await page.getByText(t('Este código de pago ya no está disponible.','This payment code is no longer available.')).waitFor()
  assert.deepEqual(errors,[]);await context.close()
 }
 // The scanner reads a real QR from a simulated camera and opens only sales of this platform.
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(15000)
 const code=text=>toDataURL(text,{width:420,margin:4})
 await page.addInitScript(()=>{delete window.BarcodeDetector
  const media=navigator.mediaDevices||{};if(!navigator.mediaDevices)Object.defineProperty(navigator,'mediaDevices',{value:media})
  media.getUserMedia=async()=>{if(window.qaBlocked)throw new DOMException('denied','NotAllowedError');const canvas=document.createElement('canvas');canvas.width=640;canvas.height=640;const ink=canvas.getContext('2d');const draw=()=>{ink.fillStyle='#fff';ink.fillRect(0,0,640,640);if(window.qaCode)ink.drawImage(window.qaCode,110,110);requestAnimationFrame(draw)};draw();const stream=canvas.captureStream(15);window.qaStream=stream;return stream}
 })
 const user={id:'qa-consumer',email:ana.email,name:'Ana Rivera',confirmedAt:'2026-10-23',roles:[],mfa:{required:false,verified:false}}
 await page.route('**/.netlify/functions/**',route=>{
  const name=new URL(route.request().url()).pathname.split('/').at(-1)
  return route.fulfill({json:name==='portal-session'?{ok:true,user}:name==='marketplace-profile'?{ok:true,profile:{name:'Ana Rivera',municipality:'Ponce',favorites:[],following:[],revision:1,needsAcceptance:false,restricted:false}}:name==='marketplace-directory'?{ok:true,entries:[],truncated:false}:name==='marketplace-activity'?{ok:true,upcoming:[],past:[],more:false,points:[]}:name==='pay-link'?{ok:true,sale:{...base,account:ana}}:{ok:true,conversations:[],experiences:[],reviews:[],posts:[]}})
 })
 const show=url=>page.evaluate(async src=>{const image=new Image();image.src=src;await image.decode();window.qaCode=image},url)
 await page.goto(root+'/cuenta#mi-perfil');await page.locator('.scan-open').click();await page.locator('.scan-dialog video').waitFor()
 await show(await code('https://example.invalid/pagar#'+token));await page.getByText('Ese código no es de una venta de WebFactory',{exact:false}).or(page.getByText('That code is not a WebFactory sale',{exact:false})).waitFor();assert.equal(new URL(page.url()).pathname,'/cuenta')
 await page.screenshot({path:output+'/scanner.png'})
 await page.locator('.scan-dialog button').click();await page.locator('.scan-dialog').waitFor({state:'detached'});assert.equal(await page.evaluate(()=>window.qaStream.getTracks().every(track=>track.readyState==='ended')),true,'Closing turns the camera off')
 await page.evaluate(()=>{window.qaBlocked=true});await page.locator('.scan-open').click();await page.locator('.scan-dialog [role=alert]').waitFor();await page.locator('.scan-dialog button').click()
 await page.evaluate(()=>{window.qaBlocked=false});await page.locator('.scan-open').click();await show(await code(`${root}/pagar#${token}`))
 await page.waitForURL(`${root}/pagar#${token}`);await page.locator('.pay-who').waitFor();await context.close()
 console.log('PASS pay page and scanner',phoneWidths.join(','))
}finally{await browser.close();await new Promise(done=>server.httpServer.close(done))}
