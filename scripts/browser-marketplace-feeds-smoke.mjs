import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createServer} from 'vite'
import {chromium} from 'playwright'

// Offers and Businesses as one-per-screen feeds, the full-screen reader and the Explore page. Fixtures only; never contacts live endpoints.
const port=Number(process.env.QA_PORT||5264),shots=process.env.QA_SHOTS,origin='http://127.0.0.1:'+port
const now=Date.parse('2026-12-30T16:00:00Z') // Wednesday noon in Puerto Rico
const clip=await readFile(new URL('./qa-feed-video.webm',import.meta.url))
const picture=(label,color,w=800,h=1000)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" y2="1"><stop stop-color="${color}"/><stop offset="1" stop-color="#0b1a40"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="50%" cy="38%" r="190" fill="#ffffff33"/><text x="50%" y="40%" fill="#fff" font-size="90" text-anchor="middle" font-family="sans-serif">${label}</text></svg>`
const pictures={'uno.svg':picture('Uno','#d8374a'),'dos.svg':picture('Dos','#1f9d8b'),'tres.svg':picture('Tres','#2f6fdc'),'ancha.svg':picture('Ancha','#ee7637',1600,700)}
const image=name=>'/qa-media/'+name
// Served in ranges like the real host; without them a browser cannot jump inside the video.
const sendClip=route=>{const [,from,to]=/bytes=(\d+)-(\d*)/.exec(route.request().headers().range||'')||[],start=Number(from||0),end=to?Math.min(Number(to),clip.length-1):clip.length-1;return route.fulfill({status:from?206:200,body:clip.subarray(start,end+1),contentType:'video/webm',headers:{'accept-ranges':'bytes',...(from?{'content-range':`bytes ${start}-${end}/${clip.length}`}:{})}})}
const service=(id,nameEs,nameEn,price,photo,type='service')=>({id,name:nameEn,nameEn,nameEs,price,type,imageUrl:photo?image(photo):'',requiresAppointment:type==='service'})
const hours=Object.fromEntries(['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map(d=>[d,{enabled:true,open:'10:00',close:'19:00'}]))
const business=(slug,name,category,municipality,services,extra={})=>({slug,name,nameEn:name,nameEs:name,category,categoryLabel:'QA',description:'QA description long enough to need the More button on a small phone screen.',descriptionEn:'QA description long enough to need the More button on a small phone screen.',descriptionEs:'Descripción de prueba con largo suficiente para necesitar el botón Más en un celular pequeño.',municipalities:[municipality],serviceMode:'local',serviceMunicipalities:[],locations:[{id:slug+'-1',municipalities:[municipality],name,address:'',mapsUrl:'',hours}],heroUrl:'',logoUrl:'',galleryUrls:[],services,...extra})
const entries=[
 business('fixture-a','Barbería Ficticia','barberias','Camuy',[service('corte','Corte regular','Regular cut',25,'uno.svg'),service('barba','Corte y barba','Cut and beard',30.5,'dos.svg'),service('nino','Corte de niño','Kids cut',20,'tres.svg')]),
 business('fixture-b','Tienda Ficticia con un Nombre Bastante Largo','tiendas','Ponce',[service('taza','Taza','Mug',12,'ancha.svg','product')]),
 business('fixture-c','Taller Ficticio','talleres','Arecibo',[])
]
const ads=[{id:'ad-video',brand:'Barbería Ficticia',business:entries[0],title:'Video ficticio',body:'Texto ficticio de la oferta con largo suficiente para que el botón Más haga falta en un celular.',endsAt:now+9e8,cta:'book',media:[{type:'video/webm',url:image('clip.webm')},{type:'image/svg+xml',url:image('dos.svg')}]}]
const offers=[{business:entries[1].name,slug:'fixture-b',itemId:'taza',title:'Taza en especial',name:'Taza',price:9,terms:'Hasta agotar.',end:now+9e8,image:image('ancha.svg'),book:false,buy:true,municipalities:['Ponce'],category:'tiendas'}]
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
let browser
try{
 browser=await chromium.launch({args:['--no-sandbox'],...(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH}:{})})
 const only=process.env.QA_WIDTHS?.split(',').map(Number)
 const cases=[[320,568,'en','light'],[390,844,'es','dark'],[844,390,'es','light'],[820,1180,'en','dark'],[1440,900,'es','light']].filter(([w])=>!only||only.includes(w))
 assert(cases.length,'QA_WIDTHS matches at least one case')
 for(const [width,height,lang,theme] of cases){
  const es=lang==='es',t=(sp,en)=>es?sp:en,phone=width<768,errors=[],posts=[]
  const context=await browser.newContext({viewport:{width,height},hasTouch:width<1000,isMobile:width<1000,serviceWorkers:'block',timezoneId:theme==='light'?'America/Puerto_Rico':'Etc/GMT-10'})
  const page=await context.newPage();page.setDefaultTimeout(15000)
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()!=='GET')posts.push(r.postData()||'')})
  await page.clock.setFixedTime(new Date(now))
  await context.addInitScript(l=>localStorage.setItem('webfactory-language',l),lang)
  await page.route('**/qa-media/**',r=>{const name=new URL(r.request().url()).pathname.split('/').at(-1);return name==='clip.webm'?sendClip(r):r.fulfill({body:pictures[name],contentType:'image/svg+xml'})})
  await page.route('**/.netlify/functions/**',r=>{const url=r.request().url();return r.fulfill({json:{ok:true,...(url.includes('-directory')?{entries,truncated:false}:url.includes('-ads?')?{ads}:url.includes('-promotions')?{offers}:{user:null})}})})
  const shot=async name=>{if(shots)await page.screenshot({path:`${shots}/feeds-${width}-${lang}-${theme}-${name}.png`})}
  const settle=()=>page.waitForTimeout(350)
  const noOverflow=async where=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'No sideways scroll: '+where)
  const main=page.locator('#marketplace-content'),nav=page.locator('.mk-bottom-nav')
  const go=async route=>{if(phone)await nav.locator(`a[href="#${route}"]`).click();else await page.locator(`.mk-explore-tabs a[href="#${route}"]`).click()}
  // Every control of the publication on screen is whole and inside the feed area, so nothing hides behind the bar.
  const inside=async post=>{const box=await main.boundingBox();for(const control of await post.locator('footer>a,.mp-actions>button,header a').all()){const b=await control.boundingBox();assert(b&&b.height>=44&&b.y>=box.y-1&&b.y+b.height<=box.y+box.height+1&&b.x>=-1&&b.x+b.width<=width+1,'Control inside the feed '+JSON.stringify({b,box,width}))}}
  const tapPhoto=async post=>{const b=await post.locator('.mp-visual').boundingBox();const x=b.x+b.width/2,y=b.y+b.height*.25;if(width<1000)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y)}

  // ── Explore ──
  await page.goto(origin+'/#explorar',{waitUntil:'domcontentloaded'})
  const cards=page.locator('.wf-explore-card');await cards.nth(3).waitFor()
  assert.equal(await page.locator('html').getAttribute('data-wf-theme'),theme)
  assert.equal(await page.locator('.mk-results-row>p').innerText(),t('4 resultados','4 results'))
  assert.equal(await page.locator('.mk-explore-scene .cf').count(),1);assert.equal(await nav.isVisible(),phone)
  await noOverflow('explore');await settle();if(shots)await page.waitForTimeout(2000);await shot('explorar')
  if(phone){
   await page.evaluate(()=>scrollTo(0,500));await settle()
   const search=await page.locator('.mk-discovery-form').boundingBox();assert(search.y>=0&&search.y<60,'The search stays while the list scrolls '+search.y);await shot('explorar-abajo')
   assert.equal(await nav.evaluate(e=>Math.round(e.getBoundingClientRect().bottom)),height)
  }
  // One search bar: categories as storefronts, service modes and town are inside Filters and nowhere else.
  const windows=page.locator('.mk-filter-panel .mk-vitrinas button'),filters=page.locator('.mk-more-filters>summary');assert.equal(await windows.count(),8);assert.equal(await page.locator('.mk-vitrinas').count(),1);assert.equal(await windows.first().isVisible(),false)
  assert.equal(await page.locator('.wf-service-modes').isVisible(),false)
  await filters.click();await windows.nth(7).waitFor();await settle()
  {const panel=await page.locator('.mk-filter-panel').boundingBox(),bar=phone?(await nav.boundingBox()).y:height;assert(panel.y>=0&&panel.x>=0&&panel.x+panel.width<=width+1&&panel.y+panel.height<=bar+1,'Filters fit above the bar '+JSON.stringify(panel))}
  for(const control of await page.locator('.mk-filter-panel :is(button,select)').all())assert((await control.boundingBox()).height>=44)
  await noOverflow('explore filters');await shot('explorar-filtros')
  await page.locator('.wf-service-modes button').nth(3).click();await page.waitForFunction(()=>!document.querySelector('.wf-explore-card'));assert.equal(await page.locator('.mk-more-filters').getAttribute('data-active-filter'),'true')
  await page.locator('.wf-service-modes button').first().click();await cards.nth(3).waitFor()
  await windows.nth(3).click();await page.waitForFunction(()=>new URLSearchParams(location.search).get('categoria')==='tiendas')
  await page.waitForFunction(()=>document.querySelectorAll('.wf-explore-card').length===1);assert.equal(await windows.nth(3).getAttribute('aria-pressed'),'true')
  await windows.nth(3).click();await cards.nth(3).waitFor();await page.keyboard.press('Escape');assert.equal(await windows.first().isVisible(),false)

  // ── Businesses: one per screen ──
  await go('feed-negocios');const reels=page.locator('.mk-reel');await reels.nth(2).waitFor();await settle()
  const area=await main.boundingBox();assert.equal(await nav.isVisible(),phone,'The bar stays visible in the feed')
  for(const reel of await reels.all()){const b=await reel.boundingBox();assert(Math.abs(b.height-area.height)<2,'A publication fills the screen')}
  const order=await reels.evaluateAll(list=>list.map(e=>e.id));const reel=slug=>page.locator('#post-'+slug)
  const show=async slug=>{await reel(slug).evaluate(e=>e.scrollIntoView({block:'start',behavior:'instant'}));await settle()}
  await show('fixture-a');await inside(reel('fixture-a'));await noOverflow('businesses');await shot('negocios')
  const first=reel('fixture-a')
  assert.equal(await first.locator('h3').innerText(),t('Corte regular','Regular cut'));assert.equal(await first.locator('.mk-reel-price').innerText(),'$25')
  if(height>500)assert.match(await first.locator('.mp-copy').innerText(),es?/Abierto hasta las 7:00/:/Open until 7:00/)
  // The text and the button follow the picture.
  await first.locator('.mp-carousel-tools button').last().evaluate(b=>b.click())
  await page.waitForFunction(name=>document.querySelector('#post-fixture-a h3').textContent===name,t('Corte y barba','Cut and beard'))
  assert.equal(await first.locator('.mk-reel-price').innerText(),'$30.50');assert.match(await first.locator('footer a').getAttribute('href'),/\/sites\/fixture-a\?item=barba/)
  await show('fixture-b');await inside(reel('fixture-b'));assert.equal(await reel('fixture-b').locator('footer a').innerText(),t('Ver producto','View product'))
  await show('fixture-c');await inside(reel('fixture-c'));assert.equal(await reel('fixture-c').locator('.mp-expand').count(),0,'Nothing to enlarge without a photo')
  // Tap: full screen without the bar; the arrow returns to the same publication.
  await show('fixture-a');await tapPhoto(first)
  const full=page.locator('.mp-reader:modal');await full.waitFor();await settle()
  assert.equal(await full.evaluate(e=>e===document.activeElement&&getComputedStyle(e).outlineStyle==='none'),true,'No box around the business name')
  const box=await first.boundingBox();assert(Math.abs(box.width-width)<2&&Math.abs(box.height-height)<2,'The publication covers the whole screen '+JSON.stringify(box))
  assert.equal(await page.evaluate(()=>Boolean(document.elementFromPoint(innerWidth/2,innerHeight-8)?.closest('.mk-bottom-nav'))),false,'The bar is not on top of the full screen')
  const back=full.getByRole('button',{name:t('Volver al feed','Back to feed')});const arrow=await back.boundingBox();assert(arrow.width>=44&&arrow.height>=44&&arrow.x<40&&arrow.y<60)
  assert.equal(await first.locator('.mp-slide[data-active] img').evaluate(e=>getComputedStyle(e).objectFit),'contain','Full screen shows the whole photo')
  assert.equal(await first.evaluate(e=>getComputedStyle(e).scrollSnapStop),'always','A quick swipe stops at the next publication')
  await shot('negocios-completa')
  await back.click();await full.waitFor({state:'detached'});await settle()
  const near=async slug=>{const a=await main.boundingBox(),b=await reel(slug).boundingBox();assert(Math.abs(a.y-b.y)<2,'Back on the same publication '+slug)}
  await near('fixture-a');assert.equal(await first.locator('h3').innerText(),t('Corte y barba','Cut and beard'),'and on the same picture')
  // The phone's own back gesture and Escape close it too, without leaving the feed.
  await show('fixture-b');await tapPhoto(reel('fixture-b'));await full.waitFor();await page.goBack();await full.waitFor({state:'detached'});await settle();assert.equal(new URL(page.url()).hash,'#feed-negocios');await near('fixture-b')
  // Leaving before the full screen has settled still returns to the publication that was opened.
  const last=order.at(-1)==='post-fixture-c'?order.at(-2).slice(5):order.at(-1).slice(5);await show(last)
  await reel(last).locator('.mp-expand').evaluate(b=>{b.click();history.back()});await page.waitForFunction(()=>!history.state?.wfReader);await full.waitFor({state:'detached'});await settle();await near(last);await show('fixture-b')
  await reel('fixture-b').locator('.mp-expand').focus();await page.keyboard.press('Enter');await full.waitFor();await page.keyboard.press('Escape');await full.waitFor({state:'detached'})
  // Last stop.
  const end=page.locator('.mk-feed-end:visible');await end.evaluate(e=>e.scrollIntoView({block:'start',behavior:'instant'}));await settle();if(shots)await page.waitForTimeout(2000)
  await end.locator(`a[href="#feed-ofertas"]`).waitFor();await noOverflow('end');await shot('final')

  // ── Offers: video ──
  await go('feed-ofertas');const video=page.locator('#post-p-ad-video video');await video.waitFor()
  await page.locator('#post-p-ad-video').evaluate(e=>e.scrollIntoView({block:'start',behavior:'instant'}))
  const state=()=>video.evaluate(v=>({paused:v.paused,muted:v.muted,time:v.currentTime}))
  await page.waitForFunction(()=>{const v=document.querySelector('#post-p-ad-video video');return !v.paused&&v.currentTime>.3})
  assert.equal((await state()).muted,true,'The feed plays without sound');const promo=page.locator('#post-p-ad-video');await inside(promo);await noOverflow('offers');await shot('ofertas')
  await tapPhoto(promo);await full.waitFor();await page.waitForFunction(()=>{const v=document.querySelector('#post-p-ad-video video');return !v.paused&&!v.muted})
  assert((await state()).time>.3,'The video goes on from the same second');await shot('ofertas-completa')
  await page.waitForTimeout(400);await tapPhoto(promo);await page.waitForFunction(()=>document.querySelector('#post-p-ad-video video').paused)
  // Paused, the 10-second buttons are in reach on a phone too.
  for(const name of ['.mp-seek-forward','.mp-seek-back']){
   const button=promo.locator(name),b=await button.boundingBox();assert(b.width>=44&&b.height>=44);assert.equal(await button.evaluate(e=>getComputedStyle(e).opacity),'1')
   await button.click();await page.waitForFunction(([s])=>{const v=document.querySelector('#post-p-ad-video video');return s==='.mp-seek-back'?v.currentTime<.1:v.currentTime>=Math.min(10,v.duration-.1)},[name])
  }
  await shot('ofertas-pausa')
  await page.waitForTimeout(400);await tapPhoto(promo);await page.waitForFunction(()=>!document.querySelector('#post-p-ad-video video').paused)
  await promo.getByRole('button',{name:t('Más','More'),exact:true}).click();await promo.getByRole('button',{name:t('Cerrar descripción','Close description')}).waitFor();await shot('ofertas-texto')
  await page.keyboard.press('Escape');await promo.getByRole('button',{name:t('Más','More'),exact:true}).waitFor()
  await back.click();await full.waitFor({state:'detached'});await page.waitForFunction(()=>document.querySelector('#post-p-ad-video video').muted)
  await page.locator('.mk-feed-end:visible').evaluate(e=>e.scrollIntoView({block:'start',behavior:'instant'}));await page.waitForFunction(()=>document.querySelector('#post-p-ad-video video').paused)
  // Search inside the feed keeps the person there; the end offers to clear it.
  await page.locator('input[name=q],.mk-discovery-form input[type=search]').first().fill('nada parecido');await page.locator('.mk-search-button').click()
  const none=page.locator('.mk-feed-end[data-empty]');await none.waitFor();assert.equal(new URL(page.url()).hash,'#feed-ofertas');await shot('sin-resultados')
  await none.getByRole('button',{name:t('Quitar filtros','Clear filters')}).click();await promo.waitFor()
  await page.locator('.mk-more-filters>summary').click();const panel=await page.locator('.mk-filter-panel').boundingBox();assert(panel.x>=0&&panel.x+panel.width<=width+1&&panel.y+panel.height<=height+1,'Filters fit the screen');await shot('filtros')
  await page.locator('.mk-filter-panel [data-category=tiendas]').click();await promo.waitFor({state:'detached'});assert.equal(await page.locator('.mk-more-filters').getAttribute('data-active-filter'),'true')
  assert.deepEqual(errors,[]);assert.equal(posts.some(body=>/like_promotion|save_promotion|follow/.test(body)),false);assert(order.length===3)
  await context.close();console.log('PASS feeds, full screen, video, back and explore',width,lang,theme)
 }
 // Reduced motion: nothing starts by itself.
 const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'}),page=await context.newPage()
 await page.route('**/qa-media/**',r=>r.fulfill({body:clip,contentType:'video/webm'}));await page.route('**/.netlify/functions/**',r=>{const url=r.request().url();return r.fulfill({json:{ok:true,...(url.includes('-directory')?{entries,truncated:false}:url.includes('-ads?')?{ads:ads.map(a=>({...a,endsAt:Date.now()+9e8}))}:url.includes('-promotions')?{offers:[]}:{user:null})}})})
 await page.goto(origin+'/#feed-ofertas');await page.locator('#post-p-ad-video video').waitFor();await page.waitForTimeout(900);assert.equal(await page.locator('#post-p-ad-video video').evaluate(v=>v.paused),true);await context.close()
 console.log('PASS reduced motion')
}finally{await browser?.close();await server.close()}
