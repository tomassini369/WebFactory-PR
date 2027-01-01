import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {preview} from 'vite'

// The pages a customer opens from a link: paying, following an order and a page that is gone. Everything is synthetic.
const engine=process.env.QA_ENGINE||'chromium',port=Number(process.env.QA_PORT||5496),root=`http://127.0.0.1:${port}`,output=process.env.QA_OUTPUT||'/tmp/webfactory-client-links'
const widths=(process.env.QA_WIDTHS||'320,390,1440').split(',').map(Number)
await mkdir(output,{recursive:true})
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const browser=await(engine==='webkit'?webkit.launch():chromium.launch({...(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH}:{}),args:['--no-sandbox']}))
const token='a'.repeat(32),design={templateSlug:'verde-vivo-landscaping',primary:'',secondary:'',templateOverrides:[]},business={name:'Café Demo',logo:'',design}
const link={ok:true,paymentMethods:{stripe:true,ath_movil:true},locale:'es',business,link:{title:'Bandeja para actividad',description:'Depósito del 50%',amount:7500,currency:'USD',allowQuantity:true,tax:{rate:11.5,included:false}}}
const receipt={receiptId:'r-1',transactionId:'t-1',total:7500,paymentStatus:'paid',createdAt:'2026-12-30T15:00:00Z',customer:{name:'Ana Prueba',email:'ana@example.invalid'},businessName:'Café Demo',items:[{name:'Bandeja',quantity:1,unitAmount:7500,amount:7500}]}
const order=(method,status,extra={})=>({kind:'order',items:[{name:'Café colao',quantity:2},{name:'Quesito',quantity:1}],status:'confirmed',paymentStatus:'paid',kitchenStatus:'',queueNumber:'',turnNumber:method==='pickup'?14:0,locationName:'Local principal',updatedAt:'2026-12-30T15:00:00Z',paidAt:'2026-12-30T15:00:00Z',fulfillment:{method,status,...(method==='pickup'?{locationName:'Local principal',address:'Calle Demo 1, Ponce'}:{}),...(status==='shipped'?{trackingUrl:'https://tools.usps.com/go/demo'}:{})},...extra})
try{
 await Promise.all(widths.map(async width=>{for(const theme of ['light','dark'])for(const lang of theme==='light'?['es','en']:['es']){
  const t=(es,en)=>lang==='es'?es:en,context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',reducedMotion:theme==='dark'?'reduce':'no-preference'}),page=await context.newPage(),errors=[],checkouts=[]
  page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message))
  let answers={}
  await page.addInitScript(({theme,lang})=>{const now=new Date(),end=new Date(now);if(now.getHours()>=19)end.setDate(end.getDate()+1);end.setHours(now.getHours()>=6&&now.getHours()<19?19:6,0,0,0);localStorage.setItem('webfactory-theme-v3-market',theme+':'+end.getTime());localStorage.setItem('webfactory-theme-v3-platform',theme);if(!localStorage.getItem('webfactory-language'))localStorage.setItem('webfactory-language',lang)},{theme,lang})
  await page.route('**/.netlify/**',route=>{
   const name=new URL(route.request().url()).pathname.split('/').at(-1)
   if(name==='create-payment-link-checkout'){checkouts.push(route.request().postDataJSON());return route.fulfill({status:409,json:{ok:false,message:'Prueba detenida'}})}
   const [status,json]=answers[name]||[200,{ok:true,user:null}]
   return route.fulfill({status,json})
  })
  const open=async(path,next)=>{answers=next;await page.goto(root+path);await page.locator('.client-screen h1').first().waitFor()}
  const sound=async name=>{
   await page.waitForTimeout(250)
   const found=await page.evaluate(()=>{
    const box=e=>e.getBoundingClientRect(),seen=[...document.querySelectorAll('.client-screen :is(a,button,input)')].filter(e=>box(e).width)
    const hit=(a,b)=>!a.contains(b)&&!b.contains(a)&&Math.min(box(a).right,box(b).right)-Math.max(box(a).left,box(b).left)>1&&Math.min(box(a).bottom,box(b).bottom)-Math.max(box(a).top,box(b).top)>1
    return {side:document.documentElement.scrollWidth-innerWidth,small:seen.filter(e=>box(e).height<43.5).map(e=>e.outerHTML.slice(0,80)),over:seen.flatMap((a,i)=>seen.slice(i+1).filter(b=>hit(a,b)).map(b=>a.outerHTML.slice(0,60)+' × '+b.outerHTML.slice(0,60))),toggles:document.querySelectorAll('.wf-theme-toggle').length,titles:document.querySelectorAll('h1').length,top:box(document.querySelector('.client-top')).height}
   })
   assert(found.side<=0,name+' scrolls sideways');assert.deepEqual(found.small,[],name+' small targets');assert.deepEqual(found.over,[],name+' overlapping controls');assert(await page.locator('.client-top button').evaluateAll(all=>new Set(all.map(e=>getComputedStyle(e).backgroundColor)).size===1),name+' header buttons match');assert(found.toggles<=1,name+' one day/night control');assert.equal(found.titles,1,name+' one title');assert(found.top<=66,name+' keeps a compact header: '+found.top)
   await page.screenshot({path:`${output}/${name}-${width}-${theme}-${lang}.png`,fullPage:true})
  }
  // While the look of the business loads, a hidden title already says the state: wait for the page itself.
  const title=async text=>{await page.getByRole('heading',{level:1,name:text,exact:true}).waitFor();await page.locator('.mac-loading').waitFor({state:'detached'})}
  const wears=async color=>{const [r,g,b]=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));assert.equal(await page.locator('.client-screen').evaluate(e=>{const probe=document.createElement('i');probe.style.color='var(--biz-main)';e.append(probe);const found=getComputedStyle(probe).color;probe.remove();return found}),`rgb(${r}, ${g}, ${b})`,'The colours of the business')}
  // Paying
  await open(`/pay/cafe-demo/${token}`,{'public-payment-link':[200,{...link,locale:lang}]});await title('Bandeja para actividad');await page.getByText('Café Demo',{exact:true}).first().waitFor()
  assert.equal(await page.locator('.link-total b').innerText(),'$83.63','The total is what the checkout charges');assert.deepEqual(await page.locator('.client-rows dd').allInnerTexts(),['$75.00','$8.63']);await wears('#65a30d');await sound('pagar')
  await page.getByLabel(t('Cantidad','Quantity')).fill('2');assert.equal(await page.locator('.link-total b').innerText(),'$167.25')
  await page.getByLabel('ATH Móvil').check();await page.getByLabel(t('Nombre','Name'),{exact:true}).fill('Ana Prueba');await page.getByLabel(t('Correo electrónico','Email'),{exact:true}).fill('ana@example.invalid')
  await page.locator('.link-form button').click();await page.getByRole('alert').filter({hasText:'Prueba detenida'}).waitFor()
  assert.equal(checkouts.length,1);assert.equal(checkouts[0].paymentProvider,'ath_movil');assert.equal(checkouts[0].quantity,2);assert.equal(checkouts[0].lang,lang)
  await page.getByRole('button',{name:t('Switch to English','Cambiar a español')}).click();await page.getByRole('button',{name:t('Pay $167.25','Pagar $167.25')}).waitFor();assert.equal(await page.locator('input[name=name]').inputValue(),'Ana Prueba','Changing the language keeps what was typed')
  await open(`/pay/cafe-demo/${token}`,{'public-payment-link':[200,{...link,locale:lang,business:{...business,design:{...design,primary:'#4b193b',secondary:'#ff66aa',templateOverrides:['primary','secondary']}}}]});await title('Bandeja para actividad');await wears('#ff66aa');await sound('pagar-colores-propios')
  // Coming back: it never claims the payment by itself
  const back=`/pay/cafe-demo/${token}?receipt=${token}`,paying={'public-payment-link':[200,{...link,locale:lang}]}
  await open(back,{...paying,'public-buyer-receipt':[200,{ok:true,status:'pending'}]});await title(t('Estamos confirmando tu pago','We are confirming your payment'));await sound('verificando')
  answers={...paying,'public-buyer-receipt':[200,{ok:true,status:'ready',receipt,timeZone:'America/Puerto_Rico'}]}
  await title(t('Pago recibido','Payment received'));await page.getByText(t('Pagaste $75.00 a Café Demo.','You paid $75.00 to Café Demo.')).waitFor();await sound('pagado')
  await page.getByRole('button',{name:t('Ver recibo','See receipt')}).click();await page.locator('.wf-buyer-receipt[open]').waitFor()
  await open(back,{...paying,'public-buyer-receipt':[404,{ok:false,message:'expired'}]});await title(t('No pudimos confirmar tu pago','We could not confirm your payment'));await sound('sin-confirmar')
  await open(`/pay/cafe-demo/${token}`,{'public-payment-link':[404,{ok:false,message:'Payment link is unavailable.'}]});await title(t('Este enlace de pago no está disponible','This payment link is not available'));await sound('enlace-caido')
  // Following an order: the line moves only when the business records a step
  const follow=(record,extra={})=>({'public-order-tracking':[200,{ok:true,business,order:{...record,...extra}}]})
  const steps=()=>page.locator('.track-steps li').evaluateAll(list=>list.map(li=>li.innerText.trim()+(li.dataset.step?':'+li.dataset.step:'')+(li.ariaCurrent?'*':'')))
  await open(`/track/${token}`,follow(order('pickup','preparing')));await title(t('Estamos preparando tu pedido','We are preparing your order'))
  assert.deepEqual(await steps(),lang==='es'?['Recibido:done','Preparando:now*','Listo','Entregado']:['Received:done','Preparing:now*','Ready','Delivered']);await sound('preparando')
  answers=follow(order('pickup','ready'));await title(t('Tu pedido está listo','Your order is ready'));await page.getByText(t('Ya puedes pasar a recogerlo. Turno #14.','You can pick it up now. Turn #14.')).waitFor()
  await page.waitForTimeout(1300);assert(Math.abs(await page.locator('.track-steps').evaluate(e=>new DOMMatrix(getComputedStyle(e,'::after').transform).a)-2/3)<.01,'The line reaches the current step');await sound('listo')
  assert.equal(await page.locator('.track-steps').evaluate(e=>getComputedStyle(e.querySelector('[data-step=now]'),'::after').animationName),theme==='dark'?'none':'track-beat','Reduced motion stays still')
  answers={'public-order-tracking':[503,{ok:false}]};await page.getByText(t('Sin conexión. Reintentando…','No connection. Retrying…'),{exact:false}).waitFor();await title(t('Tu pedido está listo','Your order is ready'))
  await open(`/track/${token}`,follow(order('delivery','out_for_delivery')));await title(t('Tu pedido va en camino','Your order is on its way'));await wears('#65a30d');assert.equal((await steps()).length,4);await sound('en-ruta')
  await open(`/track/${token}`,follow(order('shipping','shipped')));await title(t('Tu pedido fue enviado','Your order was shipped'));assert.deepEqual((await steps()).at(-1),t('Enviado:done*','Shipped:done*'));assert.equal(await page.locator('.mac-orange').getAttribute('href'),'https://tools.usps.com/go/demo');await sound('enviado')
  await open(`/track/${token}`,follow(order('pickup','received'),{paymentStatus:'due'}));await title(t('Falta pagar tu pedido','Your order is not paid yet'));assert.equal(await page.locator('.track-steps').count(),0)
  await open(`/track/${token}`,follow(order('pickup','received'),{status:'cancelled'}));await title(t('Este pedido se canceló','This order was cancelled'))
  await open(`/track/${token}`,{'public-order-tracking':[404,{ok:false,message:'Order not found.'}]});await title(t('No encontramos este pedido','We could not find this order'));await sound('pedido-no-existe')
  // Nothing to show: always a reason, the person's language and a way out
  await open('/nada',{});await title(t('No encontramos esta página','We could not find this page'));await sound('no-existe')
  await open('/sites/no-existe',{'public-client-site':[404,{ok:false,message:'Business site not found.'}]});await title(t('Este negocio no está disponible','This business is not available'));assert.equal(await page.evaluate(()=>document.documentElement.dataset.wfTheme),theme);assert.equal((await page.locator('.client-top a img').getAttribute('src')).includes('-dark'),theme==='dark','The logo can be read at night');await sound('sitio-no-disponible')
  await open('/sites/no-existe',{'public-client-site':[503,{ok:false,message:'x'}]});await title(t('No pudimos abrir esta página','We could not open this page'))
  assert.deepEqual(errors,[]);await context.close();console.log('PASS customer links',width,theme,lang,engine)
 }}))
}finally{await browser.close();await new Promise(done=>server.httpServer.close(done))}
