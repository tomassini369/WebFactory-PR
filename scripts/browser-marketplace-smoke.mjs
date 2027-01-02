import './qa-report-error.mjs'
import {themeControl} from './qa-theme-control.mjs'
import assert from 'node:assert/strict'
import {membershipIds,membershipPlans} from '../shared/membership-plans.mjs'
import {mkdir} from 'node:fs/promises'
import {preview} from 'vite'
import {chromium,webkit} from 'playwright'
const engine=process.env.QA_ENGINE||'chromium',port=Number(process.env.QA_PORT||5340)
const server=process.env.QA_ORIGIN?null:await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const origin=process.env.QA_ORIGIN||`http://127.0.0.1:${port}`
const browser=await(engine==='webkit'?webkit:chromium).launch(engine==='webkit'?(process.env.QA_WEBKIT_PATH?{executablePath:process.env.QA_WEBKIT_PATH}:{}):{...(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH}:{}),args:['--no-sandbox','--enable-unsafe-swiftshader']})
const widths=(process.env.QA_WIDTHS||'320,375,390,430,768,1024,1440').split(',').map(Number)
const artifact='/tmp/webfactory-marketplace-qa';await mkdir(artifact,{recursive:true})
const noOverflow=async page=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Marketplace has horizontal page overflow')
// Phones go home from the bottom bar; wide screens keep the arrow of the header.
// Explore keeps every selector behind the Filters button.
const inFilters=async(page,choose)=>{const box=page.locator('.mk-more-filters');if(await box.getAttribute('open')===null)await box.locator('summary').click();await choose(page.locator('.mk-filter-panel'));await page.keyboard.press('Escape');await page.locator('.mk-filter-panel').waitFor({state:'hidden'})}
const chooseTown=(page,value)=>inFilters(page,panel=>panel.locator('select[name=municipio]').selectOption(value))
const goBackHome=(page,width)=>page.locator(width<768?'.mk-bottom-nav a[href="#marketplace-content"]':'.mk-explore-back').click()
async function checkDiscoveryFocus(page){
 const query=page.locator('.mk-discovery-form input[type=search]')
 await query.evaluate(el=>el.blur())
 const before=await query.evaluate(el=>getComputedStyle(el.closest('.cc-search-integrated')).borderTopColor)
 if(engine==='webkit')await query.tap();else await query.click()
 const actual=await query.evaluate(el=>{
  const field=el.closest('.cc-search-integrated'),grid=el.closest('.mk-search-integrated')
  return {focused:el===document.activeElement,outlines:[el,field,grid].map(node=>getComputedStyle(node).outlineStyle),border:getComputedStyle(field).borderTopColor}
 })
 assert(actual.focused,'Discovery search remains editable')
 assert.deepEqual(actual.outlines,['none','none','none'],'No extra focus rectangle around the query or discovery grid')
 assert.notEqual(actual.border,before,'Existing field edge indicates focus')
 await query.evaluate(el=>el.blur())
 await query.focus()
 assert.notEqual(await query.evaluate(el=>getComputedStyle(el.closest('.cc-search-integrated')).borderTopColor),before,'Keyboard/programmatic focus has the same field-edge indication')
 await query.evaluate(el=>el.blur())
}
async function checkAccessibility(page){
 const data=await page.locator('.mk-root').evaluate(root=>{
  const rgba=value=>{
   const values=value.match(/-?[\d.]+/g)?.map(Number)??[0,0,0,0]
   return value.startsWith('color(srgb ')?values.map((channel,index)=>index<3?channel*255:channel):values
  }
  const luminance=rgb=>rgb.slice(0,3).reduce((sum,v,i)=>{const c=v/255;return sum+((c<=.04045)?c/12.92:((c+.055)/1.055)**2.4)*[.2126,.7152,.0722][i]},0)
  const contrast=(a,b)=>{const l1=luminance(a),l2=luminance(b);return (Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05)}
  const backgrounds=node=>{
   if(!node)return [[255,255,255]]
   const style=getComputedStyle(node),stops=[...style.backgroundImage.matchAll(/rgba?\([^)]*\)/g)].map(match=>rgba(match[0]))
   const color=rgba(style.backgroundColor)
   const composite=(foreground,behind)=>{
    const alpha=foreground[3]??1
    return foreground.slice(0,3).map((channel,index)=>channel*alpha+behind[index]*(1-alpha))
   }
   const surface=(color[3]??1)>=.99?[color.slice(0,3)]:backgrounds(node.parentElement).map(behind=>composite(color,behind))
   return style.backgroundClip!=='text'&&style.webkitBackgroundClip!=='text'&&style.backgroundImage.startsWith('linear-gradient(')&&stops.length>1
    ?stops.flatMap(stop=>surface.map(behind=>composite(stop,behind))):surface
  }
  const minContrast=(color,node)=>Math.min(...backgrounds(node).map(surface=>contrast(color,surface)))
  const visible=node=>node.getClientRects().length&&getComputedStyle(node).visibility!=='hidden'
  const text=[],targets=[],boundaries=[]
  for(const node of root.querySelectorAll('p,h1,h2,h3,small,span,a,button,input,select,figcaption')){
   if(!visible(node)||node.closest('.mk-sr-only,.cb-scene')||node.closest('select')&&node.tagName!=='SELECT')continue
   const style=getComputedStyle(node)
   const hasText=[...node.childNodes].some(child=>child.nodeType===Node.TEXT_NODE&&child.textContent.trim())||['INPUT','SELECT'].includes(node.tagName)
   if(hasText){const label=(node.innerText||node.value||node.placeholder||node.tagName).slice(0,70),minimum=parseFloat(style.fontSize)>=24||(parseFloat(style.fontSize)>=18.66&&parseFloat(style.fontWeight)>=700)?3:4.5;const foregrounds=(style.backgroundClip==='text'||style.webkitBackgroundClip==='text')?[...style.backgroundImage.matchAll(/rgba?\([^)]*\)/g)].map(match=>rgba(match[0])):[rgba(style.color)];text.push({label,ratio:Math.min(...foregrounds.map(color=>minContrast(color,node))),minimum})}
   if(node.matches('a,button,input,select')){const box=node.getBoundingClientRect();if(node.matches('.mk-skip')&&box.bottom<0)continue;targets.push({name:(node.innerText||node.getAttribute('aria-label')||node.tagName).slice(0,40),width:box.width,height:box.height})}
   if(node.matches('button,.mk-search label>div')){const adjacent=backgrounds(node.parentElement);boundaries.push({label:(node.innerText||node.tagName).slice(0,40),ratio:Math.max(minContrast(rgba(style.borderTopColor),node.parentElement),Math.min(...backgrounds(node).flatMap(color=>adjacent.map(surface=>contrast(color,surface))))),interactive:node.matches('button')})}
  }
  const logos=[...root.querySelectorAll('.wf-adaptive-logo')].map(node=>{const style=getComputedStyle(node);return {src:node.getAttribute('src'),filter:style.filter,fit:style.objectFit,clip:style.clipPath,transform:style.transform}})
  return {text,targets,boundaries,logos}
 })
 assert.deepEqual(data.text.filter(item=>item.ratio+.01<item.minimum),[],'Text contrast')
 assert.deepEqual(data.targets.filter(item=>item.width<43.9||item.height<43.9),[],'44px touch targets')
 // The selected language has a border; unselected language buttons use readable text.
 assert.deepEqual(data.boundaries.filter(item=>item.interactive&&!['ES','EN'].includes(item.label)&&item.ratio<3),[],'Interactive contrast')
 for(const logo of data.logos){assert(['/webfactory-pr-logo.png','/webfactory-pr-logo-dark.png'].includes(logo.src));assert.equal(logo.filter,'none');assert.equal(logo.fit,'contain');assert.equal(logo.clip,'none');assert.equal(logo.transform,'none')}
}
try{
 // Published addresses without explicit coordinates remain useful, without inventing pins.
 for(const theme of ['light','dark']){
  const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'UTC',serviceWorkers:'block',reducedMotion:'reduce',...(engine==='webkit'?{hasTouch:true}:{})})
  await context.addInitScript(theme=>{localStorage.setItem('webfactory-language',theme==='light'?'en':'es')},theme)
  const page=await context.newPage(),tileRequests=[]
  const now=new Date();now.setUTCHours(theme==='light'?12:21,0,0,0);await page.clock.setFixedTime(now)
  const pointUrl='https://maps.google.com/?q=18.45,-66.1',addressUrl='https://maps.app.goo.gl/qa-location'
  const entries=[
   {slug:'qa-point',name:'QA point',category:'tiendas',municipalities:['Arecibo'],locations:[{id:'point',municipalities:['Arecibo'],name:'QA point',address:'Arecibo',mapsUrl:pointUrl,point:{lat:18.45,lng:-66.1}},{id:'second',municipalities:['Arecibo'],name:'QA second branch',address:'Calle QA segunda, Arecibo',mapsUrl:'https://maps.google.com/?q=Arecibo'}],services:[],galleryUrls:[]},
   {slug:'qa-address',name:'QA address',category:'tiendas',municipalities:['Arecibo'],locations:[{id:'address',municipalities:['Arecibo'],name:'QA address',address:'Arecibo',mapsUrl:addressUrl}],services:[],galleryUrls:[]},
   {slug:'qa-other',name:'QA other town',category:'tiendas',municipalities:['Ponce'],locations:[{id:'other',municipalities:['Ponce'],name:'QA other town',address:'Ponce',mapsUrl:'https://maps.google.com/?q=Ponce'}],services:[],galleryUrls:[]}
  ]
  await page.route('**/.netlify/functions/**',route=>{
   const path=new URL(route.request().url()).pathname
   return route.fulfill({json:{ok:true,...(path.endsWith('-directory')?{entries,truncated:false}:path.endsWith('-ads')?{ads:[]}:path.endsWith('-promotions')?{offers:[]}:{user:null})}})
  })
  // No dependency on the external map provider in CI. The accessible list works even if rendering fails.
  await page.route('https://tiles.openfreemap.org/**',route=>{tileRequests.push(route.request().url());return route.abort()})
  try{
   await page.goto(origin+'/?municipio=Arecibo#explorar')
   assert.equal(await page.locator('html').getAttribute('data-wf-theme'),theme,'Map scenario uses the effective theme')
   const map=page.locator('.wf-directory-map'),switcher=page.locator('.wf-explore-switch')
   const listLabel=switcher.locator('label').first(),mapLabel=switcher.locator('label').last()
   await switcher.waitFor()
   assert.equal(await switcher.locator('input:checked').count(),1)
   assert.equal(await listLabel.locator('input').isChecked(),true)
   assert.equal(await map.locator('.wf-directory-map-box').count(),0)
   assert.deepEqual(tileRequests,[],'List view never contacts tile provider')
   const listCard=page.locator('.wf-explore-card').filter({hasText:'QA point'})
   await listCard.getByRole('button').click()
   const branch=page.locator('.wf-directions-sheet:modal .wf-sheet-branch select')
   const [sheetColor,pageColor]=await page.evaluate(selector=>{const sheet=document.querySelector(selector),probe=document.createElement('i');probe.style.backgroundColor='var(--mk-surface)';sheet.closest('.mk-root').append(probe);const expected=getComputedStyle(probe).backgroundColor;probe.remove();return [getComputedStyle(sheet).backgroundColor,expected]},'.wf-directions-sheet:modal');assert.equal(sheetColor,pageColor,'The sheet follows the '+theme+' colors of the page')
   const branchProviders=page.locator('.wf-directions-sheet:modal .wf-sheet-providers a')
   assert.equal(await branchProviders.count(),0,'Multiple branches require explicit selection')
   const iconTiles=page.locator('.wf-directions-sheet:modal .wf-provider-icon')
   assert.equal(await iconTiles.count(),3,'All navigation providers retain their brand icons even before branch selection')
   await page.waitForFunction(()=>[...document.querySelectorAll('.wf-directions-sheet:modal .wf-provider-icon img')].length===3&&[...document.querySelectorAll('.wf-directions-sheet:modal .wf-provider-icon img')].every(img=>img.complete&&img.naturalWidth>0))
   const providerIcons=await iconTiles.evaluateAll(tiles=>tiles.map(tile=>{const img=tile.querySelector('img'),rect=tile.getBoundingClientRect();return {width:Math.round(rect.width),height:Math.round(rect.height),src:img.currentSrc,alt:img.alt,label:tile.nextElementSibling.textContent}}))
   assert.deepEqual(providerIcons.map(({label,width,height,alt})=>({label,width,height,alt})),['Google Maps','Waze','Apple Maps'].map(label=>({label,width:38,height:38,alt:''})))
   assert.equal(new Set(providerIcons.map(icon=>icon.src)).size,3,'Distinct provider logos')
   assert(providerIcons.every(icon=>new URL(icon.src).origin===new URL(origin).origin),'Provider artwork is served locally')
   await branch.selectOption('0');assert.equal(await branchProviders.count(),3)
   await branch.selectOption('1');assert.equal(await branchProviders.count(),1)
   await page.keyboard.press('Escape')
   await mapLabel.click()
   assert.equal(await mapLabel.locator('input').isChecked(),true)
   assert.equal(await map.locator('.wf-directory-map-box').getAttribute('data-pin-count'),'1','Only published coordinates create a pin')
   const unavailable=map.locator('.wf-directory-map-box:is([data-map-status=error],[data-map-status=gpu])')
   await unavailable.waitFor({state:'attached',timeout:20000})
   assert.equal(await unavailable.isVisible(),false,'Unavailable canvas does not reserve blank space')
   assert(await map.getByRole('status').first().isVisible(),'Visible fallback guidance replaces failed canvas')
   const available=map.locator('.wf-map-available')
   assert.equal(await available.locator('.wf-explore-card').count(),3,'Address-only locations remain available, other towns filtered')
   await available.locator('.wf-explore-card').filter({hasText:'QA point'}).first().getByRole('button').click()
   const providers=page.locator('.wf-directions-sheet:modal .wf-sheet-providers a')
   assert.equal(await providers.count(),3)
   const destinations=await providers.evaluateAll(nodes=>nodes.map(node=>node.href))
   assert.deepEqual(destinations.map(url=>new URL(url).searchParams.get('destination')||new URL(url).searchParams.get('ll')||new URL(url).searchParams.get('daddr')),['18.45,-66.1','18.45,-66.1','18.45,-66.1'])
   await page.keyboard.press('Escape')
   await available.locator('.wf-explore-card').filter({hasText:'QA address'}).getByRole('button').click()
   assert.equal(await providers.count(),1)
   assert.equal(await page.locator('.wf-directions-sheet:modal .wf-provider-unavailable').count(),2,'No route is invented for Waze or Apple Maps')
   assert.equal(await providers.first().getAttribute('href'),addressUrl)
   await page.keyboard.press('Escape')
   await noOverflow(page)
   const styles=tileRequests.filter(url=>url.includes('/styles/'))
   if(styles.length)assert(styles.every(url=>url.includes('/styles/'+(theme==='dark'?'fiord':'bright'))),'Map uses theme-specific style')
   await listLabel.click()
   assert.equal(await map.count(),0,'Returning to list releases the map')
   await page.goto(origin+'/?municipio=Ponce#explorar');await switcher.waitFor()
   await mapLabel.click()
   assert.equal(await map.locator('.wf-directory-map-box').getAttribute('data-pin-count'),'0','Address-only search does not create a pin')
   assert.equal(await available.locator('.wf-explore-card').count(),1)
   console.log('PASS directory map is opt-in; explicit pins and address-only fallback',theme,engine)

   // A deterministic tile-free style exercises real MapLibre rendering and the same canvas
   // moving in and out of the native fullscreen dialog without relying on the public tile host.
   await page.unroute('https://tiles.openfreemap.org/**')
   await page.route('https://tiles.openfreemap.org/**',route=>route.fulfill({json:{version:8,sources:{qa:{type:'geojson',data:{type:'FeatureCollection',features:[]},attribution:'<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a> · QA attribution'}},layers:[{id:'ground',type:'background',paint:{'background-color':'#8bc5e8'}},{id:'qa-attribution-source',type:'circle',source:'qa',paint:{'circle-opacity':0}}]}}))
   entries.push({slug:'qa-fullscreen',name:'QA fullscreen selection',heroUrl:'/webfactory-pr-logo.png',category:'tiendas',municipalities:['Arecibo'],locations:[{id:'fullscreen',municipalities:['Arecibo'],name:'QA fullscreen branch',address:'QA only',hours:Object.fromEntries(['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map(day=>[day,{enabled:true,open:'09:00',close:'17:00'}])),mapsUrl:'https://maps.google.com/?q=18.47,-66.73',point:{lat:18.47,lng:-66.73}}],services:[],galleryUrls:[]})
   await page.emulateMedia({reducedMotion:'no-preference'})
   await page.goto(origin+'/?municipio=Arecibo#explorar')
   await mapLabel.click()
   const box=map.locator('.wf-directory-map-box')
   await page.waitForFunction(()=>['ready','gpu','error'].includes(document.querySelector('.wf-directory-map-box')?.dataset.mapStatus),{},{timeout:20000})
   if(await box.getAttribute('data-map-status')==='ready'){
    const expand=map.locator('.wf-map-expand'),modal=map.locator('.wf-map-fullscreen'),pin=map.locator('.wf-directory-pin[aria-label*="QA fullscreen selection"]')
    await pin.waitFor({state:'visible',timeout:12000})
    await pin.locator('.wf-pin-face img').waitFor()
    await page.waitForFunction(()=>{const img=document.querySelector('.wf-directory-pin[aria-label*="QA fullscreen selection"] img');return img?.complete&&img.naturalWidth>0})
    assert.equal(await pin.locator('.wf-pin-face').evaluate(el=>getComputedStyle(el).borderRadius),'50%','The uploaded photo has a circular face')
    assert.equal(await pin.locator('.wf-pin-face').evaluate(el=>getComputedStyle(el).animationName),'wf-pin-drop','Photo drops with a finite bounce on first entry')
    await page.emulateMedia({reducedMotion:'reduce'})
    assert.equal(await pin.locator('.wf-pin-face').evaluate(el=>getComputedStyle(el).animationName),'none','Reduced motion skips the bounce')
    const checkMapEdges=async()=>{
     await box.getByRole('link',{name:/OpenStreetMap/}).waitFor({state:'visible'})
     const bounds=await box.boundingBox(),section=await map.locator('.wf-directory-map-stage').first().boundingBox(),attrib=await box.locator('.maplibregl-ctrl-attrib').boundingBox()
     assert(bounds&&section&&Math.abs(bounds.x-section.x)<1&&Math.abs(bounds.width-section.width)<1,'Map fills section width')
     assert(attrib&&attrib.x>=bounds.x-1&&attrib.x+attrib.width<=bounds.x+bounds.width+1&&attrib.y+attrib.height<=bounds.y+bounds.height+1,'Attribution stays inside the canvas')
    }
    await checkMapEdges()
    assert.equal(await map.locator('.wf-map-selected').count(),0,'The map keeps the whole space until a place is touched')
    for(const control of await map.locator('.wf-map-tools button,.maplibregl-ctrl-group button').all()){const b=await control.boundingBox();assert(b.width>=44&&b.width<=48&&b.height>=44&&b.height<=48,'Small map controls that are still easy to touch')}
    {const area=await box.boundingBox();assert(area.height>=844-160,'The map fills the space between the search and the bar '+area.height)}
    await pin.click();await map.locator('.wf-map-selected').waitFor()
    const inlineCard=await map.locator('.wf-map-selected').boundingBox(),viewport=await page.evaluate(()=>innerHeight)
    assert(inlineCard.y+inlineCard.height<=viewport+1,'The selected card is fully visible without document scrolling')
    await page.waitForFunction(()=>{const c=document.querySelector('.wf-map-floating')?.getBoundingClientRect(),p=document.querySelector('.wf-directory-pin[aria-label*="QA fullscreen selection"]')?.getBoundingClientRect(),m=document.querySelector('.wf-directory-map-box')?.getBoundingClientRect();return c&&p&&m&&c.bottom<=p.top+1&&p.top-c.bottom<20&&Math.abs(c.x+c.width/2-p.x-p.width/2)<3&&c.top>=m.top&&c.left>=m.left&&c.right<=m.right&&p.bottom<=m.bottom},null,{timeout:10000})
    {const c=await map.locator('.wf-map-floating').boundingBox();for(const control of await map.locator('.wf-map-tools button,.maplibregl-ctrl-group button').all()){const b=await control.boundingBox();assert(b.x>=c.x+c.width||b.y>=c.y+c.height||b.y+b.height<=c.y,'The floating card never covers a map control')}}
    await map.locator('.wf-map-card-close').click();await map.locator('.wf-map-selected').waitFor({state:'detached'});assert(await pin.evaluate(el=>el===document.activeElement),'Closing the card returns to its pin')
    await pin.press('Enter');await map.locator('.wf-map-selected').waitFor();await map.locator('.wf-map-selected').press('Escape');await map.locator('.wf-map-selected').waitFor({state:'detached'})
    await pin.click();await map.locator('.wf-map-selected').waitFor()
    assert(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1),'Map and card occupy one viewport')
    assert.equal(await box.locator('.maplibregl-ctrl-attrib').count(),1,'A single native attribution control')
    const canvas=await box.locator('canvas.maplibregl-canvas').elementHandle()
    assert(canvas,'A real map canvas is mounted')
    await expand.click();await modal.waitFor({state:'visible'})
    await checkMapEdges()
    assert(await modal.evaluate(el=>el.matches(':modal')),'Fullscreen is a native modal on all browsers')
    assert(await modal.evaluate(el=>el.getBoundingClientRect().width>=innerWidth-1&&el.getBoundingClientRect().height>=innerHeight-2),'Map covers the usable viewport')
    assert(await canvas.evaluate(el=>el.isConnected&&!!el.closest('.wf-map-fullscreen')),'Same canvas moves into fullscreen')
    await page.keyboard.press('Escape');await modal.waitFor({state:'hidden'});await map.locator('.wf-map-inline-slot canvas.maplibregl-canvas').waitFor()
    assert(await canvas.evaluate(el=>el.isConnected&&!!el.closest('.wf-map-inline-slot')),'Escape restores the same canvas')
    await expand.click();await modal.waitFor({state:'visible'})
    await pin.click();await modal.waitFor({state:'hidden'})
    await map.locator('.wf-map-selected .wf-explore-info>strong').filter({hasText:'QA fullscreen selection'}).waitFor()
    assert.match(await map.locator('.wf-map-selected').innerText(),/QA only/)
    assert.match(await map.locator('.wf-map-selected .wf-explore-hours').innerText(),/Today:|Hoy:/)
    assert.match(await map.locator('.wf-map-selected .wf-explore-hours').innerText(),/9:00/)
    assert.equal(await map.locator('.wf-map-selected').evaluate(el=>getComputedStyle(el).outlineStyle),'none','Auto-selected card has no rectangular focus outline')
    await page.screenshot({path:artifact+'/photo-map-'+theme+'-'+engine+'.png'})
    assert(await canvas.evaluate(el=>el.isConnected&&!!el.closest('.wf-map-inline-slot')),'Selecting a pin restores the same canvas')
    assert.equal(new URL(page.url()).searchParams.get('municipio'),'Arecibo','Fullscreen preserves filters')
    assert.equal(await mapLabel.locator('input').isChecked(),true,'Selection returns to normal map mode')
    await noOverflow(page)
    console.log('PASS map fullscreen, Escape, same canvas, selected listing and filters',theme,engine)
   }else{
    // WebKit runner may not expose WebGL; Chromium software rendering must exercise the path.
    assert.equal(engine,'webkit','Chromium must render the deterministic map for fullscreen QA')
    console.log('SKIP fullscreen canvas: WebKit runner has no WebGL; fallback tested',theme,engine)
   }
   // Explicit GPS selection only; synthetic browser fix and nearest-first radius test.
   entries.push({slug:'qa-radius',name:'QA radius result',category:'tiendas',municipalities:['Arecibo'],locations:[{id:'radius',municipalities:['Arecibo'],name:'QA radius branch',address:'QA only',mapsUrl:'',point:{lat:18.45,lng:-66.30}}],services:[],galleryUrls:[]})
   await page.addInitScript(()=>{window.qaGPSCalls=0;window.qaGPSDenied=false;window.qaGPSPoint={latitude:18.4500123,longitude:-66.1000123};Object.defineProperty(navigator.geolocation,'getCurrentPosition',{configurable:true,value:(ok,fail,options)=>{window.qaGPSCalls++;window.qaGPSOptions=options;queueMicrotask(()=>window.qaGPSDenied?fail({code:1}):ok({coords:window.qaGPSPoint}))}})})
   const gpsRequests=[];page.on('request',request=>gpsRequests.push(request.url()))
   await page.goto(origin+'/#explorar');await switcher.waitFor()
   assert.equal(await page.evaluate(()=>window.qaGPSCalls),0,'No location request on load')
   await chooseTown(page,'__nearby')
   const radius=page.locator('.mk-nearby-controls input[type=range]');await radius.waitFor();assert.equal(await radius.getAttribute('aria-valuetext'),'5 mi');await page.locator('.mk-header[aria-busy=false]').waitFor();assert.equal(await radius.getAttribute('aria-valuetext'),'5 mi','Anonymous session resolution retains GPS')
   await page.locator('.wf-explore-card').filter({hasText:'QA point'}).waitFor()
   assert.equal(await page.locator('.wf-explore-card').count(),1,'5 miles excludes distant and address-only listings')
   await radius.press('Home');await radius.press('ArrowRight');await radius.press('ArrowRight');await radius.press('ArrowRight');await page.locator('.wf-explore-card').filter({hasText:'QA radius result'}).waitFor();assert.equal(await page.locator('.wf-explore-card').count(),2)
   assert.equal(await page.evaluate(()=>window.qaGPSCalls),1,'Changing radius never requests position again')
   assert.deepEqual(await page.evaluate(()=>window.qaGPSOptions),{enableHighAccuracy:true,maximumAge:0,timeout:15000},'Request a fresh high-accuracy fix with a bounded timeout')
   assert(!page.url().includes('18.4500123')&&!gpsRequests.some(url=>url.includes('18.4500123')||url.includes('-66.1000123')),'Visitor coordinates never appear in requests or URL')
   await mapLabel.click();await map.locator('.wf-directory-map-box[data-pin-count="2"]').waitFor({state:'attached'});assert.equal(await radius.getAttribute('aria-valuetext'),'25 mi','GPS radius persists in map view');await listLabel.click();assert.equal(await radius.getAttribute('aria-valuetext'),'25 mi','GPS radius persists after returning to list')
   await chooseTown(page,'Ponce');assert.equal(await radius.count(),0,'Manual municipality disables nearby filtering')
   await page.evaluate(()=>{window.qaGPSDenied=true});await chooseTown(page,'__nearby');await page.locator('.mk-nearby-controls [role=status]').filter({hasText:/GPS no autorizado|GPS denied/}).waitFor();assert.equal(await radius.count(),0,'Denied GPS leaves ordinary search usable')
   assert.equal(await page.evaluate(()=>window.qaGPSCalls),2);await noOverflow(page)
   // Map button uses the same GPS filter and replaces a manually selected town, without a second watcher.
   await chooseTown(page,'Ponce');await page.evaluate(()=>{window.qaGPSDenied=false})
   await mapLabel.click();await page.waitForFunction(()=>['ready','gpu','error'].includes(document.querySelector('.wf-directory-map-box')?.dataset.mapStatus))
   if(await map.locator('.wf-directory-map-box').getAttribute('data-map-status')==='ready'){
    const gps=map.locator('.wf-map-gps'),canvas=await map.locator('canvas.maplibregl-canvas').elementHandle();await gps.click();await radius.waitFor();assert.equal(await radius.getAttribute('aria-valuetext'),'5 mi');assert.equal(await page.locator('select[name=municipio]').inputValue(),'__nearby')
    await map.locator('.wf-directory-map-box[data-pin-count="1"][data-map-status="ready"]').waitFor({state:'attached'})
    assert.equal(await gps.getAttribute('aria-pressed'),'true')
    const checkGpsCenter=async()=>{
     const dot=map.locator('.wf-map-user-dot'),mapBox=map.locator('.wf-directory-map-box')
     await dot.waitFor({state:'visible'})
     await page.waitForFunction(()=>{const a=document.querySelector('.wf-map-user-dot')?.getBoundingClientRect(),b=document.querySelector('.wf-directory-map-box')?.getBoundingClientRect();return a&&b&&Math.abs(a.x+a.width/2-b.x-b.width/2)<20&&Math.abs(a.y+a.height/2-b.y-b.height/2)<20})
     assert(await canvas.evaluate(el=>el.isConnected),'GPS filtering preserves the original canvas')
     assert(await mapBox.isVisible())
    }
    await checkGpsCenter()
    await map.locator('.wf-map-expand').click();const expanded=page.locator('.wf-map-fullscreen[open]')
    const fullRadius=expanded.locator('.wf-map-radius');assert.equal(await fullRadius.getAttribute('aria-valuetext'),'5 mi');await fullRadius.press('Home');await fullRadius.press('ArrowRight');await fullRadius.press('ArrowRight');await fullRadius.press('ArrowRight')
    await expanded.locator('.wf-directory-map-box[data-pin-count="2"][data-map-status="ready"]').waitFor({state:'attached'})
    await checkGpsCenter()
    await fullRadius.press('End')
    assert.match(await fullRadius.getAttribute('aria-valuetext'),/Todo Puerto Rico|All Puerto Rico/)
    await expanded.locator('.wf-directory-map-box[data-pin-count="3"]').waitFor()
    assert(await expanded.locator('.wf-map-user-dot').isVisible(),'Whole island mode retains GPS')
    assert.equal(await page.evaluate(()=>window.qaGPSCalls),3,'Whole island does not request GPS again')
    await fullRadius.press('Home');for(let i=0;i<3;i++)await fullRadius.press('ArrowRight')
    await page.keyboard.press('Escape');assert.equal(await radius.getAttribute('aria-valuetext'),'25 mi');await gps.click();assert.equal(await radius.count(),0)
    assert.equal(await page.evaluate(()=>window.qaGPSCalls),3,'Map, list and fullscreen share one geolocation request')
    assert.equal(await map.locator('.wf-map-user-dot').count(),0,'Turning GPS off removes the private dot')
    // Reproduce an empty radius: GPS must stay centered instead of jumping to all of Puerto Rico.
    await page.evaluate(()=>{window.qaGPSPoint={latitude:18.205,longitude:-67.14}})
    await gps.click();await radius.waitFor()
    await map.locator('.wf-directory-map-box[data-pin-count="0"][data-map-status="ready"]').waitFor({state:'attached'})
    await checkGpsCenter()
    await map.locator('.wf-map-expand').click();await checkGpsCenter()
    await expanded.locator('.wf-map-radius').press('Home');await checkGpsCenter()
    await expanded.locator('.wf-map-empty-notice').waitFor({state:'visible'})
    await page.screenshot({path:artifact+'/gps-empty-'+theme+'-'+engine+'.png'})
    assert.equal(await page.evaluate(()=>window.qaGPSCalls),4,'An empty radius never triggers another GPS request')
    await page.keyboard.press('Escape');await gps.click();assert.equal(await radius.count(),0)
    await noOverflow(page)
    // A public island fixture; itinerary must be calculated locally without sending visitor coordinates.
    entries.splice(0,entries.length,{slug:'qa-culebra',name:'QA Culebra route',heroUrl:'/webfactory-pr-logo.png',category:'tiendas',municipalities:['Culebra'],locations:[{id:'island',name:'QA Culebra branch',municipalities:['Culebra'],address:'Culebra, PR · QA only',mapsUrl:'',point:{lat:18.318,lng:-65.275}}],services:[],galleryUrls:[]})
    const routeCalls=[]
    const observeRouteRequests=request=>{if(/marketplace-route|project-osrm|routing\.openstreetmap/i.test(request.url()))routeCalls.push(request.url());assert(!['18.3200137','-65.6500142','18.3100137','-65.3100142'].some(value=>request.url().includes(value)||request.postData()?.includes(value)),'Visitor GPS never leaves the device')}
    page.on('request',observeRouteRequests)
    await page.goto(origin+'/#explorar');await page.reload();await switcher.waitFor();if(!await mapLabel.locator('input').isChecked())await mapLabel.click()
    await page.evaluate(()=>{window.qaGPSPoint={latitude:18.3200137,longitude:-65.6500142}})
    await map.locator('.wf-map-gps').click();await radius.waitFor()
    await map.locator('.wf-map-expand').click();await expanded.waitFor()
    await expanded.locator('.wf-map-radius').press('End')
    const islandPin=expanded.locator('.wf-directory-pin[aria-label*="QA Culebra route"]')
    await expanded.locator('.wf-directory-map-box[data-pin-count="1"]').waitFor({state:'attached',timeout:15000})
    await islandPin.waitFor({timeout:15000})
    assert.equal(routeCalls.length,0,'Filtering alone never requests road routing')
    await islandPin.click()
    await expanded.locator('.wf-map-full-card').waitFor()
    assert(await expanded.evaluate(el=>el.open),'GPS selection retains fullscreen route view')
    await expanded.locator('.wf-route-status').filter({hasText:/Conexión marítima ilustrativa|Illustrative ferry connection/}).waitFor()
    assert.equal(routeCalls.length,0,'Pin selection never requests road routing')
    const ferries=expanded.locator('.wf-ferry-pin')
    assert.equal(await ferries.locator('.wf-pin-face > svg').count(),3)
    const pinDesign=button=>{
     const face=button.querySelector('.wf-pin-face'),style=getComputedStyle(face)
     return [button.offsetWidth,button.offsetHeight,face.offsetWidth,style.border,style.borderRadius,style.backgroundColor,style.boxShadow,getComputedStyle(face,'::after').border]
    }
    const businessPin=await islandPin.evaluate(pinDesign)
    for(const ferry of await ferries.all())assert.deepEqual(await ferry.evaluate(pinDesign),businessPin)
    assert.equal(await expanded.locator('.wf-map-full-card .wf-route-start').count(),1)
    assert(await expanded.evaluate(el=>el.scrollHeight<=el.clientHeight+1),'Fullscreen with business card never scrolls')
    await expanded.locator('.wf-route-start').click()
    const sheet=expanded.locator('.wf-route-sheet');await sheet.waitFor()
    assert.equal(await sheet.locator('.wf-route-steps li').count(),3)
    assert.equal(await sheet.locator('.wf-route-providers a').count(),3)
    const stageDestinations=await sheet.locator('.wf-route-providers a').evaluateAll(links=>links.map(link=>decodeURIComponent(link.href)))
    assert(stageDestinations.every(url=>url.includes('18.2299683,-65.6183551')),'Every first navigation destination is Ceiba, not island business')
    assert(await expanded.locator('.maplibregl-ctrl-attrib a').filter({hasText:'OpenStreetMap'}).isVisible(),'Attribution remains visible with navigation sheet')
    assert(await expanded.evaluate(el=>el.scrollHeight<=el.clientHeight+1),'Fullscreen with navigation sheet never scrolls')
    assert(await sheet.evaluate(el=>el.scrollHeight<=el.clientHeight+1),'Route panel content fits without scrolling')
    await page.waitForFunction(()=>{const pin=document.querySelector('.wf-map-fullscreen[open] .wf-directory-pin')?.getBoundingClientRect(),zoom=document.querySelector('.wf-map-fullscreen[open] .maplibregl-ctrl-group')?.getBoundingClientRect(),tools=document.querySelector('.wf-map-fullscreen[open] .wf-map-tools')?.getBoundingClientRect();return pin&&zoom&&tools&&(pin.right<=zoom.left||pin.bottom<=zoom.top||pin.top>=zoom.bottom)&&pin.top>=tools.bottom},null,{timeout:10000})
    await page.screenshot({path:artifact+'/maritime-route-'+theme+'-'+engine+'.png'})
    await sheet.locator('.wf-route-next').click()
    assert.equal(await sheet.locator('.wf-route-ferry-action').count(),1)
    assert.equal(await sheet.locator('.wf-route-providers a').count(),0,'No car navigation across the sea')
    await sheet.locator('.wf-route-next').click()
    const finalDestination=decodeURIComponent(await sheet.locator('.wf-route-providers a').first().getAttribute('href'))
    assert(finalDestination.includes('18.318,-65.275'),'Arrival stage uses exact business pin')
    await page.keyboard.press('Escape');assert.equal(await sheet.count(),0)
    await page.keyboard.press('Escape');await expanded.waitFor({state:'hidden'})
    await gps.click();assert.equal(await radius.count(),0)
    // Starting on the destination island needs no ferry or simulated road line.
    await page.evaluate(()=>{window.qaGPSPoint={latitude:18.3100137,longitude:-65.3100142}})
    await gps.click();await radius.waitFor()
    await map.locator('.wf-map-expand').click();await expanded.waitFor()
    await expanded.locator('.wf-directory-map-box[data-pin-count="1"]').waitFor({state:'attached'})
    await islandPin.click()
    await expanded.locator('.wf-map-full-card').waitFor()
    assert.equal(await expanded.locator('.wf-route-status').count(),0,'Same-island destination has no drawn ferry connector')
    await expanded.locator('.wf-route-start').click();await sheet.waitFor()
    assert.equal(await sheet.locator('.wf-route-steps li').count(),1)
    assert.equal(await sheet.locator('.wf-route-providers a').count(),3)
    assert((await sheet.locator('.wf-route-providers a').evaluateAll(links=>links.map(link=>decodeURIComponent(link.href)))).every(url=>url.includes('18.318,-65.275')))
    await page.keyboard.press('Escape');await page.keyboard.press('Escape');await expanded.waitFor({state:'hidden'})
    await gps.click();assert.equal(await radius.count(),0)
    await noOverflow(page)
    assert.equal(routeCalls.length,0,'No route calculation service used throughout the itinerary')
    page.off('request',observeRouteRequests)
    console.log('PASS island-wide slider, local ferry itinerary, external navigation and sheet fit',theme,engine)
    {
     entries.length=0
     const area=['Ponce','Arecibo','San Juan','Caguas','Bayamón']
     const branch={id:'qa',name:'Shop',address:'San Juan',municipalities:['San Juan'],point:{lat:18.45,lng:-66.1},mapsUrl:''}
     for(const serviceMode of ['local','hybrid','mobile','online'])entries.push({name:'Test '+serviceMode,slug:'test-'+serviceMode,serviceMode,category:'servicios',locations:['hybrid','local'].includes(serviceMode)?[branch]:[],services:[],galleryUrls:[],municipalities:[],serviceMunicipalities:serviceMode==='online'?(await import('../shared/pr-municipalities.mjs')).municipalities:serviceMode==='local'?[]:area})
     await page.goto("about:blank");await page.goto(origin+"/#explorar");await switcher.waitFor()
     const chooseMode=index=>inFilters(page,panel=>panel.locator('.wf-service-modes button').nth(index).click())
     await chooseMode(2);assert.equal(await page.locator('.wf-explore-card').count(),2)
     await mapLabel.click();await page.locator('.wf-coverage-badge').waitFor()
     const picker=page.locator('.wf-service-picker')
     await picker.selectOption('test-mobile')
     await page.waitForTimeout(850)
     assert.equal(await page.locator('.wf-directory-pin').count(),0)
     assert.match(await page.locator('.wf-coverage-badge').innerText(),/5 /)
     assert.equal(await page.locator('.wf-coverage-card button').count(),0)
     assert(await page.locator('.wf-coverage-card').evaluate(e=>e.getBoundingClientRect().right<=innerWidth+1))
     await noOverflow(page)
     await page.locator('.wf-map-expand').click();await expanded.waitFor()
     await expanded.locator('.wf-coverage-card').waitFor();await page.keyboard.press('Escape')
     await chooseMode(3);await page.locator('.wf-coverage-card').getByText('Test online').waitFor()
     await page.waitForTimeout(400)
     assert.match(await page.locator('.wf-coverage-badge').innerText(),/Puerto Rico/)
     await chooseMode(1)
     await page.locator('.wf-directory-map-box[data-pin-count="2"]').waitFor()
     assert.equal(await page.locator('.wf-coverage-badge').count(),0)
     await chooseMode(0)
     await picker.selectOption('test-hybrid');await page.locator('.wf-coverage-card').waitFor()
     await picker.selectOption('');await page.locator('.wf-directory-map-box[data-pin-count="2"]').waitFor()
    }
   }

   console.log('PASS explicit GPS, local radius, map pin parity, denial, municipality fallback',theme,engine)
  }finally{await context.close()}
 }
 for(const width of widths)for(const theme of ['light','dark'])for(const lang of ['es','en']){
  const context=await browser.newContext({viewport:{width,height:width===320?740:900},timezoneId:'UTC',reducedMotion:'reduce',serviceWorkers:'block',...(engine==='webkit'?{hasTouch:true}:{})})
  // Exercise the scheduled default on both sides of the local 06:00 / 19:00 boundary.
  const now=new Date()
  now.setUTCHours(theme==='light'?12:21,0,0,0)
  await context.clock.setFixedTime(now)
  await context.addInitScript(lang=>{if(window.top===window)localStorage.setItem('webfactory-language',lang)},lang)
  const page=await context.newPage(),errors=[],functions=[],media=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('request',request=>{if(request.url().includes('/.netlify/functions/'))functions.push(request);if(/webfactory-hero|HomePage-[^/]+\.(js|css)/.test(request.url()))media.push(request.url())})
  const expectedReads=new Map([
   ['marketplace-directory',{entries:[],truncated:false}],
   ['marketplace-directory?'+new URLSearchParams({q:'café & servicio',categoria:''}),{entries:[],truncated:false}],
   ['marketplace-directory?'+new URLSearchParams({q:'café & servicio',categoria:'barberias'}),{entries:[],truncated:false}],
   ['marketplace-promotions',{offers:[]}],
   ['marketplace-ads?scope=public&feed=1',{ads:[]}],
   ['marketplace-profile',null],
   ['portal-session',{user:null}],
  ])
  const readKey=request=>{const url=new URL(request.url());return url.pathname.split('/').at(-1)+url.search}
  const publicRead=request=>request.method()==='GET'&&expectedReads.has(readKey(request))
  const guestRefresh=request=>request.method()==='POST'&&readKey(request)==='portal-session'&&request.postData()===JSON.stringify({action:'refresh'})
  const expectedRequest=request=>publicRead(request)||guestRefresh(request)
  await page.route('**/.netlify/functions/**',route=>{
   const request=route.request(),allowed=expectedRequest(request),data=guestRefresh(request)?{}:expectedReads.get(readKey(request))
   return route.fulfill({status:allowed?(data?200:401):500,json:allowed&&data?{ok:true,...data}:{ok:false}})
  })
  await page.goto(origin+'/',{waitUntil:'domcontentloaded'});await page.locator('.mk-root.mk-street-page').waitFor()
  const backdrop=page.locator('.mk-root .cv-fondo')
  await backdrop.waitFor()
  assert.equal(await backdrop.count(),1,'Only one street scene is mounted')
  assert.equal(await backdrop.getAttribute('aria-hidden'),'true','The scene is decorative')
  assert.equal(await page.locator('html').getAttribute('lang'),lang)
  assert.equal(await page.locator('html').getAttribute('data-wf-theme'),theme)
  assert.equal(await themeControl(page).count(),0);await page.locator('.wf-public-menu > button').click();await themeControl(page).first().waitFor();assert.equal(await themeControl(page).count(),1,'One accessible theme control on the Marketplace');await page.keyboard.press('Escape')
  await page.locator('.mk-hero h1').waitFor();await page.evaluate(async()=>{await document.fonts.load('800 32px Manrope');await document.fonts.ready})
  const visual=await page.locator('.mk-hero').evaluate(root=>{
   const title=root.querySelector('h1'),accent=root.querySelector('.mk-hero-accent'),copy=root.querySelector('.mk-hero-copy'),search=root.querySelector('.mk-search-integrated'),query=search.querySelector('.mk-query-field'),button=search.querySelector('.mk-search-button'),category=search.querySelector('.mk-search-category'),municipality=search.querySelector('.mk-municipality')
   const box=el=>{const {x,y,width,height}=el.getBoundingClientRect();return {x,y,width,height}}
   return {title:getComputedStyle(title).fontFamily,weight:getComputedStyle(title).fontWeight,fontLoaded:[...document.fonts].some(font=>font.family.replace(/["']/g,'')==='Manrope'&&font.status==='loaded'),accent:accent.textContent,gradient:getComputedStyle(accent).backgroundImage,copyBackground:getComputedStyle(copy).backgroundColor,shadow:getComputedStyle(search).boxShadow,radius:parseFloat(getComputedStyle(search).borderRadius),buttonRadius:parseFloat(getComputedStyle(button).borderRadius),query:box(query),button:box(button),category:box(category),municipality:box(municipality)}
  })
  assert(visual.title.includes('Manrope')&&visual.fontLoaded&&visual.weight==='800','Approved self-hosted Manrope heading: '+JSON.stringify(visual))
  assert.equal(visual.accent,lang==='es'?'cerca de ti.':'near you.')
  assert(visual.gradient.includes('linear-gradient')&&visual.copyBackground==='rgba(0, 0, 0, 0)','Gradient accent, no hero card')
  assert(visual.radius>=20&&visual.buttonRadius>=8&&visual.buttonRadius<=15&&visual.shadow!=='none','Satin search with rounded rectangular button and edge glow')
  assert(visual.button.width>=44&&visual.button.height>=44&&visual.category.height>=44&&visual.municipality.height>=44,'Accessible discovery targets')
  if(width<=650){assert(visual.query.y<visual.category.y&&Math.abs(visual.category.y-visual.municipality.y)<1,'Two-row mobile search');assert(Math.abs(visual.query.y-visual.button.y)<2,'Search action next to query')}
  assert.equal(await page.locator('.mk-discovery-form select[name=municipio] option').count(),80,'All 78 municipalities plus All and explicit GPS');assert.equal(await page.locator('.mk-discovery-form select[name=municipio] option[value=__nearby]').count(),1,'One GPS entry')
  assert.equal(await page.locator('.mk-search select[name=categoria] option').count(),9)
  // Deploy Preview tooling may add its own iframe outside the application.
  assert.equal(await page.locator('.mk-root').locator('.wf-premium-home,iframe,.template-highlights').count(),0)
  // The street loop is decorative: reduced motion keeps the still image and never requests video.
  assert.equal(await page.locator('.mk-root video:not(.cv-fondo video)').count(),0);assert.equal(await page.locator('.mk-root video[src]').count(),0,'Reduced motion never attaches the street video')
  for(const [screen,href] of [['.cv-valla','/crear'],['.cv-parada','/cuenta?modo=crear#publicidad']]){
   const link=page.locator(`${screen} a`);assert.equal(await link.getAttribute('href'),href);await link.scrollIntoViewIfNeeded()
   const fits=await link.evaluate(a=>{const root=a.closest('.cv-pantalla');return a.offsetTop+a.offsetHeight<=root.clientHeight&&a.offsetHeight>=44});assert(fits,`${screen} keeps its whole action inside the screen`)
  }
  await page.evaluate(()=>window.scrollTo(0,0))
  assert.deepEqual(media,[],'Marketplace must not load the commercial landing/video')
  const rejected=functions.filter(request=>!expectedRequest(request)).map(request=>request.method()+' '+readKey(request))
  assert.deepEqual(rejected,[],'Initial Marketplace uses only public feeds and the anonymous session exchange')
  await page.locator('.mk-bottom-nav a[href="#marketplace-content"]').waitFor({state:'attached'})
  assert.equal(await page.locator('.mk-bottom-nav a[href="/cuenta#mi-perfil"]').count(),0)
  assert.equal(await page.locator('.mk-promotions,.mk-featured').count(),0,'Landing does not render discovery results')
  await noOverflow(page);await checkAccessibility(page);await checkDiscoveryFocus(page)
  await page.evaluate(()=>window.scrollTo(0,500));await page.waitForFunction(()=>Math.abs(document.querySelector('.mk-header').getBoundingClientRect().top)<1);assert.equal(await page.locator('.mk-header').evaluate(e=>getComputedStyle(e).position),'sticky');
  if(width===390&&theme==='dark'&&lang==='es')await page.screenshot({path:`${artifact}/marketplace-header-scrolled.png`});
  {
   const headerHeight=await page.locator('.mk-header').evaluate(e=>e.getBoundingClientRect().height);
   {await page.locator('.wf-public-menu > button').click();assert(Math.abs((await page.locator('.mk-header').boundingBox()).height-headerHeight)<1,'Opening the mobile menu keeps the sticky header height stable');const menu=await page.locator('.wf-public-dropdown').boundingBox();assert(menu.y+menu.height<= (await page.evaluate(()=>innerHeight))-70,'Mobile menu stays above bottom navigation')}
   for(const target of ['descubrir','promociones','mk-categories-title']){
    assert.equal(await page.locator(`.wf-public-dropdown a[href="/#${target}"]`).count(),0)
   }
   await page.keyboard.press('Escape')
  }
  if(width<768){await page.locator('.wf-public-menu > button').click();await page.keyboard.press('Escape');assert(await page.locator('.wf-public-menu > button').evaluate(e=>e===document.activeElement));}
  await page.evaluate(()=>window.scrollTo(0,0));
  const query=page.getByRole('searchbox'),municipality=page.locator('select[name="municipio"]')
  await query.fill('café & servicio');await municipality.selectOption('Rincón');await page.locator('select[name=categoria]').selectOption('barberias');assert.equal(await page.locator('.mk-explore-header').count(),0,'Selecting location and category must stay on the landing');assert.equal(new URL(page.url()).search,'');assert.equal(await query.inputValue(),'café & servicio');await page.locator('.mk-search-button').click()
  await page.waitForURL('**/?q=**#explorar');await page.locator('.mk-applied').waitFor({state:width<768?'attached':'visible'})
  assert.equal(await page.locator('.mk-bottom-nav').isVisible(),width<768,'The bar stays on phones in exploration');assert.equal(await page.locator('.mk-explore-tabs').isVisible(),width>=768,'Tabs replace the bar on wide screens');assert.equal(await page.locator('.mk-more-filters').getAttribute('open'),null);assert.equal(await page.locator('.mk-filter-panel').isVisible(),false,'Only the search shows until Filters opens');assert.equal(await page.locator('.mk-more-filters').getAttribute('data-active-filter'),'true');assert.equal(await page.locator('.mk-vitrinas').count(),1,'One category picker');assert.equal(await page.locator('.mk-hero').count(),0,'Exploration replaces the landing');assert.equal(await page.locator('form[role=search]').count(),1,'One active shared search');assert.equal(await page.locator('.mk-explore-header').evaluate(el=>getComputedStyle(el).position),'sticky');assert.equal(await page.locator('.mk-explore-tabs a[aria-current=page]').getAttribute('href'),'#explorar')
  assert.equal(new URL(page.url()).searchParams.get('municipio'),'Rincón');assert.equal(new URL(page.url()).searchParams.get('categoria'),'barberias');assert.match(await page.locator('.mk-applied').innerText(),/café & servicio/)
  if(width<768){
   assert.equal(await page.locator('.mk-applied').isVisible(),false,'Mobile avoids redundant filter chips')
   assert.equal(await municipality.inputValue(),'Rincón','Active municipality remains visible in its own selector')
   const header=page.locator('.mk-explore-header'),before=await header.boundingBox()
   await page.locator('.mk-more-filters summary').click()
   const filterPanel=page.locator('.mk-filter-panel');await filterPanel.waitFor()
   const after=await header.boundingBox(),panel=await filterPanel.boundingBox()
   assert(Math.abs(before.height-after.height)<1,'Opening filters does not resize the header')
   assert(panel.y>=0&&panel.y+panel.height<=(await page.evaluate(()=>innerHeight))+1,'Filter stays in the viewport')
   await page.keyboard.press('Escape')
   await filterPanel.waitFor({state:'hidden'})
   await page.evaluate(()=>window.scrollTo(0,400));await page.waitForFunction(()=>{const b=document.querySelector('.mk-explore-header .mk-discovery-form').getBoundingClientRect();return scrollY<150||(b.y>=0&&b.y<60)});await page.evaluate(()=>window.scrollTo(0,0))
  }else await page.getByLabel(lang==='es'?'Selección actual':'Current selection').getByText('Rincón',{exact:true}).waitFor()
  await page.locator('.mk-business-empty').waitFor();await checkDiscoveryFocus(page)
  await page.locator('.mk-more-filters summary').click();await page.locator('.mk-vitrinas [data-category=tiendas]').click();assert.equal(new URL(page.url()).searchParams.get('categoria'),'tiendas')
  assert.equal(await page.locator('.mk-vitrinas [data-category=tiendas]').getAttribute('aria-pressed'),'true');await page.keyboard.press('Escape');await page.locator('.mk-filter-panel').waitFor({state:'hidden'})
  await noOverflow(page);await page.reload({waitUntil:'domcontentloaded'});await page.locator('.mk-applied').waitFor({state:width<768?'attached':'visible'});assert.equal(await query.inputValue(),'café & servicio');assert.equal(await municipality.inputValue(),'Rincón')
  if(width<768){await page.locator('.mk-more-filters summary').click();await page.locator('.mk-filter-clear').click();await page.locator('.mk-filter-panel').waitFor({state:'hidden'});assert(await page.locator('.mk-more-filters summary').evaluate(el=>el===document.activeElement))}
  else {await page.locator('.mk-applied button').click();await page.waitForFunction(()=>document.querySelector('input[name="q"]')===document.activeElement)}
  assert.equal(new URL(page.url()).search,'');assert.equal(await query.inputValue(),'');assert.equal(await municipality.inputValue(),'')
  await page.locator('.wf-public-menu > button').click()
  const language=page.locator('.wf-menu-language')
  await language.click()
  assert.equal(await page.locator('html').getAttribute('lang'),lang==='es'?'en':'es')
  await language.locator('input').press('Space')
  assert.equal(await page.locator('html').getAttribute('lang'),lang)
  await themeControl(page).click();assert.equal(await page.locator('html').getAttribute('data-wf-theme'),theme==='light'?'dark':'light');await themeControl(page).click()
  await page.keyboard.press('Escape');await page.keyboard.press('Control+Home');await page.keyboard.press('Tab');await noOverflow(page)
  if([390,1440].includes(width))await page.screenshot({path:`${artifact}/exploration-${width}-${theme}-${lang}-${engine}.png`,fullPage:true})
  await goBackHome(page,width);await page.locator('.mk-hero').waitFor();await page.locator('#mk-title:focus').waitFor({state:'attached'});assert.equal(await page.locator('#mk-title').evaluate(el=>getComputedStyle(el).outlineStyle),'none','Returning to the landing announces the heading without a visual rectangle');assert.equal(await page.locator('.mk-promotions,.mk-featured').count(),0);await page.goBack();await page.locator('.mk-explore-header').waitFor();assert.equal(new URL(page.url()).hash,'#explorar');await goBackHome(page,width);await page.locator('.mk-hero').waitFor();await page.locator('.mk-search-button').click();await page.locator('.mk-business-empty').waitFor()
  await page.evaluate(()=>{if(document.activeElement instanceof HTMLElement)document.activeElement.blur()})
  if([390,1440].includes(width))await page.screenshot({path:`${artifact}/marketplace-${width}-${theme}-${lang}-${engine}.png`,fullPage:true})
  assert.equal(await page.locator('.mk-create-link').getAttribute('href'),'/crear')
  assert.deepEqual(errors,[]);console.log('PASS Marketplace filters, locales, theme, empty states, logo and accessibility',width,theme,lang,engine)
  await context.close()
 }
 // The same filtered collection powers each home rail and its bottom-nav destination.
 {
  const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
  const entries=['a','b','c'].map((slug,i)=>({slug,name:'Local '+slug,category:'tiendas',municipalities:[i===2?'Ponce':'Arecibo'],locations:[],services:[],galleryUrls:[]}))
  const ads=entries.map(b=>({id:b.slug,brand:b.name,business:b,title:'Oferta '+b.slug,body:'Oferta',endsAt:Date.now()+86400000,media:[]}))
  await page.route('**/.netlify/functions/**',route=>{
   const path=new URL(route.request().url()).pathname
   const data=path.endsWith('-directory')?{entries,truncated:false}:path.endsWith('-ads')?{ads}:path.endsWith('-promotions')?{offers:[]}:{}
   return route.fulfill({json:{ok:true,...data}})
  })
  await page.goto(origin+'/?municipio=Arecibo')
  const tiles=page.locator('.wf-explore-card:not([data-sponsored])')
  await tiles.nth(1).waitFor()
  assert.equal(await tiles.count(),2)
  const name=await tiles.nth(1).locator('.wf-explore-info > strong').innerText()
  await tiles.nth(1).locator('.wf-explore-primary').click()
  const cards=page.locator('.mk-directory-feed .mk-reel')
  await cards.first().waitFor()
  assert.equal(await cards.first().locator('header strong').innerText(),name)
  assert.equal(await cards.count(),2)
  await page.locator('.mk-bottom-nav a[href="#feed-ofertas"]').click()
  const posts=page.locator('.mp-post:visible')
  await posts.first().waitFor()
  assert.equal(await posts.count(),2)
  await page.locator('.mk-bottom-nav a[href="#explorar"]').click()
  const sponsor=page.locator('.wf-explore-card[data-sponsored]').nth(1)
  const title=await sponsor.locator('.wf-explore-offer-title').innerText()
  await sponsor.locator('.wf-explore-primary').click()
  await posts.first().waitFor()
  assert((await posts.first().innerText()).includes(title))
  await page.locator('.mk-bottom-nav a[href="#feed-negocios"]').click()
  await cards.first().waitFor()
  assert.equal(new URL(page.url()).searchParams.get('municipio'),'Arecibo')
  await page.locator('.mk-bottom-nav a[href="#explorar"]').click();await page.locator('.wf-public-menu > button').click()
  assert.equal(await page.locator('.wf-public-dropdown a[href="/client-admin"]').count(),1)
  await page.close()
  console.log('PASS selected cards, both direct feeds, municipality and merchant menu',engine)
 }
 // A price-only search is available without a category and matches the same catalog item as the query.
 {
  const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
  const items=[{id:'cut',name:'Haircut',price:20,type:'service'},{id:'premium',name:'Premium haircut',price:80,type:'service'},{id:'free',name:'Free consultation',price:0,type:'service'}]
  const entries=[{slug:'hair',name:'Barber shop',category:'barberias',municipalities:['Arecibo'],locations:[],services:items,galleryUrls:[]},{slug:'store',name:'Shop',category:'tiendas',municipalities:['Arecibo'],locations:[],services:[{id:'p',name:'Shampoo',price:15,type:'product'}],galleryUrls:[]}]
  const requests=[]
  await page.route('**/.netlify/functions/**',route=>{
   const url=new URL(route.request().url())
   if(url.pathname.endsWith('-directory'))requests.push(url.searchParams)
   return route.fulfill({json:{ok:true,...(url.pathname.endsWith('-directory')?{entries,truncated:false}:url.pathname.endsWith('-ads')?{ads:[]}:url.pathname.endsWith('-promotions')?{offers:[]}:{})}})
  })
  await page.goto(origin+'/')
  const checkFilterAppearance=async()=>{
   const appearance=await page.locator('.mk-discovery-form').evaluate(form=>{
    const search=getComputedStyle(form.querySelector('.mk-search-button')),apply=getComputedStyle(form.querySelector('.mk-filter-apply')),summary=getComputedStyle(form.querySelector('.mk-more-filters summary'))
    return {search:[search.backgroundImage,search.borderTopColor,search.borderTopLeftRadius,search.color],apply:[apply.backgroundImage,apply.borderTopColor,apply.borderTopLeftRadius,apply.color],summary:summary.borderTopWidth}
   })
   assert.deepEqual(appearance.apply,appearance.search,'Apply matches the search primary action')
   assert.equal(appearance.summary,'0px','Filters disclosure has no enclosing border')
  }
  await page.locator('.mk-more-filters summary').click()
  await checkFilterAppearance()
  await page.locator('input[name=min]').fill('10')
  await page.locator('input[name=max]').fill('25')
  await page.locator('.mk-filter-apply').click()
  assert.equal(await page.locator('.mk-explore-header').count(),0,'Applying price filters stages them on the landing')
  assert.equal(new URL(page.url()).search,'');assert.equal(await page.locator('.mk-more-filters').getAttribute('open'),null)
  await page.locator('.mk-more-filters summary').click();assert.equal(await page.locator('input[name=min]').inputValue(),'10');assert.equal(await page.locator('input[name=max]').inputValue(),'25')
  await page.locator('input[name=max]').press('Enter');assert.equal(await page.locator('.mk-explore-header').count(),0,'Enter in a price field applies locally');assert.equal(await page.locator('.mk-more-filters').getAttribute('open'),null)
  await page.locator('.mk-search-button').click()
  await page.locator('.mk-explore-header').waitFor()
  await page.locator('.wf-explore-card:not([data-sponsored]) .wf-explore-primary').nth(1).waitFor()
  assert.equal(await page.locator('.wf-explore-card:not([data-sponsored]) .wf-explore-primary').count(),2)
  assert.equal(new URL(page.url()).searchParams.get('max'),'25')
  assert(requests.some(params=>params.get('min')==='10'&&params.get('max')==='25'),'Price range reaches public directory API')
  assert.equal(await page.locator('.mk-more-filters').getAttribute('open'),null)
  await page.locator('.mk-more-filters summary').click();await page.locator('.mk-vitrinas [data-category=barberias]').click()
  assert.equal(new URL(page.url()).searchParams.get('min'),'10')
  const filterRect=await page.locator('.mk-filter-panel').boundingBox(),tabsRect=await page.locator('.mk-bottom-nav').boundingBox()
  assert(filterRect&&tabsRect&&filterRect.y+filterRect.height<=tabsRect.y+1,'Filter overlay never covers the bottom bar')
  await page.locator('.mk-bottom-nav a[href="#feed-negocios"]').click()
  assert.equal(await page.locator('.mk-more-filters').getAttribute('open'),null,'Navigation dismisses open filters')
  await page.locator('.mk-directory-feed .mk-reel h3').waitFor()
  assert.match(await page.locator('.mk-directory-feed .mk-reel h3').innerText(),/Haircut/)
  assert(!((await page.locator('.mk-directory-feed').innerText()).includes('Premium haircut')))
  await page.close()
 }
 // Cross-route history and the isolated commercial film document.
 const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'})
 await context.addInitScript(()=>{if(window.top!==window)return;localStorage.setItem('webfactory-language','es')})
 const page=await context.newPage(),errors=[];let documents=0
 // Let mocked session reads finish before WebKit leaves the route.
 const pendingSessions=new Set()
 page.on('request',request=>{
  if(new URL(request.url()).pathname==='/.netlify/functions/portal-session')pendingSessions.add(request)
 })
 const settled=request=>pendingSessions.delete(request)
 page.on('requestfinished',settled)
 page.on('requestfailed',settled)
 // Every function answers 200 here, so a session read only fails when leaving the page cancels it. WebKit also
 // reports that as a page error, in these exact words; one report per cancelled read is expected, nothing else.
 // A discarded document may never emit requestfailed, so reads still open when a new document loads count too.
 const cancelledReads=new Set();page.on('requestfailed',request=>{if(/\/portal-session(?:\?|$)/.test(request.url()))cancelledReads.add(request)})
 page.on('request',request=>{if(request.isNavigationRequest()&&request.frame()===page.mainFrame())pendingSessions.forEach(read=>cancelledReads.add(read))})
 const unexpectedErrors=()=>{let left=engine==='webkit'?cancelledReads.size:0;return errors.filter(message=>!(message===`/${new URL(origin).host}/.netlify/functions/portal-session due to access control checks.`&&left-->0))}
 const waitForSessions=async()=>{
  // getUser holds this lock across both refresh POST and session GET.
  // A snapshot of pending requests can be empty between the two.
  await page.evaluate(async()=>{if(navigator.locks)await navigator.locks.request('webfactory-auth-refresh',()=>{})})
  // A read owned by a document the browser already discarded never settles, so the wait is bounded.
  const open=Promise.all([...pendingSessions].map(async request=>(await request.response())?.finished()))
  let timer;await Promise.race([open,new Promise(resolve=>{timer=setTimeout(resolve,5000)})]);clearTimeout(timer)
 }
 page.on('pageerror',error=>errors.push(error.message));page.on('request',request=>{if(request.isNavigationRequest()&&request.frame()===page.mainFrame())documents++})
 await page.route('**/.netlify/functions/**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,user:null,entries:[],truncated:false})}))
 await page.goto(origin+'/',{waitUntil:'domcontentloaded'});await page.locator('.mk-root.mk-street-page').waitFor();const baseline=documents
 // The route shell mounts before the intro releases keyboard access.
 await page.locator('.mk-skip').waitFor({state:'attached'})
 await page.waitForFunction(()=>document.querySelector('.mk-skip')?.closest('[inert]')===null)
 await page.keyboard.press('Tab')
 assert(await page.locator('.mk-skip').evaluate(node=>node===document.activeElement))
 await page.keyboard.press('Enter')
 await page.locator('#marketplace-content:focus').waitFor({state:'attached'})
 // Skip-link fragments intentionally use native navigation in the existing router.
 await page.evaluate(()=>history.replaceState(history.state,'','/'))
 await page.setViewportSize({width:390,height:400});await page.locator('.wf-public-menu > button').click();await page.locator('.wf-public-dropdown a').last().scrollIntoViewIfNeeded();assert(Math.abs((await page.locator('.mk-header').boundingBox()).y)<1);assert(await page.locator('.wf-public-menu > button').evaluate(e=>{const b=e.getBoundingClientRect();return document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.closest('button')===e}),'The close control remains reachable with a scrolling mobile menu');await page.keyboard.press('Escape');await page.setViewportSize({width:390,height:844});
 await waitForSessions();await page.locator('.cv-valla a[href="/crear"]').click();await page.locator('.wf-h-header').waitFor();assert.equal(new URL(page.url()).pathname.replace(/\/$/,''),'/crear');assert(documents>baseline,'Commercial film enters its isolated document');const landingDocuments=documents
 await page.locator('html.ready[data-wf-landing]').waitFor()
 assert.equal(await themeControl(page).count(),0);await page.locator('.wf-public-menu > button').click();await themeControl(page).first().waitFor();assert.equal(await themeControl(page).count(),1);await page.keyboard.press('Escape')
 assert.equal(await page.locator('[data-chap]').count(),5)
 for(const section of ['inicio','herramientas','operacion','soluciones','plantillas','empieza','planes','faq'])assert.equal(await page.locator('#'+section).count(),1,section)
 assert.equal(await page.locator('#soluciones [data-tour]').count(),4)
 await page.locator('.foot [data-open="planes"]').click();await page.locator('#planes[open]').waitFor()
 assert.deepEqual(await page.locator('#planes .card-plan-name').allTextContents(),membershipIds.map(id=>membershipPlans[id].name))
 for(const [index,interval] of ['monthly','annual'].entries()){
  await page.locator('#planes .membership-interval button').nth(index).click()
  assert.equal(await page.locator('#planes .membership-interval button').nth(index).getAttribute('aria-pressed'),'true')
  await page.waitForFunction(prices=>JSON.stringify([...document.querySelectorAll('#planes .card-price')].map(el=>el.textContent))===JSON.stringify(prices),membershipIds.map(id=>`$${membershipPlans[id][interval]}`))
 }
 await page.keyboard.press('Escape');await page.locator('#planes[open]').waitFor({state:'hidden'})
 assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'),'https://webfactorypr.com/crear')
 await page.locator('.wf-public-menu > button').click();await page.locator('.wf-public-dropdown [data-tour="1"]').click();await page.locator('#tour[open]').waitFor();assert.equal(await page.locator('#t1').getAttribute('aria-selected'),'true');await page.keyboard.press('Escape');await page.locator('#tour[open]').waitFor({state:'hidden'})
 await waitForSessions();await page.locator('.wf-public-login').click();await page.locator('.wf-login-form:not([inert]) input[type="email"]:visible').waitFor();await waitForSessions();assert(documents>landingDocuments,'Leaving the film creates a fresh portal document');const portalDocuments=documents;await page.locator('.wf-portal-access-header .wf-menu-trigger').click();await page.locator('.wf-portal-access-header .wf-public-dropdown a[href="/"]').click();await page.locator('.mk-root.mk-street-page').waitFor();assert.equal(documents,portalDocuments,'Portal to Marketplace keeps same-document routing')
 assert.equal(await page.locator('html').getAttribute('lang'),'es');assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'),'https://webfactorypr.com/')
 await page.goBack();await page.locator('.wf-login-form:not([inert]) input[type="email"]:visible').waitFor();await waitForSessions()
 // /crear reads the session after its header mounts. Leaving mid-read makes Safari report the cancelled fetch.
 const sessionRead=()=>page.waitForResponse(r=>r.request().method()==='GET'&&/\/portal-session(?:\?|$)/.test(r.url()),{timeout:5000}).catch(()=>{})
 let landingSession=sessionRead()
 await page.goBack();await page.locator('.wf-h-header').waitFor();await landingSession;await waitForSessions();await page.goBack();await page.locator('.mk-root.mk-street-page').waitFor()
 await waitForSessions();landingSession=sessionRead();await page.goto(origin+'/crear/',{waitUntil:'domcontentloaded'});await page.locator('.wf-h-header').waitFor();await noOverflow(page);await landingSession
 // Reduced motion never attaches video sources. Ordinary motion retains the approved file.
 assert.equal(await page.locator('video[src]').count(),0)
 await page.emulateMedia({reducedMotion:'no-preference'});await waitForSessions();landingSession=sessionRead();await page.goto(origin+'/crear',{waitUntil:'load'});await page.locator('html.ready.scrolly').waitFor();await page.locator('[data-rail="1"]').click();await page.waitForFunction(()=>document.querySelector('[data-story]').dataset.s==='1');assert.equal(await page.locator('.shot.s1 video').getAttribute('data-src'),'/landing/video/abre.mp4')
 await page.route('**/*.webp',route=>route.abort());await landingSession;await waitForSessions();await page.goto(origin+'/',{waitUntil:'domcontentloaded'});await page.locator('.mk-root .cv').waitFor();assert(await page.getByRole('searchbox').isVisible(),'Decorative artwork must not block search');await noOverflow(page)
 assert.deepEqual(unexpectedErrors(),[]);await context.close();console.log('PASS Marketplace /crear /portal history, complete landing, video, reduced motion and image recovery',engine)
}catch(error){console.error('::error title=Marketplace phase 1::'+String(error?.stack||error).replace(/%/g,'%25').replace(/\n/g,'%0A'));throw error}finally{await browser.close();if(server)await new Promise(resolve=>server.httpServer.close(resolve))}
