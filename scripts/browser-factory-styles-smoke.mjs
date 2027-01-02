// QA_CUSTOM=1 asks every style for other colours, letters, corners, words and cover instead; 2 changes only the second colour.
// Factory AI with every page style: the answer goes through the real server rules and the preview wears the style with the owner's data.
import './qa-report-error.mjs'
import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import {factoryLanguage,factoryTurn,factoryView,installFactoryFixture} from './qa-factory-conversation.mjs'
import {coveredName,weakText} from './qa-readable-text.mjs'
import {finishFactoryProposal} from '../netlify/functions/builder-ai.mjs'
import {sanitizeBuilderRequest} from '../netlify/lib/builder-request.mjs'
import {pageFonts} from '../shared/page-custom.mjs'
import {isFoodBusiness} from '../shared/proposed-extras.mjs'
import {defaultPageStyle,isMusicStyle,pageStyles,pageStylesFor} from '../shared/page-styles.mjs'
const base=process.env.QA_BASE||'http://127.0.0.1:5444',width=Number(process.env.QA_WIDTH||390)
const [part,parts]=(process.env.QA_PART||'1/1').split('/').map(Number),only=process.env.QA_ONLY?.split(',')
const jobs=pageStyles.filter(style=>!only||only.includes(style.id)).filter((_,i)=>i%parts===part-1)
const browser=await(process.env.QA_ENGINE==='webkit'?webkit:chromium).launch()
const custom=Number(process.env.QA_CUSTOM||0),palettes=[['#fff0f5','#7a1f4b','#b0124f'],['#10241b','#e9dfc4','#f2c14e'],['#f4f4f0','#1b3fae','#e03c1a'],['#1d1033','#5b2a86','#3ee6c1'],['#ffd23f','#123c69','#ac3b61'],['#7d7d7d','#9a9a9a','#8c8c8c']]
const inFrame=(frame,check,value)=>frame.locator('body').evaluate((node,[code,arg])=>node.ownerDocument.defaultView.eval('('+code+')')(arg),[check.toString(),value])
async function check(style){
 const slug=style.templates[0],food=isFoodBusiness({templateSlug:slug}),look=style.id,page=await browser.newPage({viewport:{width,height:820},serviceWorkers:'block'});page.setDefaultTimeout(20000)
 const at=pageStyles.indexOf(style),font=pageFonts[at%pageFonts.length],[main,second,button]=palettes[(at+custom+5)%palettes.length],corners=['square','soft','round'][at%3]
 const want={second,...(custom===1?{main,button}:{}),font:font.id,corners,title:['small','normal','large'][(at>>1)%3],side:(at+custom)%2?'swap':'normal',cover:at%3===1?'photo':'object',hide:['gallery'],texts:{headline:['Words of the owner','Palabras de quien manda'],book:['Save my spot','Aparta tu espacio'],browse:['See everything','Mira todo']}}
 const errors=[];let draft,step=0;page.on('pageerror',error=>errors.push(error.message))
 const row=(n,price)=>({type:food?'product':'service',nameEn:'Sample '+n,nameEs:'Muestra '+n,descriptionEn:'Fixture',descriptionEs:'De prueba',price,...(food?{}:{requiresAppointment:true,duration:60})})
 const other=pageStylesFor(slug).find(entry=>entry.id!==look).id
 await installFactoryFixture(page,async body=>{
  draft=body.current;assert.equal(draft.design.templateSlug,slug)
  if(custom&&step===3)return finishFactoryProposal({language:'es',summaryEn:'',summaryEs:'',reply:'Clásico a tu manera.',design:{pageStyle:'classic'},customize:want},body.current,{conversation:true,stated:body.prompt})
  if(custom&&step)return finishFactoryProposal({language:'es',summaryEn:'',summaryEs:'',reply:step++===1?'Lo cambié todo.':'Como al principio.',customize:step===2?want:{reset:['all']}},body.current,{conversation:true,templateChosen:true,stated:body.prompt})
  const answer=[{reply:'Primera versión lista.',business:{nameEn:'The Sample House',nameEs:'La Casa de Muestra',phone:'787-555-0100',address:'Calle 1, Ponce'},catalog:[row(1,10),row(2,20),food?row(3,30):{...row(3,30),type:'product',requiresAppointment:false,duration:0}],features:food?{cart:true}:{bookings:true},team:[{name:'Persona Uno',roleEn:'Host',roleEs:'Atención'},{name:'Persona Dos',roleEn:'Lead',roleEs:'Encargo'}]},
   {reply:'Cambié el estilo.',design:{pageStyle:other}},{reply:'Volví al anterior.',design:{pageStyle:look}},{reply:'Estilo clásico.',design:{pageStyle:'classic'}}][step++]
  return finishFactoryProposal({language:'es',summaryEn:'',summaryEs:'',...answer},body.current,{conversation:true,stated:body.prompt})
 })
 const fail=error=>{error.stack=look+' ('+slug+') '+width+': '+error.stack;throw error}
 try{
  await page.goto(`${base}/builder?template=${slug}&estilo=${look}`);await page.locator('.factory-template').waitFor();await factoryLanguage(page,'es')
  const select=page.locator('.factory-template-look select'),frame=page.frameLocator('iframe.wf-template-preview-frame'),cover=id=>frame.locator('.ag-'+id+' .ag-cover')
  assert.equal(await select.inputValue(),look,'opens with the chosen style')
  await factoryTurn(page,'Precios $10, $20 y $30','Primera versión lista.')
  assert.equal(draft.design.pageStyle,look,'the server knows the style');assert.equal(await select.inputValue(),look,'the style stays after the answer')
  if(width<768)await factoryView(page,'preview')
  await cover(look).locator('h1').waitFor();await frame.locator('body').evaluate(async node=>{await node.ownerDocument.fonts.ready;for(const a of node.ownerDocument.getAnimations())if(a instanceof node.ownerDocument.defaultView.CSSTransition)a.finish()})
  assert.equal((await cover(look).locator('h1').innerText()).replace(/\s+/g,' ').trim().toLowerCase(),'la casa de muestra')
  const text=await frame.locator('.template-site').innerText();assert.match(text,/Muestra 1/i);assert.match(text,/Muestra 3/i,'a product next to services is never hidden');assert.match(text,/787-555-0100/);assert.match(text,/\$\s?10/)
  assert.deepEqual(await inFrame(frame,coveredName),[],'nothing covers the name');assert.deepEqual(await inFrame(frame,weakText,''),[],'every word is easy to read')
  assert.ok(await frame.locator('html').evaluate(node=>node.scrollWidth-node.clientWidth)<=1,'the preview does not scroll sideways')
  if(!food&&!isMusicStyle(look))assert.ok(await frame.locator('[data-do=book]').count()>=1,'the reserve button is there')
  if(process.env.QA_SHOTS)await page.screenshot({path:`${process.env.QA_SHOTS}/fs-${look}-${width}.png`})
  if(custom){
   const before=await frame.locator('.template-site').evaluate(node=>{const style=node.ownerDocument.defaultView.getComputedStyle(node);return style.backgroundColor+style.getPropertyValue('--font')})
   if(width<768)await factoryView(page,'chat')
   await factoryTurn(page,'Cámbialo todo','Lo cambié todo.');if(width<768)await factoryView(page,'preview')
   await frame.locator(`.template-site[data-font=${font.id}]`).waitFor()
   await frame.locator('body').evaluate(async node=>{const doc=node.ownerDocument;await new Promise(done=>doc.defaultView.setTimeout(done,250));await doc.fonts.ready;for(const a of doc.getAnimations())if(a instanceof doc.defaultView.CSSTransition)a.finish()})
   const seen=await frame.locator('.template-site').evaluate(node=>{const view=node.ownerDocument.defaultView,style=view.getComputedStyle(node),title=node.querySelector('.ag-cover h1'),button=node.querySelector('.ag-main');return {bg:style.backgroundColor,h1:view.getComputedStyle(title).fontFamily,loaded:node.ownerDocument.fonts.check('20px '+view.getComputedStyle(title).fontFamily.split(',')[0]),fits:title.scrollWidth<=title.clientWidth+2&&title.getBoundingClientRect().right<=view.innerWidth+1,button:button&&view.getComputedStyle(button).backgroundColor,gallery:node.querySelectorAll('.template-gallery').length}})
   const rgb=hex=>'rgb('+[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(', ')+')'
   if(process.env.QA_SHOTS)await page.screenshot({path:`${process.env.QA_SHOTS}/fc-${look}-${width}.png`})
   if(custom===1)assert.equal(seen.bg,rgb(main),'the page takes the colour');assert.match(seen.h1,new RegExp('PF '+font.id),'the title takes the letters');assert.ok(seen.loaded);assert.ok(seen.fits,'the name fits with the new letters');assert.equal(seen.gallery,0,'the gallery is hidden')
   const words=await frame.locator('.template-site').innerText();assert.match(words,/Palabras de quien manda/i);assert.match(words,/Mira todo/i);if(!food){assert.match(words,/Aparta tu espacio/i);if(!isMusicStyle(look)&&custom===1&&main!=='#7d7d7d')assert.equal(seen.button,rgb(button),'the button takes the colour')}
   assert.deepEqual(await inFrame(frame,coveredName),[],'nothing covers the name');assert.deepEqual(await inFrame(frame,weakText,''),[],'every word is easy to read')
   assert.ok(await frame.locator('html').evaluate(node=>node.scrollWidth-node.clientWidth)<=1,'no sideways scroll')
   assert.equal(draft.design.pageStyle,look,'the style underneath stays')
   if(width<768)await factoryView(page,'chat')
   await factoryTurn(page,'Déjalo como al principio','Como al principio.');if(width<768)await factoryView(page,'preview')
   await frame.locator('.template-site:not([data-font])').waitFor()
   await frame.locator('body').evaluate(node=>{for(const a of node.ownerDocument.getAnimations())if(a instanceof node.ownerDocument.defaultView.CSSTransition)a.finish()})
   assert.equal(await frame.locator('.template-site').evaluate(node=>{const style=node.ownerDocument.defaultView.getComputedStyle(node);return style.backgroundColor+style.getPropertyValue('--font')}),before,'the original comes back whole')
   if(custom===1&&look===defaultPageStyle(slug)){
    step=3;if(width<768)await factoryView(page,'chat')
    await factoryTurn(page,'Usa el diseño original con mis colores','Clásico a tu manera.');if(width<768)await factoryView(page,'preview')
    await frame.locator(`.template-site:not(.ag)[data-font=${font.id}]`).waitFor()
    await frame.locator('body').evaluate(async node=>{const doc=node.ownerDocument;await new Promise(done=>doc.defaultView.setTimeout(done,250));await doc.fonts.ready})
    if(process.env.QA_SHOTS)await page.screenshot({path:`${process.env.QA_SHOTS}/fk-${slug}-${width}.png`})
    assert.match(await frame.locator('h1').first().evaluate(node=>node.ownerDocument.defaultView.getComputedStyle(node).fontFamily),new RegExp('PF '+font.id))
    const words=await frame.locator('.template-site').innerText();assert.match(words,/Palabras de quien manda/i,'classic headline')
    assert.deepEqual(await inFrame(frame,weakText,''),[],'classic is easy to read')
    assert.ok(await frame.locator('html').evaluate(node=>node.scrollWidth-node.clientWidth)<=1,'classic does not scroll sideways')
   }
   assert.deepEqual(errors,[]);return
  }
  // What the chat shows is what the business saves.
  const saved=sanitizeBuilderRequest({draftId:'a'.repeat(22),orderData:{business:{name:'La Casa de Muestra',contactName:'QA',email:'qa@example.invalid'},design:draft.design,catalog:[{type:'product',name:'X',price:1}],payments:{methods:{inPerson:true}}}})
  assert.equal(saved.design.pageStyle,look)
  // Style changes by chat. One style of each template is enough: the path is the same.
  if(look===defaultPageStyle(slug)){
   if(width<768)await factoryView(page,'chat')
   for(const [ask,reply,value] of [['Cambia el estilo','Cambié el estilo.',other],['Vuelve al anterior','Volví al anterior.',look],['Usa el original','Estilo clásico.','classic']]){
    await factoryTurn(page,ask,reply);assert.equal(await select.inputValue(),value)
    if(width<768)await factoryView(page,'preview')
    if(value==='classic'){await frame.locator('.template-site').waitFor();await frame.locator('.ag-cover').waitFor({state:'detached'})}else await cover(value).locator('h1').waitFor()
    assert.match(await frame.locator('.template-site').innerText(),/Muestra 1/i,'the menu or services stay')
    if(width<768)await factoryView(page,'chat')
   }
   await page.getByRole('button',{name:'Deshacer'}).click();assert.equal(await select.inputValue(),look,'undo brings the style back')
  }
  assert.deepEqual(errors,[])
 }catch(error){fail(error)}finally{await page.close()}
}
const bad=[]
try{for(let i=0;i<jobs.length;i+=3)await Promise.all(jobs.slice(i,i+3).map(style=>check(style).catch(error=>bad.push(error))))}finally{await browser.close()}
if(bad.length){for(const error of bad)console.log(error.stack.slice(0,900)+'\n');throw new Error(bad.length+' of '+jobs.length+' styles fail')}
console.log('PASS Factory AI with',jobs.length,'page styles',width)
