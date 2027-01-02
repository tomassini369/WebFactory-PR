import './qa-report-error.mjs'
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {preview} from 'vite';
import {chromium,webkit} from 'playwright';
import {kioskFixture} from './fixtures/kiosk-fixture.mjs';
import {kioskAppearance} from '../netlify/lib/kiosk-skins.mjs';
import {commerceKey} from '../netlify/lib/client-store.mjs';
import {bookingKioskPin} from '../netlify/lib/kiosk-bookings.mjs';
const port=Number(process.env.QA_PORT||5238),server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}}),root=process.env.QA_ORIGIN||`http://127.0.0.1:${port}`;
const engine=process.env.QA_ENGINE==='webkit'?webkit:chromium;
const browser=await engine.launch(process.env.QA_ENGINE==='webkit'?(process.env.QA_WEBKIT_PATH?{executablePath:process.env.QA_WEBKIT_PATH}:undefined):{...(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH}:{}),args:['--no-sandbox'],...(process.env.QA_ORIGIN&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
const errors=[];
async function assertNoOverflow(page){const metrics=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,scrollX,controls:[...document.querySelectorAll('.kiosk-booking *')].filter(el=>el.scrollWidth>el.clientWidth).map(el=>({tag:el.tagName,type:el.type,client:el.clientWidth,scroll:el.scrollWidth,width:el.getBoundingClientRect().width,right:el.getBoundingClientRect().right+scrollX})),overflow:[...document.querySelectorAll('.wf-kiosk *')].map(el=>({tag:el.tagName,className:el.className,rect:el.getBoundingClientRect()})).filter(x=>x.rect.right+scrollX>innerWidth+.5).map(x=>({tag:x.tag,className:x.className,right:x.rect.right+scrollX,width:x.rect.width})).slice(0,20)}));if(metrics.scrollWidth>metrics.width)metrics.hiddenControls=await page.evaluate(()=>[...document.querySelectorAll('.kiosk-booking input,.kiosk-booking select,.kiosk-booking button,.kiosk-booking p')].map(el=>{const display=el.style.display;el.style.display='none';const scroll=document.documentElement.scrollWidth;el.style.display=display;return {tag:el.tagName,type:el.type,text:el.textContent?.slice(0,60),scroll};}));assert(metrics.scrollWidth<=metrics.width,JSON.stringify(metrics));}
async function assertEmailStatus(page,pattern){
 const message=page.locator('.kiosk-confirmation-email');assert.match(await message.innerText(),pattern);
 const ratio=await message.evaluate(node=>{
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  const rgba=value=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=value;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].map((v,i)=>i===3?v/255:v)};
  const over=(a,b)=>[...a.slice(0,3).map((v,i)=>v*a[3]+b[i]*(1-a[3])),1];
  const parents=[];for(let el=node;el;el=el.parentElement)parents.push(el);
  const bg=parents.reverse().reduce((color,el)=>over(rgba(getComputedStyle(el).backgroundColor),color),[255,255,255,1]);
  const fg=over(rgba(getComputedStyle(node).color),bg);
  const lum=c=>c.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
  const a=lum(fg),b=lum(bg);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
 });
 assert(ratio>=4.5,'Booking email status contrast: '+ratio);
}
try{
for(const width of (process.env.QA_WIDTHS||'320,375,390,430,768,1024,1440').split(',').map(Number))for(const lang of ['es','en'])for(const theme of ['light','dark']){
 const start=new Date(Date.now()+3600000).toISOString(),end=new Date(Date.now()+7200000).toISOString();
 const f=kioskFixture(root,{availability:async()=>[{start,end}]});f.store.delete=async key=>f.rows.delete(key);f.site.paymentRules.bookingPayment='in_person';f.site.employees=[{id:'barber',name:'QA Barber',active:true,serviceIds:['appointment'],locationIds:['branch']}];
 const p=await f.paired();await f.admin('configure',{enabled:true,bookingModes:{newBookings:true,existingBookings:true}});if(process.env.QA_SKIN)assert.equal((await f.admin('appearance',{appearance:{...kioskAppearance(),skinId:process.env.QA_SKIN}})).status,200);
 const token=crypto.randomBytes(32).toString('base64url'),record={siteId:f.site.siteId,transactionId:'qa_booking',kind:'booking',locationId:'branch',serviceId:'appointment',start,end,status:'confirmed',paymentStatus:'paid',amountTotal:1000,bookingTotalCents:3000,calendarToken:token,bookingCode:'8C29F758',customer:{name:'Private QA',email:'secret@example.invalid'}};
 await f.store.setJSON(commerceKey(f.site.siteId,'bookings',record.transactionId),record);await f.store.setJSON(commerceKey(f.site.siteId,'transactions',record.transactionId),record);await f.store.setJSON(`calendar/${crypto.createHash('sha256').update(token).digest('hex')}.json`,{siteId:f.site.siteId,transactionId:record.transactionId});
 const context=await browser.newContext({viewport:{width,height:1000},reducedMotion:'reduce',serviceWorkers:'block',ignoreHTTPSErrors:process.env.QA_IGNORE_TLS_ERRORS==='1'});await context.addInitScript(({lang,theme})=>{try{localStorage.setItem('wf-kiosk-language',lang);localStorage.setItem('wf-theme',theme)}catch{}},{lang,theme});
 await context.route('**/.netlify/functions/**',async route=>{const request=route.request(),name=new URL(request.url()).pathname.split('/').at(-1);if(name==='client-asset')return route.fulfill({status:404});assert.equal(name,'client-kiosk','No external operational calls permitted in fixture');const response=await f.handler(new Request(request.url(),{method:request.method(),headers:{origin:root,cookie:p.cookie,'Content-Type':'application/json'},...(request.method()==='POST'?{body:request.postData()}:{})}));await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});});
 const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));await page.goto(root+'/kiosk',{waitUntil:process.env.QA_ORIGIN?'domcontentloaded':'load'});await page.locator('.kiosk-booking-actions').waitFor();if(await page.locator('html').getAttribute('data-wf-theme')!==theme)await page.locator('.wf-theme-toggle').click();
 const t=(es,en)=>lang==='es'?es:en;
 await page.getByRole('button',{name:t('Agendar una cita','Book an appointment'),exact:true}).click();await page.getByLabel(t('Servicio','Service'),{exact:true}).selectOption('appointment');await page.getByLabel(t('Profesional','Professional'),{exact:true}).selectOption('any');await page.getByLabel(t('Fecha','Date'),{exact:true}).fill(new Date().toISOString().slice(0,10));await page.getByLabel(t('Horario disponible','Available time'),{exact:true}).locator('option[value="'+start+'"]').waitFor({state:'attached'});await page.getByLabel(t('Horario disponible','Available time'),{exact:true}).selectOption(start);await page.getByLabel(t('Nombre','Name'),{exact:true}).fill('QA Buyer');await page.getByLabel('Email',{exact:true}).fill('qa@example.invalid');
 await assertNoOverflow(page);if(width===390&&lang==='es'&&theme==='dark')await page.screenshot({path:'/tmp/wf-kiosk-new-booking.png',fullPage:true});await page.getByRole('button',{name:t('Confirmar reservación','Confirm booking'),exact:true}).click();await page.locator('.kiosk-result').waitFor();assert.match(await page.locator('.kiosk-result').innerText(),lang==='es'?/CITA CONFIRMADA/:/BOOKING CONFIRMED/);assert.equal(f.calls(),1);const generated=await f.store.get(commerceKey(f.site.siteId,'bookings','txn_fixture_1'));assert.equal(await page.locator('.kiosk-booking-reference').count(),1);assert.ok((await page.locator('.kiosk-booking-reference').innerText()).includes(generated.bookingCode));assert.ok((await page.locator('.kiosk-booking-reference').innerText()).includes(bookingKioskPin(generated)));assert.ok(!(await page.locator('body').innerText()).includes('qa@example.invalid'));
 await assertEmailStatus(page,lang==='es'?/todavía no está confirmado/:/not yet confirmed/);
 if([320,390,1440].includes(width)){
  for(const [patch,expected] of [[{customerEmailDeliveryStatus:'action_required',customerEmailDeliveryStatusReason:'authorization_required'},lang==='es'?/No se pudo enviar/:/could not be sent/],[{customerEmailSent:true,customerEmailDeliveryStatus:'sent'},lang==='es'?/Confirmación enviada/:/Confirmation sent/]]){
   await f.store.setJSON(commerceKey(f.site.siteId,'bookings',generated.transactionId),{...generated,...patch});
   await page.reload();await page.locator('.kiosk-confirmation-email').waitFor();await assertEmailStatus(page,expected);await assertNoOverflow(page);
   assert.doesNotMatch(await page.locator('.kiosk-booking-reference').innerText(),/authorization_required|qa@example.invalid/);
   if(width===390&&lang==='es'&&patch.customerEmailDeliveryStatus==='action_required')await page.screenshot({path:`/tmp/wf-kiosk-email-action-${theme}-${process.env.QA_ENGINE||'chromium'}.png`,fullPage:true});
  }
 }
 await page.getByRole('button',{name:t('Volver al inicio','Back to start'),exact:true}).click();
 await page.getByRole('button',{name:t('Tengo una cita · llegada y saldo','I have an appointment · arrival and balance'),exact:true}).click();await page.getByLabel(t('Código de reservación (8 caracteres)','Booking ID (8 characters)'),{exact:true}).fill(record.bookingCode);await page.getByLabel(t('PIN privado (6 números)','Private PIN (6 digits)'),{exact:true}).fill(bookingKioskPin(record));await page.getByRole('button',{name:t('Buscar mi cita','Find my appointment'),exact:true}).click();await page.getByRole('button',{name:t('Confirmar mi llegada','Confirm my arrival'),exact:true}).waitFor();assert.ok(!(await page.locator('body').innerText()).includes('secret@example.invalid'));assert.ok(!(await page.locator('body').innerText()).includes(token));assert.ok(!(await page.locator('body').innerText()).includes(bookingKioskPin(record)));assert.match(await page.locator('.kiosk-booking').innerText(),/\$20\.00/);await page.getByRole('button',{name:t('Confirmar mi llegada','Confirm my arrival'),exact:true}).click();await page.getByText(t('Llegada registrada','Arrival recorded'),{exact:true}).waitFor();if(width===390&&lang==='es'&&theme==='dark')await page.screenshot({path:'/tmp/wf-kiosk-existing-booking.png',fullPage:true});await assertNoOverflow(page);
 await page.getByRole('button',{name:t('Pagar saldo pendiente','Pay outstanding balance'),exact:true}).click();await page.locator('.kiosk-result').waitFor();assert.equal(f.calls(),2);assert.match(await page.locator('.kiosk-result').innerText(),/\$20\.00/);await f.confirm();await page.locator('.kiosk-receipt').waitFor();await page.getByRole('button',{name:t('Nueva orden','New order'),exact:true}).click();assert.ok(!(await page.locator('body').innerText()).includes(token));assert.equal((await f.store.get(commerceKey(f.site.siteId,'bookings',record.transactionId))).balancePaymentStatus,'paid');
 await context.close();console.log(`PASS booking/create/arrival/balance/privacy ${width} ${lang} ${theme}`);
}
assert.deepEqual(errors,[]);
}catch(error){for(const c of browser.contexts())for(const p of c.pages())console.error({path:new URL(p.url()).pathname,screen:await p.locator('body').innerText({timeout:1000}).catch(()=>''),errors});throw error;}finally{await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
