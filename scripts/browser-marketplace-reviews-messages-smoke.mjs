import assert from 'node:assert/strict'
import sharp from 'sharp'
import {preview} from 'vite'
import {chromium,webkit} from 'playwright'
import {siteRoleCapabilities} from '../netlify/lib/client-auth.mjs'

const port=Number(process.env.QA_PORT||5468),engine=process.env.QA_ENGINE||'chromium'
const origin=process.env.QA_ORIGIN||'http://127.0.0.1:'+port
const server=process.env.QA_ORIGIN?null:await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const browser=await (engine==='webkit'?webkit:chromium).launch({
 ...(engine==='chromium'&&process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:{}),
 ...(process.env.QA_ORIGIN&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})
})
const photoFixture={name:'IMG.png',mimeType:'image/png',buffer:await sharp({create:{width:1200,height:900,channels:3,background:'#5d7fa3'}}).png().toBuffer()}
const reviewId='a'.repeat(64),threadId='b'.repeat(64)
const site={siteId:'qa-fixture-business',slug:'qa-review-business',status:'published',revision:1,business:{name:'Faro Norte QA',category:'Barber'},design:{primary:'#0B1529',secondary:'#3C86F6',style:'Modern'},catalog:[],employees:[],hours:{},members:[],settings:{locale:'en',timezone:'America/Puerto_Rico',currency:'USD'},paymentRules:{},googleCalendar:{},features:{},servicePlan:{code:'complimentary',billingModel:'complimentary'}}
const widths=(process.env.QA_WIDTHS||'390,1440').split(',').map(Number)
async function noOverflow(page){
 const size=await page.evaluate(()=>({w:innerWidth,s:document.documentElement.scrollWidth}))
 assert(size.s<=size.w+1,'Page overflow: '+JSON.stringify(size))
}
async function checkFullScreen(page){
 const wide=page.viewportSize().width>900,panes=await page.locator('.wf-chat-pane').evaluateAll(all=>all.map(el=>el.getBoundingClientRect().toJSON()))
 assert.equal(panes.length,wide?2:1,'Computers show the list beside the conversation; phones show one screen')
 if(wide){assert(panes[0].right<=panes[1].left+1&&panes[0].top===panes[1].top&&panes[1].width>panes[0].width);assert.equal(await page.locator('.wf-inbox-row[aria-current=true]').count(),1,'The open conversation is marked in the list')}
 const chat=await page.locator('.wf-private-chat').boundingBox(),view=page.viewportSize()
 const top=wide&&await page.locator('.mc-messages-head').count()?(await page.locator('.mc-messages-head').boundingBox()).height:0
 assert(chat.x<=0&&chat.y<=top+1&&Math.abs(chat.x+chat.width-view.width)<=2&&Math.abs(chat.y+chat.height-view.height)<=2,'A conversation fills the screen: '+JSON.stringify(chat))
 const form=await page.locator('.wf-chat-thread form').boundingBox()
 assert(Math.abs(form.y+form.height-view.height)<=2,'The text field sits at the bottom')
}
// An installed iPhone app: the keyboard shrinks innerHeight too, and pushes the page up.
async function checkKeyboard(page){
 const full=page.viewportSize().height
 const show=(height,top)=>page.evaluate(([height,top])=>{
  for(const [target,key,value] of [[visualViewport,'height',height],[visualViewport,'offsetTop',top],[window,'innerHeight',height]])
   Object.defineProperty(target,key,{configurable:true,get:()=>value})
  visualViewport.dispatchEvent(new Event('resize'))
 },[height,top]).then(()=>page.waitForTimeout(150))
 const edges=()=>page.evaluate(()=>[document.querySelector('.wf-thread-head').getBoundingClientRect().top,document.querySelector('.wf-chat-composer').getBoundingClientRect().bottom].map(Math.round))
 await show(480,120)
 assert.deepEqual(await edges(),[120,600],'The header and the text field stay in view above the keyboard')
 await show(full,0)
 assert.deepEqual(await edges(),[0,full],'Closing the keyboard gives the whole screen back')
}
const qaLogo='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 60"><path d="M10 50 60 10l50 40z" fill="#0a7c5a"/></svg>'
const qaPerson='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 90"><path fill="#7fb2e5" d="M0 0h90v90H0z"/><circle cx="45" cy="36" r="16" fill="#f3d3b5"/><circle cx="45" cy="92" r="34" fill="#374a7d"/></svg>'
const portrait=actor=>'/.netlify/functions/'+(actor==='owner'?'marketplace-chat-file?scope=owner&photo=1':'client-asset?key=qa-logo')
/** The round picture is the logo for the consumer, the person's photo for the business. */
async function checkPortrait(place,logo){
 const image=place.locator('.wf-chat-avatar img');await image.waitFor()
 // Not decode(): WebKit rejects it when a lazy picture starts loading meanwhile.
 for(let i=0;i<100&&!await image.evaluate(el=>el.complete&&el.naturalWidth>0);i++)await image.page().waitForTimeout(50)
 const shown=await image.evaluate(el=>({fit:getComputedStyle(el).objectFit,round:getComputedStyle(el).borderRadius,wide:el.getBoundingClientRect().width,tall:el.getBoundingClientRect().height,loaded:el.naturalWidth>0}))
 assert.deepEqual([shown.loaded,shown.fit,shown.round,Math.abs(shown.wide-shown.tall)<1],[true,logo?'contain':'cover','50%',true])
}
// One check when sent; two once the other person has read that far.
async function checkSeen(page,t,state,sent){
 const last=page.locator('.wf-chat-bubble[data-own=true]').last()
 await last.getByRole('img',{name:t('Enviado','Sent'),exact:true}).waitFor()
 state.readThrough=sent.at(-1).sent
 await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
 await last.getByRole('img',{name:t('Leído','Read'),exact:true}).waitFor()
 state.readThrough=0
}
/** The bubble comes and goes with the other person; a new message arrives without waiting for the full refresh. */
async function checkTyping(page,t,state,sent){
 const bubble=page.locator('.wf-chat-typing'),log=page.getByRole('log')
 const start=state.told.length
 await page.locator('.wf-chat-composer textarea').fill('Escribo')
 await page.locator('.wf-chat-composer textarea').fill('')
 for(let i=0;i<40&&state.told.length<start+2;i++)await page.waitForTimeout(50)
 assert.deepEqual(state.told.slice(start),[true,false],'The other side hears when writing starts and stops')
 state.typing=true;await bubble.waitFor()
 assert.equal(await page.locator('.wf-thread-who small').innerText(),t('Escribiendo…','Typing…'))
 const [dots,area]=[await bubble.boundingBox(),await log.boundingBox()]
 assert(dots.y+dots.height<=area.y+area.height+1,'The bubble is in view')
 assert.equal(await bubble.locator('i').first().evaluate(el=>getComputedStyle(el).animationName),'none','Reduced motion keeps the dots still')
 const last=sent.at(-1),id=crypto.randomUUID()
 state.typing=false;sent.push({slug:last.slug,id,sender:last.sender==='consumer'?'business':'consumer',text:'Llegó en vivo',sent:Date.now()})
 await log.getByText('Llegó en vivo',{exact:true}).waitFor({timeout:6000});await bubble.waitFor({state:'detached'})
 sent.splice(sent.findIndex(m=>m.id===id),1)
}
/** Records a tone, listens to it, discards one and sends another. */
async function checkVoice(page,t){
 const chat=page.locator('.wf-chat-thread'),field=chat.locator('textarea'),mic=chat.getByRole('button',{name:t('Grabar mensaje de voz','Record voice message')})
 const send=chat.getByRole('button',{name:t('Enviar','Send'),exact:true}),form=chat.locator('.wf-voice-form'),stop=form.getByRole('button',{name:t('Terminar grabación','Stop recording')})
 await mic.waitFor();await field.fill('a');await send.waitFor();assert.equal(await mic.count(),0,'With text, the button sends');await field.fill('')
 const count=await chat.locator('.wf-chat-bubble[data-file=voice]').count()
 await mic.click();await form.getByText('0:01',{exact:true}).waitFor()
 for(const button of await form.getByRole('button').all()){const box=await button.boundingBox();assert(box.width>=44&&box.height>=44,'Voice buttons are easy to touch')}
 assert.notEqual(await form.locator('.wf-voice-drop').evaluate(el=>getComputedStyle(el).color),'rgb(255, 255, 255)','The trash can is visible on a light bar')
 await noOverflow(page);await stop.click()
 const listen=form.getByRole('button',{name:t('Escuchar mensaje de voz','Play voice message')});await listen.click()
 await form.getByRole('button',{name:t('Pausar','Pause')}).waitFor();await listen.waitFor()
 await form.getByRole('button',{name:t('Descartar audio','Discard audio')}).click();await field.waitFor()
 assert.equal(await page.evaluate(()=>window.qaMicrophone.getTracks().every(track=>track.readyState==='ended')),true,'The microphone is released')
 assert.equal(await chat.locator('.wf-chat-bubble[data-file=voice]').count(),count,'Discarding sends nothing')
 await mic.click();await form.getByText('0:01',{exact:true}).waitFor();await send.click()
 const bubble=chat.locator('.wf-chat-bubble[data-file=voice]').last();await bubble.waitFor();await field.waitFor()
 assert(await bubble.locator('.wf-voice-wave i').evaluateAll(bars=>bars.length===40&&bars.some(bar=>bar.style.height!==bars[0].style.height)||bars.every(bar=>bar.offsetHeight>5)),'The sound is drawn')
 await bubble.getByRole('button',{name:t('Escuchar mensaje de voz','Play voice message')}).click();await bubble.getByRole('button',{name:t('Pausar','Pause')}).waitFor()
 await bubble.getByRole('button',{name:t('Escuchar mensaje de voz','Play voice message')}).waitFor()
 await noOverflow(page)
 // Hold to record and let go to send; sliding away cancels; a short hold goes on hands-free.
 const voices=chat.locator('.wf-chat-bubble[data-file=voice]'),held=chat.locator('.wf-voice-hold'),before=await voices.count()
 const finger=page.viewportSize().width<=600?await page.context().newCDPSession(page):null
 const touch=(type,x,y)=>finger.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]})
 const down=async()=>{const box=await mic.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;if(finger)await touch('touchStart',x,y);else{await page.mouse.move(x,y);await page.mouse.down()}await held.waitFor();return box}
 const up=()=>finger?touch('touchEnd'):page.mouse.up()
 const box=await down();await held.getByText('0:01',{exact:true}).waitFor();await noOverflow(page)
 for(const left of [30,60,120])await(finger?touch('touchMove',box.x-left,box.y+20):page.mouse.move(box.x-left,box.y+20));await field.waitFor();await up()
 await page.waitForTimeout(150);assert.equal(await form.count(),0,'Sliding away cancels');assert.equal(await voices.count(),before)
 await down();await up();await form.getByText('0:01',{exact:true}).waitFor()
 await page.keyboard.press('Escape');await field.waitFor();assert.equal(await voices.count(),before,'Escape discards')
 await down();await held.getByText('0:01',{exact:true}).waitFor();await up();await voices.nth(before).waitFor();await field.waitFor()
 assert.equal(await page.evaluate(()=>window.qaMicrophone.getTracks().every(track=>track.readyState==='ended')),true,'The microphone is released after a hold')
 // Keyboard: Alt+R records, Enter or Alt+R sends.
 await field.focus();await page.keyboard.press('Alt+KeyR');await form.getByText('0:01',{exact:true}).waitFor();await page.keyboard.press(page.viewportSize().width>900?'Enter':'Alt+KeyR')
 await voices.nth(before+1).waitFor();await field.waitFor();assert.equal(await field.inputValue(),'')
}
async function checkFilesAndEmoji(page,t){
 const chat=page.locator('.wf-chat-thread'),last=chat.locator('.wf-chat-bubble[data-own=true]').last(),send=chat.getByRole('button',{name:t('Enviar','Send'),exact:true}),field=chat.locator('form textarea')
 // Emojis are typed where the cursor is, and the device draws them.
 await field.fill('Hola');await chat.getByRole('button',{name:'Emojis',exact:true}).click()
 const panel=chat.locator('.wf-emoji');await panel.locator('.wf-emoji-grid button').first().waitFor()
 assert(await panel.locator('.wf-emoji-grid button').count()>1700,'The whole emoji set of a phone')
 await panel.getByRole('searchbox').fill(t('corazón rojo','red heart'));await panel.locator('.wf-emoji-grid button').first().click()
 assert.equal(await field.inputValue(),'Hola❤️')
 const box=await panel.boundingBox(),form=await chat.locator('form').boundingBox(),view=page.viewportSize()
 if(view.width>900){
  assert(box.y>=0&&box.y+box.height<=form.y&&box.x+box.width<=view.width&&box.width<=500,'Next to the list the emojis are a small window above the text field')
  await page.keyboard.press('Escape');await panel.waitFor({state:'detached'});await chat.getByRole('button',{name:'Emojis',exact:true}).click();await panel.waitFor()
 }else assert(Math.abs(box.y+box.height-view.height)<=2&&Math.abs(form.y+form.height-box.y)<=2,'The emojis open under the text field, inside the screen')
 await noOverflow(page)
 await panel.getByRole('button',{name:t('Borrar','Delete'),exact:true}).click();assert.equal(await field.inputValue(),'Hola','An emoji is erased whole')
 await chat.getByRole('button',{name:t('Cerrar emojis','Close emojis')}).click();await panel.waitFor({state:'detached'})
 // A photo with its caption, a document, and a link.
 await chat.getByLabel(t('Adjuntar','Attach'),{exact:true}).click()
 const menu=await chat.locator('.wf-chat-attach .wf-chat-pop').boundingBox();assert(menu.x>=0&&menu.x+menu.width<=view.width&&menu.y>=0)
 const choosing=page.waitForEvent('filechooser');await chat.getByRole('button',{name:t('Fotos','Photos'),exact:true}).click()
 await (await choosing).setFiles([photoFixture,{name:'factura.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 fixture')},{name:'video.mov',mimeType:'video/quicktime',buffer:Buffer.from('not allowed')}])
 await chat.getByText(t('Ese archivo no se puede enviar','That file cannot be sent')).waitFor()
 // The conversation refreshes by itself; the warning stays until the person does something.
 const refreshed=page.waitForResponse(response=>/marketplace-messages$/.test(new URL(response.url()).pathname)&&response.request().method()==='GET');await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await (await refreshed).finished();await page.waitForTimeout(300)
 assert(await chat.getByText(t('Ese archivo no se puede enviar','That file cannot be sent')).isVisible(),'A refresh does not erase the warning')
 const items=chat.locator('.wf-chat-items li');assert.equal(await items.count(),2,'Only allowed files wait to be sent')
 await field.fill(t('Mira www.example.com/menu.','See www.example.com/menu.'));await send.click();await items.first().waitFor({state:'detached'})
 const paper=last.getByRole('link',{name:/factura\.pdf/});await paper.waitFor();assert.equal(await paper.getAttribute('download'),'factura.pdf')
 const photo=chat.locator('.wf-chat-bubble[data-file=photo]').last(),link=photo.getByRole('link')
 assert.equal(await link.getAttribute('href'),'https://www.example.com/menu');assert.match(await link.getAttribute('rel'),/noopener/)
 await photo.getByRole('button',{name:t('Abrir foto','Open photo')}).click()
 const viewer=page.getByRole('dialog',{name:t('Foto','Photo'),exact:true});await viewer.locator('img').waitFor()
 const shown=await viewer.boundingBox();assert(shown.width>=view.width-1&&shown.height>=view.height-1,'The photo opens full screen')
 await viewer.getByRole('button',{name:t('Cerrar foto','Close photo')}).click();await viewer.waitFor({state:'detached'})
 await field.fill('👍🏽');await send.click();await chat.locator('.wf-chat-bubble[data-large]').waitFor()
 await noOverflow(page)
}
async function checkMessageOptions(bubble) {
 const trigger=bubble.locator('.wf-chat-actions summary')
 await trigger.waitFor() // Appears once the server has the message.
 const bounds=await bubble.boundingBox()
 const button=await trigger.boundingBox()
 assert(bounds&&button&&Math.abs(bounds.x+bounds.width-button.x-button.width)<=2&&Math.abs(bounds.y-button.y)<=2,'Options must sit at the top right of the bubble')
 assert.equal((await trigger.innerText()).trim(),'')
 const icon=trigger.locator('svg.lucide-ellipsis-vertical')
 const glyph=await icon.boundingBox()
 assert(glyph&&glyph.width<=14&&bounds.x+bounds.width-glyph.x-glyph.width<=5&&glyph.y-bounds.y<=10,'Vertical message icon must stay compact against the right edge')
 const minimum=bubble.page().viewportSize().width<=600?44:24
 assert(button.width>=minimum&&button.height>=minimum,'Keep the message action easy to select')
}
try{
 for(const width of widths)for(const theme of ['light','dark'])for(const lang of ['es','en']){
  const es=lang==='es',t=(a,b)=>es?a:b
  const ctx=await browser.newContext({viewport:{width,height:890},reducedMotion:'reduce',serviceWorkers:'block'})
  await ctx.addInitScript(({lang,theme})=>{localStorage.setItem('webfactory-language',lang);localStorage.setItem('webfactory-theme-v2',theme)},{lang,theme})
  const page=await ctx.newPage(),errors=[],uploads=new Map(),uploadBytes=new Map(),inboxState={empty:false,readThrough:0,typing:false,told:[]},privateMessages=[],directMessages=[]
  let review=null,actor='consumer'
  page.on('pageerror',e=>errors.push(String(e)))
  await page.route('**/.netlify/identity/settings',r=>r.fulfill({json:{disable_signup:false}}))
  await page.route('**/.netlify/functions/**',r=>{
   const req=r.request(),u=new URL(req.url()),route=u.pathname.split('/').at(-1),params=u.searchParams
   const data=req.method()==='POST'&&route!=='marketplace-chat-file'?req.postDataJSON():null
   const json=data=>r.fulfill({json:{ok:true,...data}})
   if(route==='portal-session')return json({user:{id:'qa-'+actor,email:actor+'@example.invalid',confirmedAt:'2026-12-01',roles:[],mfa:{required:false}}})
   if(route==='marketplace-profile')return json({profile:{name:'QA consumer',municipality:'Arecibo',needsAcceptance:false,restricted:false,revision:0,favorites:[],following:[]}})
   if(route==='marketplace-reviews'){
    if(data){
     assert.equal(data.id,reviewId);assert.equal(data.scope,actor==='owner'?'owner':'experiences')
     if(data.action==='publish'){assert.equal(actor,'consumer');assert.equal(data.rating,1);assert(data.independent);review={id:reviewId,alias:data.alias,text:data.text,rating:1,kind:'booking',status:'published',reply:'',revision:1,resolved:false}}
     else if(data.action==='message')privateMessages.push({id:data.messageId,sender:actor==='owner'?'business':'consumer',text:data.text,sent:Date.now()})
     else if(data.action==='reply'){assert.equal(actor,'owner');review={...review,reply:data.text,revision:review.revision+1}}
     else if(data.action==='resolve'){assert.equal(actor,'owner');review={...review,resolved:true,revision:review.revision+1}}
     else throw Error('Unexpected review change')
     return json({})
    }
    if(params.has('id'))return json({messages:privateMessages,expiresAt:Date.now()+86400000})
    if(params.get('scope')==='owner')return json({reviews:review?[review]:[]})
    return json({experiences:[{id:reviewId,name:site.business.name,item:'QA service',kind:'booking',date:'2026-12-01T12:00:00Z',review}]})
   }
   if(route==='client-asset'&&params.get('key')==='qa-logo')return r.fulfill({contentType:'image/svg+xml',body:qaLogo})
   if(route==='marketplace-chat-file'&&params.has('photo'))return r.fulfill({contentType:'image/svg+xml',body:qaPerson})
   if(route==='marketplace-chat-file'){
    const id=params.get('messageId')
    if(req.method()==='POST'){
     const body=uploadBytes.get(id),name=params.get('name'),voice=params.has('seconds'),photo=!voice&&!/\.pdf$/.test(name)
     assert(body?.length&&body.length<=4*1024*1024)
     if(voice){
      const seconds=Number(params.get('seconds')),wave=params.get('wave');assert(seconds>=1&&seconds<=3);assert.match(wave,/^\d{40}$/)
      uploads.set(id,{body,file:{kind:'voice',name,type:name.endsWith('.m4a')?'audio/mp4':'audio/webm',size:body.length,seconds,wave}})
      return json({})
     }
     if(photo)assert.equal(body.readUInt16BE(0),0xffd8,'Photos leave the device as reduced JPEG')
     uploads.set(id,{body,file:{kind:photo?'photo':'file',name,type:photo?'image/jpeg':'application/pdf',size:body.length,...(photo?{width:1200,height:900}:{})}})
     return json({})
    }
    return r.fulfill({body:uploads.get(id).body,contentType:uploads.get(id).file.type})
   }
   if(route==='marketplace-chat-live'){
    if(data){inboxState.told.push(data.typing);return json({})}
    return json({typing:inboxState.typing,readThrough:inboxState.readThrough,stamp:'qa:'+directMessages.length})
   }
   if(route==='marketplace-messages'){
    if(data?.action==='send'){
     if(actor==='owner'){assert.equal(data.scope,'owner');assert.equal(data.siteId,site.siteId);assert.equal(data.id,threadId)}
     else{assert.equal(data.slug,data.text==='Nuevo contacto QA'?'nuevo-qa':site.slug);assert.equal(data.scope,undefined)}
    }
    if(data?.action==='send')directMessages.push({slug:data.slug||site.slug,id:data.messageId,sender:actor==='owner'?'business':'consumer',text:data.text,...(data.file?{file:uploads.get(data.messageId).file}:{}),sent:Date.now()})
    if(data?.action==='edit'||data?.action==='delete'){
     const message=directMessages.find(m=>m.id===data.messageId)
     assert.equal(message.sender,actor==='owner'?'business':'consumer')
     Object.assign(message,data.action==='edit'?{edited:true,text:data.text}:{deleted:true,text:''})
    }
    if(data)return json({})
    if(params.get('scope')==='inbox'&&inboxState.empty)return json({conversations:[]})
    if(params.get('scope')==='inbox'||params.get('scope')==='owner'&&!params.get('id'))return json({conversations:[{id:threadId,name:actor==='owner'?'QA consumer':site.business.name,slug:site.slug,image:portrait(actor),unread:1,updatedAt:Date.now()}]})
    return json({messages:directMessages.filter(m=>m.slug===(params.get('slug')||site.slug)),generation:'qa',image:params.get('slug')==='nuevo-qa'?'':portrait(actor),readThrough:inboxState.readThrough,expiresAt:Date.now()+86400000,nextBefore:null,reference:{siteId:site.siteId,id:threadId}})
   }
   if(route==='marketplace-audience'){
    const previous=params.get('week')==='previous',start=previous?'2026-11-29':'2026-12-06'
    const days=Array.from({length:7},(_,i)=>new Date(Date.parse(start)+86400000*i).toISOString().slice(0,10))
    const totals={visits:6,chats:1,orders:1,bookings:1,gained:2,lost:1,likes:1,saved:0,calls:0,whatsapp:1,directions:2,starts:1}
    return json({since:Date.parse('2026-11-21'),days,totals,prior:{gained:1,lost:0},followers:2,favorites:1,sources:{feed:2,search:2,promotion:1,profile:1},promotions:[{id:'promo',label:'QA offer',...totals}],locations:[{id:'branch',label:'Arecibo',...totals}]})
   }
   if(route==='client-admin')return json(params.has('siteId')?{site,membership:{role:'owner',capabilities:siteRoleCapabilities('owner')},posOperations:{cashierEnabled:true,displayEnabled:true,profile:'auto',revision:0}}:{sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name,status:'published'}]})
   if(route==='marketplace-directory')return json({entries:[{slug:'nuevo-qa',name:'Nuevo QA',category:'Barber',categoryLabel:'Barber',municipalities:[],locations:[],services:[],galleryUrls:[]}],truncated:false})
   if(req.method()!=='GET')throw Error('Unexpected mutation: '+route)
   return json({records:[],orders:[],bookings:[],receipts:[],customers:[],analytics:{},offers:[],ads:[],campaigns:[]})
  })
  // WebKit does not show file bodies to the test runner: read them as the page sends them.
  await ctx.exposeFunction('qaUpload',(id,base64)=>{uploadBytes.set(id,Buffer.from(base64,'base64'))})
  // A tone in place of a real microphone.
  await ctx.addInitScript(()=>{
   if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=async()=>{
    const sound=new AudioContext(),tone=sound.createOscillator(),out=sound.createMediaStreamDestination();tone.connect(out);tone.start();await sound.resume()
    return window.qaMicrophone=out.stream
   }
  })
  await ctx.addInitScript(()=>{
   const send=window.fetch
   window.fetch=async(url,options)=>{
    if(String(url).includes('marketplace-chat-file?')&&options?.body){
     const base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(options.body)})
     await window.qaUpload(new URL(url,location.href).searchParams.get('messageId'),base64)
    }
    return send(url,options)
   }
  })
  try{
   await page.goto(origin+'/cuenta#resenas',{waitUntil:'domcontentloaded'})
   await page.getByRole('button',{name:t('Reseñar mi visita','Review my visit')}).click()
   const detail=page.locator('#wr-detail')
   await detail.getByRole('radio',{name:'1 / 5',exact:true}).check()
   await detail.locator('textarea').fill('Comentario privado de prueba no; esta reseña pública verifica una visita.')
   await detail.locator('input[name=independent]').check()
   await detail.getByRole('button',{name:t('Publicar reseña','Publish review'),exact:true}).click()
   await detail.getByRole('button',{name:t('Enviar mensaje privado','Send private message'),exact:true}).waitFor()
   await detail.locator('textarea').fill('Mensaje privado de reseña QA')
   await detail.getByRole('button',{name:t('Enviar mensaje privado','Send private message'),exact:true}).click()
   await detail.getByRole('log').getByText('Mensaje privado de reseña QA',{exact:false}).waitFor()
   await noOverflow(page)
   // A first visit has no conversations yet: its only button must be readable.
   inboxState.empty=true
   const phone=engine==='chromium'?await ctx.newCDPSession(page):null
   await phone?.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:59,bottom:34}})
   await page.goto(origin+'/cuenta#mensajes')
   const start=page.locator('.cc-empty button');await start.waitFor()
   assert.equal(await start.evaluate(el=>getComputedStyle(el).color),'rgb(255, 255, 255)','White letters on the blue button')
   const gaps=await page.evaluate(()=>{const box=q=>document.querySelector(q)?.getBoundingClientRect(),nav=box('.mk-bottom-nav');return {card:box('.cc-empty').top-box('.mc-messages-head').bottom,nav:nav?.height?innerHeight-nav.bottom:0}})
   assert(gaps.card>=12,'The first message card is apart from the title');assert(Math.abs(gaps.nav)<1,'The tabs reach the bottom of the screen')
   await phone?.send('Emulation.setSafeAreaInsetsOverride',{insets:{}})
   inboxState.empty=false;await page.reload()
   const inbox=page.locator('.wf-private-chat')
   await inbox.waitFor()
   assert.equal(await page.locator('.mc-profile').count(),0)
   const layout=await inbox.evaluate(el=>{
    const screen=el.closest('main'),style=getComputedStyle(el)
    return {width:screen.clientWidth,height:screen.clientHeight,viewport:[innerWidth,innerHeight],radius:style.borderRadius,
     screenColor:getComputedStyle(screen).backgroundColor,inboxColor:style.backgroundColor}
   })
   assert.deepEqual([layout.width,layout.height],layout.viewport)
   assert.equal(layout.radius,'0px')
   assert.equal(layout.inboxColor,layout.screenColor)
   const search=inbox.getByRole('searchbox',{name:t('Buscar contactos','Search contacts'),exact:true})
   await search.focus();assert(await search.evaluate(el=>['none','0px'].some(value=>[getComputedStyle(el).outlineStyle,getComputedStyle(el).outlineWidth].includes(value))),'Only the rounded search box is outlined')
   await search.fill('sin coincidencias');assert.equal(await inbox.locator('.wf-inbox-row').count(),0);await search.fill('Faro')
   await inbox.getByRole('button',{name:t('Editar','Edit'),exact:true}).click()
   await inbox.locator('.wf-inbox-row').click()
   await inbox.getByRole('button',{name:t('Listo','Done'),exact:true}).click()
   await inbox.getByRole('group',{name:t('Filtrar conversaciones','Filter conversations')}).getByRole('button',{name:t('Fijadas','Pinned'),exact:true}).click()
   await inbox.locator('.wf-inbox-row').getByRole('img',{name:t('Chat fijado','Pinned chat')}).waitFor()
   await inbox.getByRole('button',{name:t('Nuevo mensaje','New message')}).click()
   const compose=inbox.getByRole('dialog')
   for(const name of [t('Cerrar','Close'),t('Elegir contacto','Choose contact')]){
    const icon=compose.getByRole('button',{name,exact:true}),box=await icon.boundingBox()
    assert(box.width>=44&&box.height>=44,name+' is easy to touch')
    assert.deepEqual(await icon.evaluate(el=>{const style=getComputedStyle(el);return[style.borderTopWidth,style.backgroundColor]}),['0px','rgba(0, 0, 0, 0)'],name+' has no circle')
   }
   await compose.getByRole('textbox',{name:t('Para','To'),exact:true}).fill('nuevo')
   await compose.getByRole('button',{name:/Nuevo QA/}).click()
   await compose.locator('textarea').fill('Nuevo contacto QA')
   await compose.getByRole('button',{name:t('Enviar','Send'),exact:true}).click()
   await inbox.getByRole('log').getByText('Nuevo contacto QA',{exact:true}).waitFor()
   if(width<=900)await inbox.getByRole('button',{name:t('Volver a conversaciones','Back to conversations')}).click()
   await checkPortrait(page.locator('.wf-inbox-row').first(),true)
   await page.locator('.wf-private-chat').getByRole('button',{name:/Faro Norte QA/}).click()
   await checkPortrait(page.locator('.wf-thread-head'),true)
   await page.locator('.wf-chat-thread textarea').fill('Mensaje directo QA')
   await page.locator('.wf-chat-thread form > button').click()
   await page.getByRole('log').getByText('Mensaje directo QA',{exact:true}).waitFor()
   if(width<=900)await checkKeyboard(page)
   await noOverflow(page)
   await checkMessageOptions(page.locator('.wf-chat-bubble[data-own=true]').last())
   await checkSeen(page,t,inboxState,directMessages)
   await checkTyping(page,t,inboxState,directMessages)
   if(engine==='chromium'&&es===(theme==='light'))await checkVoice(page,t)
   await checkFullScreen(page)
   assert.equal(await page.locator('.mk-bottom-nav').isVisible(),false,'The conversation owns the bottom of the screen')
   actor='owner'
   await page.goto(origin+'/client-admin')
   await page.locator('.gd-root').waitFor({timeout:10000}).catch(async e=>{console.error(await page.locator('body').innerText(),errors);throw e});
   const audience=page.locator('.wf-audience')
   await page.getByRole('button',{name:t('Ver audiencia','View audience')}).click()
   await audience.getByText('QA offer',{exact:true}).waitFor()
   await audience.getByRole('combobox',{name:t('Semana','Week'),exact:true}).selectOption('previous')
   await audience.getByText('Arecibo',{exact:true}).waitFor()
   await noOverflow(page)
   await audience.getByRole('button',{name:t('Reseñas','Reviews')}).click()
   const reviews=page.locator('.wf-reviews')
   await reviews.getByRole('button',{name:t('Requieren atención','Need attention'),exact:true}).click()
   await reviews.getByRole('button',{name:t('Abrir reseña','Open review'),exact:true}).click()
   await detail.getByRole('log').getByText('Mensaje privado de reseña QA',{exact:false}).waitFor()
   await detail.getByRole('button',{name:t('Respuesta pública','Public reply'),exact:true}).click()
   await detail.locator('textarea').fill('Respuesta pública de prueba')
   await detail.getByRole('button',{name:t('Publicar respuesta','Publish reply'),exact:true}).click()
   await detail.getByText('Respuesta pública de prueba',{exact:true}).waitFor()
   await detail.getByRole('button',{name:t('Marcar como atendida','Mark as addressed'),exact:true}).click()
   await reviews.getByText(t('No hay reseñas en esta sección.','No reviews in this section.'),{exact:true}).waitFor()
   await noOverflow(page)
   if(!await page.locator('.gd-navigation').isVisible())await page.locator('.gd-menu-toggle').click()
   await page.locator('.gd-navigation').getByRole('button',{name:/^(Mensajes|Messages)( \(\d+\))?$/}).click()
   await page.locator('.wf-private-chat .wf-inbox-row').waitFor()
   assert.equal(await page.locator('.g-topbar').isVisible(),false,'Messages take the whole portal screen')
   assert.equal(await page.locator('.g-dock').isVisible(),true,'The list keeps the way back to the other sections')
   await checkPortrait(page.locator('.wf-inbox-row').first(),false)
   await page.locator('.wf-private-chat').getByRole('button',{name:/QA consumer/}).click()
   await checkPortrait(page.locator('.wf-thread-head'),false)
   await page.getByRole('log').getByText('Mensaje directo QA',{exact:true}).waitFor()
   await checkFullScreen(page)
   assert.equal(await page.locator('.g-dock').isVisible(),width>900)
   assert.equal(await page.locator('#mensajes').evaluate(el=>el.matches(':popover-open')),width<=900,'On phones no portal frame can clip the conversation')
   if(width<=900)await checkKeyboard(page)
   const writer=page.locator('.wf-chat-thread form textarea')
   const oneLine=(await writer.boundingBox()).height
   await writer.fill('Uno\nDos\nTres\nCuatro');assert((await writer.boundingBox()).height>oneLine*1.6,'The text field grows with the message')
   await writer.fill('Respuesta privada QA')
   await writer.press('Enter')
   await page.getByRole('log').getByText('Respuesta privada QA',{exact:true}).waitFor()
   const own=page.locator('.wf-chat-bubble[data-own=true]').last()
   await checkMessageOptions(own)
   await checkSeen(page,t,inboxState,directMessages)
   assert.match(await page.locator('.wf-thread-head').evaluate(el=>getComputedStyle(el).backdropFilter),/blur/,'The portal chat is glass over the wallpaper')
   assert.deepEqual(await own.evaluate(el=>{const c=getComputedStyle(el);return [c.borderTopWidth,c.boxShadow,c.outlineStyle]}),['0px','none','none'],'Bubbles stay plain')
   const height=(await own.boundingBox()).height
   assert.equal(await writer.inputValue(),'','Sending empties the text field')
   // Holding the message down opens the same menu as its button.
   await own.locator('p').dispatchEvent('touchstart');await own.locator('.wf-chat-pop').waitFor();await own.locator('p').dispatchEvent('touchend')
   await page.keyboard.press('Escape');assert.equal(await own.locator('.wf-chat-pop').isVisible(),false)
   await own.getByLabel(t('Opciones del mensaje','Message options'),{exact:true}).click()
   const pop=await own.locator('.wf-chat-pop').boundingBox()
   assert.equal((await own.boundingBox()).height,height,'The menu floats instead of stretching the message')
   assert(pop.x>=0&&pop.x+pop.width<=width&&pop.y>=0&&pop.y+pop.height<=890,'The menu stays on screen')
   await own.getByRole('button',{name:t('Editar','Edit'),exact:true}).click()
   assert.equal(await own.locator('.wf-chat-actions').evaluate(menu=>menu.open),false,'Selecting Edit closes the message menu')
   const correction=page.getByRole('textbox',{name:t('Editar mensaje','Edit message'),exact:true})
   assert.equal(await correction.inputValue(),'Respuesta privada QA')
   await correction.fill('Respuesta corregida')
   await page.locator('.wf-private-chat').getByRole('button',{name:t('Guardar','Save'),exact:true}).click()
   await own.getByText(t('Editado','Edited'),{exact:true}).waitFor()
   await own.getByText('Respuesta corregida',{exact:true}).waitFor()
   await own.getByLabel(t('Opciones del mensaje','Message options'),{exact:true}).click()
   page.once('dialog',dialog=>dialog.accept())
   await own.getByRole('button',{name:t('Eliminar para ambos','Delete for both')}).click()
   await own.getByText(t('Mensaje eliminado','Message deleted'),{exact:true}).waitFor()
   await checkTyping(page,t,inboxState,directMessages)
   if(engine==='chromium'&&es===(theme==='light'))await checkVoice(page,t)
   await checkFilesAndEmoji(page,t)
   page.once('dialog',dialog=>dialog.accept())
   await page.getByLabel(t('Opciones del chat','Chat options'),{exact:true}).click()
   await page.getByRole('button',{name:t('Eliminar chat para mí','Delete chat for me')}).click()
   await page.locator('.wf-inbox-row').first().waitFor()
   assert.equal(await page.locator('.wf-private-chat').getByText('Mensaje privado de reseña QA',{exact:true}).count(),0)
   await page.locator('.g-dock__item').first().click()
   await page.locator('.g-topbar').waitFor() // Leaving messages brings the portal frame back.
   await noOverflow(page)
   assert.deepEqual(errors,[])
   console.log('PASS verified reviews, owner triage and replies, separate private conversations',engine,width,theme,lang)
  }finally{await ctx.close()}
 }
}finally{await browser.close();if(server)await new Promise(resolve=>server.httpServer.close(resolve))}
