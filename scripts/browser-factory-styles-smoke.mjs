// Factory AI with every page style: the answer goes through the real server rules and the preview wears the style with the owner's data.
import './qa-report-error.mjs'
import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import {factoryLanguage,factoryTurn,factoryView,installFactoryFixture} from './qa-factory-conversation.mjs'
import {coveredName,weakText} from './qa-readable-text.mjs'
import {finishFactoryProposal} from '../netlify/functions/builder-ai.mjs'
import {sanitizeBuilderRequest} from '../netlify/lib/builder-request.mjs'
import {isFoodBusiness} from '../shared/proposed-extras.mjs'
import {defaultPageStyle,isMusicStyle,pageStyles,pageStylesFor} from '../shared/page-styles.mjs'
const base=process.env.QA_BASE||'http://127.0.0.1:5444',width=Number(process.env.QA_WIDTH||390)
const [part,parts]=(process.env.QA_PART||'1/1').split('/').map(Number),only=process.env.QA_ONLY?.split(',')
const jobs=pageStyles.filter(style=>!only||only.includes(style.id)).filter((_,i)=>i%parts===part-1)
const browser=await(process.env.QA_ENGINE==='webkit'?webkit:chromium).launch()
const inFrame=(frame,check,value)=>frame.locator('body').evaluate((node,[code,arg])=>node.ownerDocument.defaultView.eval('('+code+')')(arg),[check.toString(),value])
async function check(style){
 const slug=style.templates[0],food=isFoodBusiness({templateSlug:slug}),look=style.id,page=await browser.newPage({viewport:{width,height:820},serviceWorkers:'block'});page.setDefaultTimeout(20000)
 const errors=[];let draft,step=0;page.on('pageerror',error=>errors.push(error.message))
 const row=(n,price)=>({type:food?'product':'service',nameEn:'Sample '+n,nameEs:'Muestra '+n,descriptionEn:'Fixture',descriptionEs:'De prueba',price,...(food?{}:{requiresAppointment:true,duration:60})})
 const other=pageStylesFor(slug).find(entry=>entry.id!==look).id
 await installFactoryFixture(page,async body=>{
  draft=body.current;assert.equal(draft.design.templateSlug,slug)
  const answer=[{reply:'Primera versión lista.',business:{nameEn:'The Sample House',nameEs:'La Casa de Muestra',phone:'787-555-0100',address:'Calle 1, Ponce'},catalog:[row(1,10),row(2,20),food?row(3,30):{...row(3,30),type:'product',requiresAppointment:false,duration:0}],features:food?{cart:true}:{bookings:true}},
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
