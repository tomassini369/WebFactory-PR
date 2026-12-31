import './qa-report-error.mjs'
import {selectPortalSection,setPortalLanguage,kioskStep} from './qa-workspace-navigation.mjs'
import assert from 'node:assert/strict'
import {mkdir,readFile} from 'node:fs/promises'
import {preview} from 'vite'
import {chromium,webkit} from 'playwright'
import {kioskFixture} from './fixtures/kiosk-fixture.mjs'
import {kioskAppearance} from '../netlify/lib/kiosk-skins.mjs'
const port=Number(process.env.QA_PORT||5226),server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}}),root=process.env.QA_ORIGIN||`http://127.0.0.1:${port}`,engine=process.env.QA_ENGINE==='webkit'?webkit:chromium
const browser=await engine.launch(process.env.QA_ENGINE==='webkit'?(process.env.QA_WEBKIT_PATH?{executablePath:process.env.QA_WEBKIT_PATH}:undefined):{...(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH}:{}),args:['--no-sandbox'],...(process.env.QA_ORIGIN&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})})
// Preserve the actual failing asset/HTTP result instead of guessing at chunk errors.
const assetFailures=[]
browser.on('context',context=>context.on('page',page=>{
 const isAsset=url=>{const u=new URL(url);return u.origin===new URL(root).origin&&u.pathname.startsWith('/assets/')&&/\.(js|css)$/.test(u.pathname)}
 page.on('requestfailed',request=>{if(isAsset(request.url()))assetFailures.push({path:new URL(request.url()).pathname,failure:request.failure()?.errorText})})
 page.on('response',response=>{if(response.status()>=400&&isAsset(response.url()))assetFailures.push({path:new URL(response.url()).pathname,status:response.status(),requestId:response.headers()['x-nf-request-id']||''})})
}))
const output='/tmp/webfactory-kiosk/'+(process.env.QA_SKIN||'classic');await mkdir(output,{recursive:true});const photo=await readFile(new URL('../assets/template-images/262978.jpg',import.meta.url));const errors=[];let cookieTransportChecked=false
const navigationReady=process.env.QA_ORIGIN?'domcontentloaded':'load'
const pageLoadTimeout=process.env.QA_ORIGIN?60000:15000
const allWidths=[320,375,390,430,768,1024,1440],widths=process.env.QA_WIDTHS?process.env.QA_WIDTHS.split(',').map(Number):allWidths,primaries=['#78BD79','#070D1A','#f472b6','#fbbf24','#ffffff','#000000','#7546ba'],accents=['#D6CAAD','#285fa6','#b91c1c','#15803d','#ffffff','#000000','#777777']
const rgb=value=>value.match(/[\d.]+/g).slice(0,3).map(Number),luminance=color=>{const channels=rgb(color).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*channels[0]+.7152*channels[1]+.0722*channels[2]},contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
// Do not tear down a page while WebKit is still consuming a kiosk response.
// A settled request set alone is insufficient: the next visible-polling timer
// can start between that check and reload. Pause browser timers at this boundary
// only, after all live polling assertions have run, then drain existing requests.
const pendingKioskRequests = new WeakMap()
function trackKioskRequests(context) {
  const pending = new Set()
  pendingKioskRequests.set(context, pending)
  context.on('request', request => {
    if (new URL(request.url()).pathname === '/.netlify/functions/client-kiosk') pending.add(request)
  })
  for (const event of ['requestfinished', 'requestfailed']) {
    context.on(event, request => pending.delete(request))
  }
}
async function settleKiosk(context, scenario) {
  const pending = pendingKioskRequests.get(context)
  const deadline = Date.now() + 10000
  while (pending.size && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  assert.equal(pending.size, 0, scenario + ': kiosk request did not finish')
  assert.deepEqual(errors, [], scenario + ': ' + JSON.stringify(errors))
}
async function quiesceKiosk(page, context, scenario) {
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 1000))
  await settleKiosk(context, scenario)
}
async function reloadKiosk(page, context, scenario) {
  await quiesceKiosk(page, context, scenario)
  try { await page.reload({waitUntil:navigationReady}) }
  finally { await page.clock.resume() }
}
async function intercept(context,f){
 trackKioskRequests(context)
 if(process.env.QA_SKIN)assert.equal((await f.admin('appearance',{appearance:{...kioskAppearance(),skinId:process.env.QA_SKIN}})).status,200);let cookie='',blocked=false,loseReset=false;await context.route('**/.netlify/functions/**',async route=>{if(route.request().method()==='POST'&&new URL(route.request().url()).pathname.endsWith('/client-customer-display')&&route.request().postDataJSON()?.action==='keepalive')return route.fulfill({json:{ok:true}});
  const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').at(-1)
 if(name==='client-kiosk'){
  if(process.env.QA_ORIGIN&&url.origin===root&&url.searchParams.get('qa_cookie_boundary')==='1'){assert.equal(request.method(),'GET');return route.continue()}
  if(blocked)return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Isolated kiosk disconnect'})})
  const requestHeaders=await request.allHeaders();if(process.env.QA_ORIGIN&&!requestHeaders.cookie){const stored=await context.cookies(request.url());requestHeaders.cookie=stored.filter(x=>x.name==='__Host-wf-kiosk').map(x=>`${x.name}=${x.value}`).join(';')}
  const headers={...requestHeaders,origin:root,...(process.env.QA_ORIGIN?{}:{cookie})},response=await f.handler(new Request(request.url(),{method:request.method(),headers,...(request.method()==='POST'?{body:request.postData()}:{})}));if(response.headers.get('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];if(process.env.QA_ORIGIN&&response.status>=400)console.log('Kiosk fixture HTTP',request.method(),response.status,'requestCookie',Boolean(headers.cookie),'browserCookie',Boolean((await context.cookies(root)).find(x=>x.name==='__Host-wf-kiosk')))
  if(loseReset&&request.method()==='POST'&&request.postDataJSON().action==='reset'){loseReset=false;return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Isolated lost reset response'})})}
  return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()})
 }
 if(name==='client-asset')return route.fulfill({contentType:'image/jpeg',body:photo})
 if(request.method()!=='GET'&&name!=='portal-session')throw Error('Unexpected write in isolated kiosk QA: '+name)
 let data={ok:true};if(name==='portal-session')data={ok:true,user:{id:'fixture-owner',email:'owner@example.invalid',user_metadata:{},app_metadata:{},mfa:{required:false}}}
 if(name==='client-admin')data=url.searchParams.has('siteId')?{ok:true,site:{...f.site,status:'published',revision:1,hours:{},settings:{locale:'en',timezone:'America/Puerto_Rico',currency:'USD'},googleCalendar:{},servicePlan:{code:'complimentary',billingModel:'complimentary'}},membership:{role:'owner',capabilities:['overview','settings']}}:{ok:true,sites:[{siteId:f.site.siteId,slug:f.site.slug,businessName:f.site.business.name,status:'published'}]}
 if(name==='client-workforce')data={ok:true,enabled:false,paidBreaks:false,admin:true,employees:[],locations:[],bindings:[],events:[],shifts:[],requests:[],totals:{todayMinutes:0,weekMinutes:0}}
 if(name==='client-pos-settings')data={ok:true,operations:{cashierEnabled:true,displayEnabled:true,profile:'auto',revision:0},canManage:true}
 if(name==='client-commerce-admin')data={ok:true,orders:[],bookings:[]}
 return route.fulfill({contentType:'application/json',body:JSON.stringify(data)})
 });await context.route('**/fixture-checkout',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><body><p>Isolated provider fixture — no charge</p><a href="/kiosk">Return to kiosk</a></body></html>'}));return {disconnect:value=>blocked=value,loseNextReset:()=>loseReset=true}}
async function connect(page,context,f,lang,theme){await f.admin('configure',{enabled:true});const created=await (await f.admin('create',{locationId:'branch'})).json();await page.goto(created.pairUrl,{waitUntil:navigationReady});await page.locator('.wf-kiosk').waitFor({timeout:pageLoadTimeout});assert.equal(new URL(page.url()).hash,'');await page.getByRole('button',{name:lang.toUpperCase(),exact:true}).click();if(await page.locator('html').getAttribute('data-wf-theme')!==theme)await page.locator('.wf-theme-toggle').click();await page.getByRole('button',{name:lang==='es'?'Vincular este kiosco':'Pair this kiosk',exact:true}).click();await page.locator('.kiosk-products').waitFor();if(process.env.QA_ORIGIN){const cookie=(await context.cookies(root)).find(x=>x.name==='__Host-wf-kiosk');assert(cookie?.secure&&cookie.httpOnly&&cookie.sameSite==='Strict');assert.equal(await page.evaluate(()=>document.cookie.includes('__Host-wf-kiosk')),false);if(!cookieTransportChecked){const rejected=await page.evaluate(async()=>{const response=await fetch('/.netlify/functions/client-kiosk?qa_cookie_boundary=1',{credentials:'include',cache:'no-store'});return {status:response.status,data:await response.json()}});assert.equal(rejected.status,401);assert.match(rejected.data.message,/Device expired|Dispositivo vencido/);cookieTransportChecked=true;console.log('PASS deployed browser sends the secure fixture cookie; real store rejects the nonexistent device')}}return created}
try{
 const canvases={light:new Set(),dark:new Set()}
 for(const width of widths)for(const theme of (process.env.QA_THEMES||'light,dark').split(','))for(const lang of (process.env.QA_LANGS||'es,en').split(',')){
  const index=allWidths.indexOf(width);assert(index>=0);const f=kioskFixture(root);f.site.design={primary:primaries[index],secondary:accents[index]};const context=await browser.newContext({viewport:{width,height:1000},reducedMotion:'reduce',serviceWorkers:'block'});await intercept(context,f);const page=await context.newPage();await page.clock.install();page.setDefaultTimeout(15000);page.setDefaultNavigationTimeout(pageLoadTimeout);page.on('pageerror',e=>errors.push(e.message));await connect(page,context,f,lang,theme)
  await page.waitForFunction(()=>document.querySelectorAll('.kiosk-product').length===3);assert.equal(await page.locator('.kiosk-product').count(),3);assert.equal(await page.getByRole('button',{name:/Add Sold out|Añadir Agotado/}).isDisabled(),true)
  if(!process.env.QA_ORIGIN&&width===320&&theme==='light'&&lang==='es'){await page.evaluate(()=>{const drawer=document.createElement('div');drawer.dataset.netlifyDeployId='isolated-preview-drawer';drawer.style.cssText='position:fixed;inset:0;z-index:99999';const frame=document.createElement('iframe');frame.title='Netlify Drawer';frame.style.cssText='position:fixed;inset:0;width:100%;height:100%';drawer.append(frame);document.body.append(drawer)});assert.equal(await page.locator('[data-netlify-deploy-id="isolated-preview-drawer"]').evaluate(el=>getComputedStyle(el).display),'none')}
  await page.getByRole('button',{name:lang==='es'?'Añadir Producto QA':'Add QA Product',exact:true}).click();
  if(width===widths[0]&&theme==='light'&&lang==='en'){
   const before=await page.locator('.kiosk-cart li').innerText();
   await f.admin('appearance',{appearance:{...kioskAppearance(),skinId:process.env.QA_SKIN||'classic',font:'rounded'}});
   await page.waitForFunction(()=>document.querySelector('main.wf-kiosk')?.dataset.font==='rounded');
   assert.equal(await page.locator('.kiosk-cart li').innerText(),before,'Appearance polling must preserve the mounted cart');
  }
  const jump=page.getByRole('button',{name:lang==='es'?/Ver mi orden/:/View my order/});assert.equal(await jump.isVisible(),width<740,'Narrow screens show one part at a time');assert(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1),'The whole kiosk fits the screen');await kioskStep(page,'order');await page.locator('.kiosk-cart').waitFor();assert(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1),'The whole kiosk fits the screen');
  await page.getByRole('button',{name:lang==='es'?'Aumentar Producto QA':'Increase QA Product',exact:true}).click();assert.match(await page.locator('.kiosk-total').innerText(),/22.30/);assert.equal(await page.getByRole('button',{name:lang==='es'?'Aumentar Producto QA':'Increase QA Product',exact:true}).isDisabled(),true)
  await page.getByRole('button',{name:lang==='es'?'Reducir Producto QA':'Decrease QA Product',exact:true}).click();assert.match(await page.locator('.kiosk-total').innerText(),/11.15/)
  // Tax settings refresh on an already paired device without clearing its cart.
  f.site.taxConfig.enabled=false;
  await page.waitForFunction(()=>document.querySelector('.kiosk-total')?.textContent.includes('$10.00'));
  assert.match(await page.locator('.kiosk-cart dl').innerText(),/0.00/);
  assert.equal(await page.locator('.kiosk-cart li').count(),1);
  f.site.taxConfig.enabled=true;
  await page.waitForFunction(()=>document.querySelector('.kiosk-total')?.textContent.includes('11.15'));
  assert.match(await page.locator('.kiosk-cart dl').innerText(),/1.15/);
  await kioskStep(page,'pay');assert(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1),'The whole kiosk fits the screen');await kioskStep(page,'catalog');await page.getByRole('button',{name:lang==='es'?'Servicios':'Services',exact:true}).click();assert.equal(await page.locator('.kiosk-product').count(),1);await page.getByRole('button',{name:lang==='es'?'Todo':'All',exact:true}).click();await page.getByRole('searchbox').fill('missing');assert.equal(await page.locator('.kiosk-product').count(),0);await page.getByRole('searchbox').fill('')
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));for(const control of await page.locator('.wf-kiosk button:visible,.wf-kiosk input:visible,.wf-kiosk select:visible').all()){const box=await control.boundingBox();assert(box.width>=43.9&&box.height>=43.9)}
  const colors=await page.evaluate(()=>{const root=document.querySelector('.wf-kiosk'),button=document.querySelector('.kiosk-add'),cart=document.querySelector('.kiosk-cart'),muted=cart.querySelector('p'),input=cart.querySelector('input');const r=getComputedStyle(root),b=getComputedStyle(button),c=getComputedStyle(cart),m=getComputedStyle(muted),i=getComputedStyle(input);const normalize=value=>{const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');ctx.fillStyle=value;ctx.fillRect(0,0,1,1);const rgba=[...ctx.getImageData(0,0,1,1).data],alpha=rgba[3]/255,backdrop=document.documentElement.dataset.wfTheme==='dark'?163:0;return `rgb(${rgba.slice(0,3).map(v=>v*alpha+backdrop*(1-alpha)).join(',')})`};return {canvas:normalize(c.backgroundColor),ink:c.color,surface:normalize(c.backgroundColor),muted:m.color,brand:b.backgroundColor,brandInk:b.color,border:i.borderTopColor,input:normalize(i.backgroundColor)}})
  canvases[theme].add(colors.canvas);assert(contrast(colors.ink,colors.canvas)>=4.5);assert(contrast(colors.muted,colors.surface)>=4.5);assert(contrast(colors.brandInk,colors.brand)>=4.5);assert(contrast(colors.border,colors.input)>=3)
  await page.getByRole('button',{name:'EN',exact:true}).focus();await page.keyboard.press('Tab');await page.keyboard.press('Shift+Tab');assert.notEqual(await page.getByRole('button',{name:'EN',exact:true}).evaluate(el=>getComputedStyle(el).outlineStyle),'none');await reloadKiosk(page,context,`before reload ${width} ${theme} ${lang}`);await page.locator('.kiosk-products').waitFor({timeout:pageLoadTimeout});await page.waitForFunction(expected=>document.documentElement.lang===expected,lang);assert.match(await page.locator('.kiosk-product h3').first().innerText(),lang==='es'?/Producto QA/:/QA Product/);assert.equal(await page.locator('.wf-theme-toggle').count(),1);assert.equal(await page.getByRole('button',{name:/Pair this kiosk|Vincular este kiosco/,exact:true}).count(),0)
  await page.evaluate(()=>window.scrollTo(0,0));if(width===390||width===1440)await page.screenshot({path:`${output}/kiosk-${width}-${theme}-${lang}-${process.env.QA_ENGINE||'chromium'}.png`});await quiesceKiosk(page,context,`catalog ${width} ${theme} ${lang}`);await context.close();console.log('PASS kiosk pairing/catalog/cart/brand/contrast/responsive',width,theme,lang)
 }
 if(!process.env.QA_THEMES||process.env.QA_THEMES.includes('light'))assert.equal(canvases.light.size,1,'Shared light Glassy material across tenant colors');if(!process.env.QA_THEMES||process.env.QA_THEMES.includes('dark'))assert.equal(canvases.dark.size,1,'Shared dark Glassy material across tenant colors')
 const f=kioskFixture(root),context=await browser.newContext({viewport:{width:390,height:1000},serviceWorkers:'block'}),controls=await intercept(context,f),page=await context.newPage();page.setDefaultTimeout(15000);page.setDefaultNavigationTimeout(pageLoadTimeout);page.on('pageerror',e=>errors.push(e.message));const created=await connect(page,context,f,'en','light');await page.getByRole('button',{name:'Add QA Product',exact:true}).click();await kioskStep(page,'order');await page.getByRole('button',{name:'Increase QA Product',exact:true}).click();f.site.catalog[0].inventory=0;await page.waitForFunction(()=>document.querySelector('.kiosk-add')?.textContent.includes('Sold out'));await page.getByRole('button',{name:'Decrease QA Product',exact:true}).click();await page.getByRole('button',{name:'Decrease QA Product',exact:true}).click();assert.equal(await page.locator('.kiosk-cart li').count(),0);f.site.catalog[0].inventory=2;await page.waitForFunction(()=>document.querySelector('.kiosk-add')?.textContent.includes('Add'));await page.getByRole('button',{name:'Add QA Product',exact:true}).click();await kioskStep(page,'pay');await page.getByLabel('Name',{exact:true}).fill('Fixture Buyer');await page.getByLabel('Email',{exact:true}).fill('buyer@example.invalid');await page.getByRole('button',{name:'Prepare secure payment',exact:true}).click();await page.locator('.kiosk-result').waitFor();assert.match(await page.locator('.kiosk-result').innerText(),/CHECKOUT IN PROGRESS/);assert.equal(f.calls(),1);assert.equal(await page.getByRole('button',{name:'New order',exact:true}).count(),0);assert.ok(!(await page.locator('body').innerText()).includes('buyer@example.invalid'))
 await page.getByRole('link',{name:'Continue to secure payment',exact:true}).click();await page.getByRole('link',{name:'Return to kiosk',exact:true}).click();await page.locator('.kiosk-result').waitFor();assert.match(await page.locator('.kiosk-result').innerText(),/CHECKOUT IN PROGRESS/);assert.equal(f.calls(),1);await f.confirm();await page.locator('.kiosk-receipt').waitFor();await page.evaluate(()=>{window.__qaPrintCalls=0;window.print=()=>{window.__qaPrintCalls++}});await page.getByRole('button',{name:'Print receipt',exact:true}).click();assert.equal(await page.evaluate(()=>window.__qaPrintCalls),1);assert.match(await page.locator('.kiosk-result').innerText(),/PAYMENT CONFIRMED/);assert.match(await page.locator('.kiosk-queue').innerText(),/Q-fixture/);controls.loseNextReset();await page.getByRole('button',{name:'New order',exact:true}).click();await page.locator('.kiosk-products').waitFor();assert.equal(await page.getByLabel('Email',{exact:true}).inputValue(),'');assert.equal(await page.locator('.kiosk-cart li').count(),0)
 controls.disconnect(true);await page.locator('.kiosk-connect').waitFor();assert.equal(await page.locator('.kiosk-cart').count(),0);controls.disconnect(false);await page.locator('.kiosk-products').waitFor();await f.admin('revoke',{id:created.id});await page.locator('.kiosk-connect').waitFor();assert.equal(await page.locator('.kiosk-products').count(),0);await settleKiosk(context, 'provider recovery');await context.close();console.log('PASS isolated provider return, reload, server receipt/queue, stock changes, lost-reset recovery, privacy reset, disconnect and revocation')
 const adminFixture=kioskFixture(root),adminContext=await browser.newContext({viewport:{width:390,height:1000},reducedMotion:'reduce',serviceWorkers:'block'});await intercept(adminContext,adminFixture);const adminPage=await adminContext.newPage();adminPage.setDefaultTimeout(15000);adminPage.setDefaultNavigationTimeout(pageLoadTimeout);adminPage.on('pageerror',e=>errors.push(e.message));await adminPage.goto(root+'/client-admin',{waitUntil:navigationReady});await adminPage.locator('.gd-client-dashboard').waitFor({timeout:pageLoadTimeout});await setPortalLanguage(adminPage,'en');await selectPortalSection(adminPage,'Business settings');const panel=adminPage.locator('.kiosk-settings');await panel.getByRole('button',{name:'Enable kiosk',exact:true}).click();const keyboardSetting=panel.getByLabel('Show keyboard when a field is touched on computers',{exact:true});assert.equal(await keyboardSetting.isChecked(),false);await keyboardSetting.click();await panel.getByRole('button',{name:'Disable kiosk',exact:true}).waitFor({state:'visible'});await adminPage.waitForFunction(()=>{const input=[...document.querySelectorAll('.kiosk-settings input[type=checkbox]')].find(x=>x.closest('fieldset')?.textContent.includes('Kiosk touch keyboard'));return input?.checked&&!input.matches(':disabled')});assert.equal((await (await adminFixture.admin('admin')).json()).touchKeyboard,true);await settleKiosk(adminContext, 'admin reload');await adminPage.reload({waitUntil:navigationReady});await adminPage.locator('.gd-client-dashboard').waitFor();await selectPortalSection(adminPage,'Business settings');assert.equal(await keyboardSetting.isChecked(),true);await keyboardSetting.click();await adminPage.waitForFunction(()=>{const input=[...document.querySelectorAll('.kiosk-settings input[type=checkbox]')].find(x=>x.closest('fieldset')?.textContent.includes('Kiosk touch keyboard'));return input&&!input.checked&&!input.matches(':disabled')});assert.equal((await (await adminFixture.admin('admin')).json()).touchKeyboard,false);await panel.getByLabel('Screen location').selectOption('branch');await panel.getByRole('button',{name:'Pair kiosk screen',exact:true}).click();await panel.getByRole('button',{name:'Disconnect',exact:true}).waitFor();await panel.getByRole('button',{name:'Disconnect',exact:true}).click();await panel.getByRole('button',{name:'Disconnect',exact:true}).waitFor({state:'hidden'});assert.equal(await panel.getByRole('button',{name:'Disconnect',exact:true}).count(),0);await settleKiosk(adminContext, 'admin disconnect');
 const methodsPanel=panel.getByRole('group',{name:'Kiosk order payment methods'});
 await methodsPanel.getByLabel('Cash at counter',{exact:true}).check();
 await methodsPanel.getByLabel('Manual ATH Móvil at counter',{exact:true}).check();
 await methodsPanel.getByRole('button',{name:'Save kiosk methods'}).click();
 await methodsPanel.getByRole('button',{name:'Use website payment settings again'}).waitFor();
 const savedMethods=(await (await adminFixture.admin('admin')).json()).orderPayments;
 assert.equal(savedMethods.custom,true);
 assert.deepEqual([...savedMethods.providers].sort(),['ath_movil','in_person','manual_ath','stripe']);
 assert.equal(adminFixture.site.paymentRules.productPayment,'online');
 const customerPage=await adminContext.newPage();
 await connect(customerPage,adminContext,adminFixture,'es','dark');
 await customerPage.locator('.kiosk-add').first().click();await kioskStep(customerPage,'pay');
 const selector=customerPage.getByRole('combobox',{name:'Método de pago',exact:true});
 await selector.waitFor();
 assert.deepEqual(await selector.locator('option').evaluateAll(options=>options.map(o=>o.value)),savedMethods.providers);
 await selector.selectOption('manual_ath');
 assert.equal(await selector.inputValue(),'manual_ath');
 assert.equal(adminFixture.calls(),0);
 await settleKiosk(adminContext,'kiosk payment methods');
 console.log('PASS owner payment selection and paired Spanish kiosk choices without charges');
 await adminContext.close();console.log('PASS administrator enablement, location pairing and device revocation; no real transactions')
 const longFixture=kioskFixture(root);longFixture.site.catalog=Array.from({length:21},(_,i)=>({id:`long-${i}`,type:'service',nameEn:`Long catalog ${i}`,nameEs:`Catálogo largo ${i}`,price:1,active:true,taxable:false}));const longContext=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block'});await intercept(longContext,longFixture);const longPage=await longContext.newPage();longPage.setDefaultTimeout(15000);longPage.setDefaultNavigationTimeout(pageLoadTimeout);longPage.on('pageerror',e=>errors.push(e.message));await connect(longPage,longContext,longFixture,'en','light');for(let i=0;i<20;i++){const add=longPage.locator('.kiosk-add').nth(i);await add.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));await add.click();await longPage.waitForFunction(expected=>document.querySelectorAll('.kiosk-cart li').length===expected,i+1)}assert.equal(await longPage.locator('.kiosk-cart li').count(),20);assert.equal(await longPage.locator('.kiosk-add').nth(20).isDisabled(),true);assert.equal(await longPage.evaluate(()=>scrollY),0,'A long catalog turns pages, the screen never scrolls');await longPage.getByRole('navigation',{name:'Catalog pages'}).waitFor();await longPage.getByRole('button',{name:/View my order/}).click();const pages=longPage.getByRole('navigation',{name:'Order pages'}),nextPage=pages.getByRole('button').last();await pages.waitFor();while(await nextPage.isEnabled()){await nextPage.click();await longPage.waitForTimeout(400)}const last=await longPage.locator('.kiosk-cart li').last().boundingBox(),frame=await longPage.locator('.kiosk-lines').boundingBox();assert(last.y>=frame.y-1&&last.y+last.height<=frame.y+frame.height+1,'The last of 20 lines is reachable by page');assert.equal(longFixture.calls(),0);await settleKiosk(longContext, 'long catalog');await longContext.close();assert.deepEqual(errors,[]);console.log('PASS long mobile catalog, reachable order panel and 20-line cart bound')
}catch(error){console.error('Kiosk asset failures',JSON.stringify(assetFailures));for(const context of browser.contexts())for(const page of context.pages()){const url=new URL(page.url());console.error('Kiosk screen diagnostic',JSON.stringify({path:url.origin+url.pathname,cookiePresent:Boolean((await context.cookies(root)).find(x=>x.name==='__Host-wf-kiosk')),screen:(await page.locator('.wf-kiosk').innerText({timeout:1000}).catch(()=>'' )).slice(0,1800),fields:await page.locator('.wf-kiosk :is(input,select)').evaluateAll(els=>els.map(e=>[e.name||e.type,Boolean(e.value),e.validity.valid,e.disabled])).catch(()=>[]),submit:await page.locator('.wf-kiosk form button[type=submit]').evaluateAll(els=>els.map(e=>[e.disabled,Boolean(e.closest('[inert]'))])).catch(()=>[]),scroll:await page.evaluate(()=>[scrollY,innerHeight,document.documentElement.scrollHeight]).catch(()=>[]),pageErrors:errors.slice(-3)}))}throw error}finally{await browser.close();await new Promise(resolve=>server.httpServer.close(resolve))}
