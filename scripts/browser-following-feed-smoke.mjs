import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'

// The feed of followed businesses: signed out, nobody followed, its order, unfollowing there and the way in. Fixtures only.
const port=Number(process.env.QA_PORT||5266),shots=process.env.QA_SHOTS,origin='http://127.0.0.1:'+port
const now=Date.parse('2026-12-30T16:00:00Z'),day=864e5
const picture=color=>`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"><rect width="100%" height="100%" fill="${color}"/><circle cx="50%" cy="38%" r="190" fill="#ffffff33"/></svg>`
const colors={'a.svg':'#d8374a','b.svg':'#1f9d8b','c.svg':'#2f6fdc'},image=name=>'/qa-media/'+name
const business=(slug,name,photo)=>({slug,name,nameEn:name,nameEs:name,category:'tiendas',categoryLabel:'QA',description:'QA',descriptionEn:'QA',descriptionEs:'QA',municipalities:['Ponce'],serviceMode:'local',serviceMunicipalities:[],locations:[],heroUrl:'',logoUrl:'',galleryUrls:[],services:[{id:'uno',name:'Item',nameEn:'Item',nameEs:'Artículo',price:10,type:'product',imageUrl:image(photo)}]})
const entries=[business('fixture-a','Negocio Uno','a.svg'),business('fixture-b','Negocio Dos','b.svg'),business('fixture-c','Negocio Tres','c.svg')]
const offer=(slug,title,start,photo)=>({business:entries.find(b=>b.slug===slug).name,slug,itemId:'uno',title,name:'Item',price:9,terms:'Hasta agotar.',start,end:now+30*day,image:image(photo),book:false,buy:true,municipalities:['Ponce'],category:'tiendas'})
const offers=[offer('fixture-a','Oferta vieja',now-9*day,'a.svg'),offer('fixture-b','Oferta nueva',now-day,'b.svg'),offer('fixture-c','Oferta ajena',now-2*day,'c.svg')]
const ads=[{id:'ad-c',brand:'Negocio Tres',business:entries[2],title:'Anuncio ajeno',body:'QA',startsAt:now-day,endsAt:now+9e8,media:[{type:'image/svg+xml',url:image('c.svg')}]},{id:'ad-a',brand:'Negocio Uno',business:entries[0],title:'Anuncio propio',body:'QA',startsAt:now-3*day,endsAt:now+9e8,media:[{type:'image/svg+xml',url:image('a.svg')}]}]
const user={id:'qa-user',email:'qa@example.invalid',emailVerified:true,app_metadata:{roles:['marketplace']},user_metadata:{}}
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}});await server.listen()
let browser
try{
 browser=await chromium.launch({args:['--no-sandbox'],...(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH}:{})})
 const only=process.env.QA_WIDTHS?.split(',').map(Number)
 const cases=[[320,568,'en','light'],[390,844,'es','dark'],[768,1024,'es','light'],[844,390,'en','dark'],[1440,900,'es','light']].filter(([w])=>!only||only.includes(w));assert(cases.length)
 await Promise.all(cases.map(async([width,height,lang,theme])=>{
  const es=lang==='es',t=(a,b)=>es?a:b,phone=width<768,errors=[];let signed=false,profile={name:'QA',municipality:'Ponce',favorites:[],following:[],revision:1,needsAcceptance:false,restricted:false}
  const context=await browser.newContext({viewport:{width,height},hasTouch:width<1000,isMobile:width<1000,serviceWorkers:'block',timezoneId:theme==='light'?'America/Puerto_Rico':'Etc/GMT-10'})
  const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));await page.clock.setFixedTime(new Date(now))
  await context.addInitScript(l=>localStorage.setItem('webfactory-language',l),lang)
  await page.route('**/qa-media/**',r=>r.fulfill({body:picture(colors[new URL(r.request().url()).pathname.split('/').at(-1)]),contentType:'image/svg+xml'}))
  await page.route('**/.netlify/functions/**',r=>{
   const url=r.request().url(),body=r.request().method()==='POST'?r.request().postDataJSON():null
   if(url.includes('marketplace-profile')){
    if(body?.action==='follow'){assert.equal(body.revision,profile.revision);profile={...profile,revision:profile.revision+1,following:body.saved?[...profile.following,body.slug]:profile.following.filter(s=>s!==body.slug)}}
    return r.fulfill({json:{ok:true,profile}})
   }
   return r.fulfill({json:{ok:true,...(url.includes('-directory')?{entries,truncated:false}:url.includes('reviews')?{reviews:[],average:null,total:0,nextOffset:null,distribution:[0,0,0,0,0]}:url.includes('marketplace-business?')?{business:entries.find(b=>url.includes(b.slug))}:url.includes('-ads?')?{ads}:url.includes('-promotions')?{offers}:{user:signed?user:null})}})
  })
  const shot=async name=>{if(shots){await page.waitForTimeout(300);await page.screenshot({path:`${shots}/following-${width}-${lang}-${theme}-${name}.png`})}}
  const fits=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'No sideways scroll')
  const main=page.locator('#marketplace-content'),feedEnd=page.locator('.mk-feed-end'),posts=page.locator('.mp-post')
  const open=async()=>{const way=phone?page.locator('.mk-feed-switch a[href="#feed-siguiendo"]'):page.locator('.mk-explore-tabs a[href="#feed-siguiendo"]');const b=await way.boundingBox();assert(b.height>=44&&b.x>=0&&b.x+b.width<=width,'The way in fits');await way.click();assert.equal(await way.getAttribute('aria-current'),'page')}

  await page.goto(origin+'/#feed-ofertas');await posts.nth(3).waitFor();await fits()
  if(phone){const pill=await page.locator('.mk-feed-switch>div').boundingBox();for(const other of await page.locator('.mp-post').first().locator('.mp-carousel-tools>span,.mp-mute').all()){const b=await other.boundingBox();if(b)assert(b.x+b.width<=pill.x||b.x>=pill.x+pill.width,'The switch covers no control')}}
  else{const tabs=await page.locator('.mk-explore-tabs').boundingBox(),login=await page.locator('.mk-explore-login').boundingBox();assert(!login||tabs.x+tabs.width<=login.x+1,'Tabs do not run into the sign-in button')}
  await shot('ofertas');await open()
  await feedEnd.getByRole('link',{name:t('Iniciar sesión','Sign in')}).waitFor();assert.equal(await feedEnd.locator('a').getAttribute('href'),'/cuenta#siguiendo');assert.equal(await posts.count(),0);await fits();await shot('sin-sesion')

  signed=true;await page.reload();await feedEnd.getByText(t('Aún no sigues negocios','You don’t follow any businesses yet')).waitFor();await shot('nadie')
  await feedEnd.getByRole('link',{name:t('Ver negocios','See businesses')}).click();await page.locator('#post-fixture-c').waitFor()

  profile={...profile,revision:5,following:['fixture-a','fixture-b']};await page.goto(origin+'/');await page.goto(origin+'/#feed-siguiendo');await posts.nth(4).waitFor()
  const titles=await posts.locator('h3').allInnerTexts();assert.deepEqual(titles.slice(0,3),['Oferta nueva','Anuncio propio','Oferta vieja'],'The newest first');assert.equal(titles.length,5);assert.equal(await main.getByText(/ajen[oa]|Negocio Tres/).count(),0,'Only followed businesses')
  assert.equal(await posts.nth(1).getByText(t('Patrocinado','Sponsored'),{exact:true}).count(),1,'A paid post says so here too')
  assert.equal(await main.evaluate(e=>e.scrollTop),0,'It opens on the newest post')
  const area=await main.boundingBox();for(const post of await posts.all()){const b=await post.boundingBox();assert(Math.abs(b.height-area.height)<2,'One per screen')}
  for(const control of await posts.first().locator('footer>a,.mp-actions>button').all()){const b=await control.boundingBox();assert(b.y>=area.y-1&&b.y+b.height<=area.y+area.height+1,'Controls fit '+JSON.stringify({width,b,area}))}
  await fits();await shot('feed')
  // Only the icon and the edge of the circle take the color; the circle stays dark like the others.
  {const look=row=>row.locator('.mk-icon-disc').evaluate(e=>{const s=getComputedStyle(e);return [s.backgroundColor,s.borderTopColor,s.color]}),on=await look(posts.first().locator('.mp-action-follow')),off=await look(posts.first().locator('.mp-actions>button').first());assert.equal(on[0],off[0]);assert.equal(on[1],'rgb(255, 138, 60)');assert.equal(on[2],'rgb(255, 138, 60)')}
  // Unfollowing here keeps the post in place, so it can be undone; it is gone on the next visit.
  const toggle=posts.first().locator('.mp-action-follow');await toggle.click();await page.waitForFunction(()=>document.querySelector('.mp-post .mp-action-follow').getAttribute('aria-pressed')==='false');assert.deepEqual(profile.following,['fixture-a']);assert.equal(await posts.count(),5)
  const reel=page.locator('#post-fixture-b');await reel.scrollIntoViewIfNeeded();assert.equal(await reel.locator('.mp-actions button').first().getAttribute('aria-pressed'),'false','Every post of the business agrees')
  // Full screen and back.
  await posts.first().evaluate(e=>e.scrollIntoView({block:'start',behavior:'instant'}));await posts.first().locator('.mp-expand').focus();await page.keyboard.press('Enter');const full=page.locator('.mp-reader:modal');await full.waitFor();assert.equal(await full.locator('.mp-post').count(),3);await page.goBack();await full.waitFor({state:'detached'});assert.equal(new URL(page.url()).hash,'#feed-siguiendo')
  await feedEnd.evaluate(e=>e.scrollIntoView({block:'start',behavior:'instant'}));await feedEnd.getByText(t('Estás al día','You’re all caught up')).waitFor();await shot('final')
  await page.reload();await posts.nth(2).waitFor();assert.deepEqual(await posts.locator('h3').allInnerTexts(),['Anuncio propio','Oferta vieja',t('Artículo','Item')])
  // The search stays in this feed.
  await page.locator('.mk-discovery-form input[type=search]').first().fill('nada parecido');await page.locator('.mk-search-button').click();await feedEnd.getByRole('button',{name:t('Quitar filtros','Clear filters')}).waitFor();assert.equal(new URL(page.url()).hash,'#feed-siguiendo');await feedEnd.getByRole('button').click();await posts.nth(2).waitFor()
  // From the account: the list of followed businesses opens their posts, and the tabs still fit.
  await page.goto(origin+'/cuenta#siguiendo');const link=page.locator('#siguiendo .mk-following-link');await link.waitFor();await fits();await shot('cuenta')
  await page.goto(origin+'/cuenta#explorar-ofertas');const last=page.locator('.mk-explore-tabs a').last();await last.waitFor();if(await last.isVisible())for(const font of ['','DejaVu Sans']){if(font)await page.addStyleTag({content:`.mk-explore-tabs *{font-family:"${font}"!important}`});const b=await last.boundingBox(),over=await page.locator('.mk-explore-tabs a').evaluateAll(all=>all.filter(e=>e.scrollWidth>e.clientWidth).map(e=>e.textContent));assert(b.x+b.width<=width+1&&!over.length,'Account tabs fit, also with a wider font: '+over)}await fits();await shot('cuenta-ofertas')
  await page.goto(origin+'/cuenta#siguiendo');await link.click();await posts.nth(2).waitFor()
  await page.goto(origin+'/negocios/fixture-a');await page.locator('.mk-business-tools button[aria-pressed=true]').first().waitFor();assert.equal(await page.locator('.mk-business-tools button[aria-pressed=true] .mk-icon-disc').first().evaluate(e=>getComputedStyle(e).color),theme==='light'?'rgb(194, 65, 12)':'rgb(255, 138, 60)');await shot('perfil');await page.goto(origin+'/#feed-siguiendo');await posts.nth(2).waitFor()
  // A profile that needs something says where to go.
  profile={...profile,needsAcceptance:true};await page.reload();await feedEnd.getByRole('link',{name:t('Ir a mi cuenta','Go to my account')}).waitFor()
  assert.deepEqual(errors,[]);await context.close();console.log('PASS following feed',width,lang,theme)
 }))
}finally{await browser?.close();await server.close()}
