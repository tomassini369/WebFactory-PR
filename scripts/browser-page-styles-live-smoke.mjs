import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {preview} from 'vite'
import {chromium,webkit} from 'playwright'
import {coveredName,weakText} from './qa-readable-text.mjs'
import {isMusicStyle,pageStyles} from '../shared/page-styles.mjs'

// A published business wearing each style, with its own data. Nothing leaves this computer: every function is answered here.
const port=Number(process.env.QA_PORT||7018),origin='http://127.0.0.1:'+port,isWebkit=process.env.QA_ENGINE==='webkit'
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const launch=()=>(isWebkit?webkit:chromium).launch(isWebkit?undefined:{...(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH}:{}),args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']})
let browser=await launch()
const start=new Date(Date.now()+26*3600000).toISOString(),day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Puerto_Rico'}).format(new Date(start))
const service=(n,more={})=>({id:'s'+n,type:'service',active:true,name:'Show '+n,nameEs:'Presentación '+n,nameEn:'Show '+n,description:'Una hora de música.',price:300*n,inventory:null,requiresAppointment:true,duration:60,imageUrl:`/template-images/${[7971862,2364381,16214138][n-1]}.jpg`,...more})
const full={siteId:'qa-artist',slug:'qa-artist',servicePlan:{billingModel:'complimentary'},business:{name:'Los Hermanos de la Costa',category:'Music Artist',headline:'Música para tu noche',description:'Tocamos en toda la isla.',address:'Calle de Muestra 12, Ponce',phone:'787-555-0100',email:'qa@example.invalid',socialLinks:[{id:'instagram',url:'https://www.instagram.com/'}],policies:{privacy:'Muestra',terms:'Muestra',refund:'Muestra'}},features:{services:true,bookings:true,cart:true,maps:true,calls:true,form:true,social:true},catalog:[service(1),service(2),service(3)],employees:[1,2].map(n=>({id:'e'+n,name:'Integrante '+n,role:'Voz',serviceIds:['s1','s2','s3'],locationIds:[]})),hours:{Lunes:{enabled:true,open:'09:00',close:'17:00'}},paymentRules:{bookingPayment:'full',methods:{stripe:true},stripeAvailable:true},settings:{locale:'es',timezone:'America/Puerto_Rico'},music:{autoplay:false,welcomeId:'a',tracks:[{id:'a',title:'Primera',audioUrl:'/qa-track.mp3',coverUrl:''},{id:'b',title:'Segunda',audioUrl:'/qa-track.mp3',coverUrl:''}]}}
const bare={...full,business:{name:'Nadie',category:'Music Artist',policies:{}},features:{services:true},catalog:[service(1,{requiresAppointment:false,imageUrl:''})],employees:[],hours:{},music:{autoplay:false,welcomeId:'',tracks:[]}}
const open=async(site,width,search='')=>{
 const context=await browser.newContext({viewport:{width,height:width<600?844:900},serviceWorkers:'block'}),page=await context.newPage(),errors=[];page.setDefaultTimeout(15000)
 page.on('pageerror',error=>errors.push(error.message));await context.addInitScript(mode=>{localStorage.setItem('webfactory-language','es');if(mode)localStorage.setItem('webfactory-theme-v3-site',mode)},qaMode)
 await page.route('**/qa-track.mp3',route=>route.fulfill({status:404,body:''}))
 await page.route('**/.netlify/functions/**',route=>{const name=new URL(route.request().url()).pathname.split('/').at(-1)
  return route.fulfill({json:name==='public-client-site'?{ok:true,site}:name==='booking-availability'?{ok:true,slots:[{start,end:start}]}:name==='booking-month-availability'?{ok:true,available:{[day]:1}}:{ok:true}})})
 await page.goto(origin+'/sites/'+site.slug+search);return {page,errors,close:()=>context.close()}
}
// QA_MODE=light|dark: every page as the visitor sees it after choosing that mode. QA_PART=1/2: half of the pages.
const qaMode=process.env.QA_MODE||'',[part,parts]=(process.env.QA_PART||'1/1').split('/').map(Number)
const wear=(site,look,more={})=>({...site,design:{...(qaMode?{custom:{mode:'auto'}}:{}),templateSlug:pageStyles.find(style=>style.id===look)?.templates[0]||'sonido-vivo-artist',style:'Modern',primary:'#171126',secondary:'#8d5cf6',...(look?{pageStyle:look}:{}),...more}})
const fits=async(page,where)=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=1,where+' does not scroll sideways')
const check=async(look,width)=>{
 const where=look+' '+width,{page,errors,close}=await open(wear(full,look),width)
 await page.locator('.ag-'+look+' .ag-cover h1').waitFor();if(qaMode)assert.equal(await page.locator('.template-site').getAttribute('data-mode'),qaMode,where+' opens in the chosen mode');await page.evaluate(()=>document.fonts.ready)
 const weak=[],readable=async(root,what)=>{for(const row of await page.evaluate(weakText,root))weak.push(what+': '+JSON.stringify(row))}
 assert.equal((await page.locator('.ag-cover h1').innerText()).replace(/\s+/g,' ').trim().toLowerCase(),'los hermanos de la costa')
 const names=await page.locator('.ag-copy h1 span').evaluateAll(nodes=>nodes.every(node=>{const box=node.getBoundingClientRect();return box.left>=-2&&box.right<=innerWidth+14}));assert.ok(names,where+' shows the whole name')
 assert.deepEqual(await page.evaluate(coveredName),[],where+' shows the whole name in front of everything')
 await fits(page,where);await readable('','page');await readable('.ag-facts','location and hours')
 assert.equal(await page.locator('.ag-facts a[href="tel:787-555-0100"]').count(),1)
 if(process.env.QA_SHOTS)await page.screenshot({path:`${process.env.QA_SHOTS}/live-${look}-${width}.png`})
 await readable('#contact','contact')
 if(isMusicStyle(look)){
  assert.equal(await page.locator('.ag-skip button').count(),2);assert.equal(await page.locator('.template-music').count(),0,'one player only')
  assert.match(await page.locator('.ag-song').innerText(),/Primera\s+Los Hermanos de la Costa/i)
 }else{
  assert.equal(await page.locator('.ag-player,.ag-cover audio').count(),0);assert.ok(await page.locator('.ts-picks button,.ts-board button').count()>=3,where+' shows real services')
  await page.locator('.ts-picks button,.ts-board button').nth(1).click();await page.locator('.cs-booking select').first().waitFor()
  assert.equal(await page.locator('.cs-booking select').first().inputValue(),'s2',where+' books the service that was tapped')
  await page.locator('.cs-modal>section>header button').click();await page.locator('.cs-modal').waitFor({state:'detached'})
 }
 await page.locator('.ag-actions [data-do=browse]').click();await page.locator('.template-catalog-modal').waitFor();await readable('.template-catalog-modal','catalog')
 await page.locator('.template-catalog-card .template-outline').first().click();await page.locator('.template-detail-modal').waitFor();await readable('.template-detail-modal','detail')
 await page.locator('.template-detail-actions .template-solid').click()
 const booking=page.locator('.cs-booking');await booking.waitFor();await booking.locator('.wf-month-day,input[type=date]').first().waitFor();await readable('.cs-modal','booking')
 await booking.getByRole('button',{name:'Fecha rápida'}).click();await booking.locator('input[type=date]').fill(day);await booking.locator('fieldset button').first().click();await readable('.cs-modal','chosen time')
 if(process.env.QA_SHOTS)await page.screenshot({path:`${process.env.QA_SHOTS}/live-${look}-${width}-booking.png`})
 await booking.locator('.cs-primary').last().click();await page.locator('.wf-universal-checkout').waitFor();await readable('.wf-universal-checkout','checkout')
 if(process.env.QA_SHOTS)await page.screenshot({path:`${process.env.QA_SHOTS}/live-${look}-${width}-checkout.png`})
 assert.deepEqual(weak,[],where+' every word is easy to read');assert.deepEqual(errors,[],where);await close()
}
try{
 const widths=(process.env.QA_WIDTHS||'390,1440').split(',').map(Number),jobs=widths.flatMap(width=>pageStyles.map(style=>()=>check(style.id,width).catch(error=>{error.stack=style.id+' '+width+': '+error.stack;throw error})))
 jobs.push(async()=>{for(const look of ['electronica','covers','trap','poste','fonda','costa','autor','agua','hogar','platino','perla','marmol','gala','neo','linea','fresco','flujo','rocio','esmalte','mirada','oro','lumen','blower','tinte','rizos','seda','geometra','loto','piedras','brisa','onsen','pulso','bloque','plano','grua','travertino','modulo','aguacero','sellado','teja','cobre','dron','bombilla','breaker','chispa','candelabro','domo','espuma','esponja','mudanza','lino','nitido','cesped','poda','hojas','cipres','sendero','rodillos','brillo','canon','charol','tunel','tuerca','freno','tablero','faro','bateria','golpe','spray','piezas','laca','escaner','cubos','album','familia','serenata','rutina','percha','caja','toldo','joya','giro','grafica','sello','paraguas','balanza','puntos','llave','rotulo','maleta','porton','torre','mecha','torno','brocha','marco','riso','coctelera','barra','coco','salon','hielo','caldero','plato','brasa','campana','puestos','papel','taco','pincho','marquesina','ruta','flash','trazo','ola','relicario','calco','discos','asalto','cinta','sauna','carril','lazo','correa','gatera','corona','huella','instante','carrete','ciclorama','paspartu','diafragma','sobre','vals','globos','velo','pista','hogaza','bizcocho','dona','estuche','tostada','abaco','compas','bocadillo','ateneo','repaso']){
  const {page,errors,close}=await open(wear(bare,look),390);await page.locator('.ag-cover h1').waitFor();await fits(page,'bare '+look)
  assert.equal(await page.locator('.ag-player,.ag-cover audio,.ag-facts>div,[data-do=book]').count(),0,'no empty player, hours or booking');assert.deepEqual(await page.evaluate(weakText,''),[]);assert.deepEqual(errors,[]);await close()
 }})
 // Restaurants: the cover opens the real dish with its extras, and the QR of a table asks for the order.
 for(const look of ['fonda','costa','autor','perla','fresco'])jobs.push(async()=>{
  const dish=(n,more={})=>({id:'d'+n,type:'product',active:true,name:'Plato '+n,nameEs:'Plato '+n,nameEn:'Dish '+n,description:'De la casa.',price:10+n,inventory:null,imageUrl:`/template-images/${[27556985,29450677,27556972][n-1]}.jpg`,...more})
  const extras=[{id:'side',nameEs:'Acompañante',nameEn:'Side',min:1,max:1,options:[{id:'rice',nameEs:'Arroz',nameEn:'Rice',price:0},{id:'fries',nameEs:'Papas',nameEn:'Fries',price:2}]}]
  const diner={...full,features:{...full.features,products:true,bookings:false},catalog:[dish(1,{modifiers:extras}),dish(2),dish(3,{inventory:0})],employees:[],music:undefined,settings:{...full.settings,tables:{enabled:true,count:12}}}
  const {page,errors,close}=await open(wear(diner,look),390,'?mesa=5'),readable=async root=>assert.deepEqual(await page.evaluate(weakText,root),[],look+' at a table: '+root)
  await page.locator('.ag-'+look+' .cs-table-banner').waitFor();await fits(page,look+' at a table');await readable('')
  assert.match(await page.locator('.cs-table-banner').innerText(),/Mesa 5/);assert.equal(await page.locator('.ag-main').innerText(),'Pedir a la Mesa 5');assert.equal(await page.locator('[data-do=book]').count(),0)
  await page.locator('.ts-picks button,.ts-board button').first().click();const detail=page.locator('.template-detail-modal');await detail.waitFor()
  assert.ok(await detail.locator('.template-detail-actions .template-solid').isDisabled(),'the side has to be chosen first');await readable('.template-detail-modal')
  await detail.locator('[data-modifier-toggle]').click();await detail.getByText('Papas').click();await readable('.template-detail-modal');await detail.locator('.template-detail-actions .template-solid').click()
  await page.locator('.wf-universal-checkout').waitFor();await readable('.wf-universal-checkout')
  assert.equal(await page.locator('select[name=table]').inputValue(),'5');assert.match(await page.locator('.wf-universal-checkout').innerText(),/Papas/)
  if(process.env.QA_SHOTS){await page.waitForTimeout(700);await page.screenshot({path:`${process.env.QA_SHOTS}/live-${look}-table.png`})}
  assert.deepEqual(errors,[]);await close()
 })
 jobs.push(async()=>{const {page,close}=await open(wear(full,''),390);await page.locator('.template-hero h1').waitFor();await page.locator('.template-music').waitFor();assert.equal(await page.locator('.ag').count(),0,'a page already published keeps its design');await close()})
 jobs.push(async()=>{const {page,close}=await open(wear(full,'rock',{secondary:'#1f7a4d',templateOverrides:['secondary']}),390);await page.locator('.ag-main').waitFor()
  assert.equal(await page.locator('.ag-main').evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(31, 122, 77)','the owner can choose the button colour');assert.deepEqual(await page.evaluate(weakText,''),[]);await close()})
 if(!isWebkit)jobs.push(async()=>{
  const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(20000)
  await context.addInitScript(()=>localStorage.setItem('webfactory-language','es'));await page.route('**/.netlify/functions/**',route=>route.fulfill({json:{ok:true}}));await page.route('**/api/**',route=>route.fulfill({json:{ok:true}}))
  await page.goto(origin+'/builder?template=sonido-vivo-artist&estilo=rock')
  const look=page.locator('.factory-template-look select');await look.waitFor();assert.equal(await look.inputValue(),'rock','the style of the gallery arrives')
  const site=page.frameLocator('.wf-template-preview-frame');await site.locator('.ag-rock .ag-cover').waitFor()
  await look.selectOption('pop');await site.locator('.ag-pop .ag-cover').waitFor()
  assert.equal(await site.locator('.ag-pop').evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(255, 174, 214)','the preview has the colours of the style')
  if(process.env.QA_SHOTS)await page.screenshot({path:process.env.QA_SHOTS+'/builder-look.png'});await context.close()
 })
 if(parts>1)jobs.splice(0,jobs.length,...jobs.filter((_,at)=>at%parts===part-1))
 // A fresh browser every 30 pages: one WebKit process does not last through the whole list on the CI machine.
 while(jobs.length){
  const batch=jobs.splice(0,30)
  await Promise.all(Array.from({length:isWebkit?2:4},async()=>{for(let job;(job=batch.shift());)await job()}))
  if(jobs.length){await browser.close();browser=await launch()}
 }
 console.log('Published page styles smoke passed')
}finally{await browser.close();await server.close()}
