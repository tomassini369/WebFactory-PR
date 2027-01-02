// Light and dark on business pages: what the visitor chooses, what the owner chooses, and colours that are hard to read.
import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {contrast} from '../shared/page-custom.mjs'
import {toTone} from '../shared/page-theme.mjs'
import {weakText} from './qa-readable-text.mjs'
const base=process.env.QA_BASE||'http://127.0.0.1:5444',widths=(process.env.QA_WIDTHS||'390,820,1440').split(',').map(Number),isWebkit=process.env.QA_ENGINE==='webkit'
const browser=await(isWebkit?webkit:chromium).launch()
const item=(n,more={})=>({id:'s'+n,type:'service',active:true,name:'Servicio '+n,nameEs:'Servicio '+n,nameEn:'Service '+n,description:'Descripción de muestra.',price:20*n,inventory:null,requiresAppointment:true,duration:45,imageUrl:`/template-images/${[7971862,2364381,16214138][n-1]}.jpg`,...more})
const business=(templateSlug,pageStyle,design={},more={})=>({siteId:'qa-'+templateSlug,slug:'qa-'+templateSlug,servicePlan:{billingModel:'complimentary'},business:{name:'Casa de Muestra',category:'Barber',headline:'Negocio ficticio',description:'Negocio ficticio para pruebas.',address:'Calle de Muestra 12',phone:'787-555-0100',email:'qa@example.invalid',policies:{privacy:'Muestra',terms:'Muestra',refund:'Muestra'}},
 features:{services:true,products:true,bookings:true,cart:true,maps:true,calls:true,form:true},catalog:[item(1),item(2),item(3,{type:'product',requiresAppointment:false})],employees:[{id:'e1',name:'Alex Muestra',role:'Equipo',serviceIds:['s1','s2'],locationIds:[]}],hours:{Lunes:{enabled:true,open:'09:00',close:'17:00'}},paymentRules:{bookingPayment:'full',methods:{stripe:true},stripeAvailable:true},settings:{locale:'es',timezone:'America/Puerto_Rico'},
 design:{templateSlug,style:'Modern',primary:'#123456',secondary:'#285fa6',...(pageStyle?{pageStyle}:{}),custom:{mode:'auto'},...design},...more})
const visit=async(width,{scheme,scale=1}={})=>{
 const sites=new Map(),context=await browser.newContext({viewport:{width,height:900},deviceScaleFactor:scale,colorScheme:scheme,serviceWorkers:'block'}),page=await context.newPage(),errors=[];page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message))
 await context.addInitScript(()=>{localStorage.setItem('webfactory-language','es');const seen=window.__modes=[];new MutationObserver(()=>{const node=document.querySelector('.template-site[data-mode]');if(node&&seen.at(-1)!==node.dataset.mode)seen.push(node.dataset.mode)}).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['data-mode']})})
 await page.route(/\/(\.netlify\/functions|api)\//,route=>{const slug=new URL(route.request().url()).searchParams.get('slug');return route.fulfill({json:sites.has(slug)?{ok:true,site:sites.get(slug)}:{ok:true,user:null}})})
 return {page,errors,go:async site=>{sites.set(site.slug,site);await page.goto(base+'/sites/'+site.slug);await page.locator('.template-site h1').first().waitFor()},close:()=>context.close()}
}
const look=page=>page.locator('.template-site').evaluate(node=>{const style=getComputedStyle(node);return {mode:node.dataset.mode,turned:node.dataset.turned,ground:style.getPropertyValue('--page-ground').trim(),text:style.getPropertyValue('--page-text').trim(),accent:style.getPropertyValue('--page-accent').trim(),on:style.getPropertyValue('--page-on-accent').trim(),control:style.getPropertyValue('--page-control').trim(),focus:style.getPropertyValue('--page-focus').trim(),edge:style.getPropertyValue('--page-accent-edge').trim()}})
const sameHue=(a,b)=>{const [x,y]=[toTone(a),toTone(b)];return x.c<.03||Math.abs(Math.atan2(Math.sin(x.h-y.h),Math.cos(x.h-y.h)))<.12}
// Words printed on a photo have a dark veil under them that a flat reading cannot see.
const weak=async(page,style)=>(await page.evaluate(weakText,style?'':'.template-site>main')).filter(row=>style||!/^(card|side-card|meta)-/.test(row.in))
const jobs=[]
// 1. The visitor changes it in the page's menu, and it stays, also in another business, without one showing the colours of the other.
for(const width of widths)for(const [slug,style] of [['northline-barber','navaja'],['mesa-viva','fonda'],['luna-market','percha'],['northline-barber','']])jobs.push([`${style||'clásico'} ${width}`,async()=>{
 const {page,errors,go,close}=await visit(width),site=business(slug,style);await go(site);const natural=await look(page);assert.ok(natural.mode);assert.equal(natural.turned,undefined,'opens as the style was drawn')
 const other=natural.mode==='light'?'dark':'light'
 await page.locator('.wf-public-menu-trigger,.wf-storefront-header button[aria-haspopup],.wf-storefront-header button[aria-expanded]').last().click()
 const change=page.getByRole('switch',{name:'Modo oscuro'}).first();assert.equal(await change.isChecked(),natural.mode==='dark','the control tells the mode of this page');await change.evaluate(node=>node.click());await page.keyboard.press('Escape')
 await page.locator('.template-site[data-mode='+other+']').waitFor();const turned=await look(page);assert.notEqual(turned.ground,natural.ground);assert.ok(sameHue(turned.accent,natural.accent),'the brand colour is the same in both')
 assert.deepEqual(await weak(page,style),[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=1)
 if(process.env.QA_SHOTS)await page.screenshot({path:`${process.env.QA_SHOTS}/${slug}-${style||'clasico'}-${other}-${width}.png`})
 await page.reload();await page.locator('.template-site[data-mode='+other+']').waitFor();await page.waitForTimeout(150);assert.deepEqual(await page.evaluate(()=>window.__modes),[other],'no flash of the other mode while it loads')
 const next=business('aura-beauty','seda',{primary:'#f4ece6',secondary:'#1f7a4d',templateOverrides:['secondary']});await go(next);const second=await look(page);assert.equal(second.mode,other);assert.equal(second.accent,'#1f7a4d','each business has its own colours');assert.notDeepEqual({...second,mode:''},{...turned,mode:''})
 assert.deepEqual(errors,[]);await close()
}])
// 2. Difficult accents, no logo, an invalid colour, and a page saved before this existed.
for(const mode of ['light','dark'])for(const [name,color] of [['blanco','#ffffff'],['negro','#000000'],['amarillo claro','#fff6a8'],['gris','#808080']])for(const style of ['navaja',''])jobs.push([`${name} ${mode} ${style||'clásico'}`,async()=>{
 const {page,errors,go,close}=await visit(390);await go(business('northline-barber',style,{secondary:color,templateOverrides:['secondary'],custom:{mode}}));const seen=await look(page)
 assert.equal(seen.mode,mode,'the owner fixed it');assert.ok(contrast(seen.on,seen.accent)>=4.5,'button words '+seen.on+' on '+seen.accent);assert.ok(contrast(seen.edge,seen.ground)>=3,'the button can be told from the page');for(const key of ['control','focus'])assert.ok(contrast(seen[key],seen.ground)>=3,key)
 assert.deepEqual(await weak(page,style),[]);assert.deepEqual(errors,[]);await close()
}])
jobs.push(['color inválido y borrador viejo',async()=>{
 const {page,go,close}=await visit(390,{scheme:'dark'});await go(business('northline-barber','navaja',{secondary:'red;background:url(x)',templateOverrides:['secondary']}));assert.match((await look(page)).accent,/^#[a-f\d]{6}$/,'only a real colour is used')
 await go(business('northline-barber','navaja',{custom:undefined}));assert.equal(await page.locator('.template-site').getAttribute('data-mode'),null,'a page saved before keeps its look');assert.equal(await page.locator('.template-site').evaluate(node=>node.style.getPropertyValue('--page-ground')),'');await close()
}])
// 3. Keyboard and 200% zoom.
jobs.push(['teclado y zoom',async()=>{
 const {page,go,close}=await visit(640,{scale:2});await go(business('northline-barber','navaja',{custom:{mode:'light'}}))
 if(!isWebkit){for(let i=0;i<6;i++){await page.keyboard.press('Tab');const ring=await page.evaluate(()=>{const node=document.activeElement,style=getComputedStyle(node);return node===document.body?null:[style.outlineStyle,parseFloat(style.outlineWidth)]});if(ring)assert.ok(ring[0]!=='none'&&ring[1]>=2,'focus can be seen')}}
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=1,'200% zoom');await close()
}])
// 4. Factory AI: three controls, both previews, undo and restore. The preview is the same render as the page.
jobs.push(['Factory AI',async()=>{
 const {page,errors,close}=await visit(1440);await page.goto(base+'/builder?template=northline-barber&estilo=navaja');const panel=page.locator('.factory-colors');await panel.locator('summary').click()
 const frame=page.frameLocator('.wf-template-preview-frame'),site=frame.locator('.template-site');await site.waitFor();assert.equal(await panel.locator('.page-mode select').inputValue(),'auto','new pages have both')
 await panel.locator('input[type=text]').nth(2).fill('#0f7b5f');await page.waitForFunction(()=>document.querySelector('.wf-template-preview-frame').contentDocument.querySelector('.template-site').style.getPropertyValue('--template-accent')==='#0f7b5f')
 const text=await site.evaluate(node=>node.style.getPropertyValue('--page-accent'));assert.equal(text,'#0f7b5f')
 for(const [name,mode] of [['Claro','light'],['Oscuro','dark']]){await panel.getByRole('button',{name,exact:true}).click();await frame.locator('.template-site[data-mode='+mode+']').waitFor();if(process.env.QA_SHOTS)await page.screenshot({path:`${process.env.QA_SHOTS}/factory-${mode}.png`})}
 await page.getByRole('button',{name:/^Deshacer/}).first().click();await page.waitForFunction(()=>document.querySelector('.wf-template-preview-frame').contentDocument.querySelector('.template-site').style.getPropertyValue('--template-accent')!=='#0f7b5f')
 await panel.locator('input[type=text]').nth(0).fill('#f2e8d8');await panel.getByRole('button',{name:'Restaurar colores'}).click();assert.equal(await panel.getByRole('button',{name:'Restaurar colores'}).isDisabled(),true)
 assert.deepEqual(errors,[]);await close()
}])
let bad=0
try{await Promise.all(Array.from({length:isWebkit?2:4},async()=>{for(let job;(job=jobs.shift());)await job[1]().then(()=>console.log('ok',job[0]),error=>{bad++;console.log('FAIL',job[0],String(error.message||error).slice(0,700))})}));assert.equal(bad,0,bad+' failed');console.log('PASS page theme')}finally{await browser.close()}
