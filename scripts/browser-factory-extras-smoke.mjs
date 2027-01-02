// Factory AI proposes what guests can change in each dish; the owner confirms the prices before creating the page.
import './qa-report-error.mjs'
import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import {factoryLanguage,factoryTheme,factoryTurn,factoryView,installFactoryFixture} from './qa-factory-conversation.mjs'
import {weakText} from './qa-readable-text.mjs'
import {finishFactoryProposal} from '../netlify/functions/builder-ai.mjs'
const base=process.env.QA_BASE||'http://127.0.0.1:5444'
const widths=(process.env.QA_WIDTHS||'320,390,1440').split(',').map(Number)
const browser=await(process.env.QA_ENGINE==='webkit'?webkit:chromium).launch()
const dish=(nameEn,nameEs,price)=>({type:'product',nameEn,nameEs,descriptionEn:'Fixture',descriptionEs:'Prueba',price})
const answers=[
 {reply:'Propuse qué se puede cambiar en cada plato.',business:{nameEn:'Fixture Grill',nameEs:'Parrilla de Prueba',contactName:'Fixture Owner',email:'fixture@example.invalid',slug:'parrilla-prueba'},features:{cart:true,bookings:false,form:false},payments:{methods:{inPerson:true,stripe:false,ath:false},productPayment:'in_person'},policies:{privacy:'Prueba',terms:'Prueba',refund:'Prueba'},
  catalog:[dish('Burger','Hamburguesa',12),dish('Taco','Taco',9),dish('Lemonade','Limonada',4)],
  extras:[{for:[0],kind:'choose',nameEn:'How it is cooked',nameEs:'Término de la carne',options:[['Medium','Término medio',null],['Well done','Bien cocida',null]]},
   {for:[0,1],kind:'remove',options:[['No onion','Sin cebolla',null],['No cheese','Sin queso',null]]},
   {for:[0,1],kind:'add',options:[['Extra cheese','Queso extra',1],['Bacon','Tocineta',2],['Avocado','Aguacate',null]]}]},
 {reply:'Añadí opciones a la limonada.',extras:[{for:['Limonada'],kind:'remove',options:[['No ice','Sin hielo',null]]}]},
]
try{
 await Promise.all(widths.map(async width=>{
  const context=await browser.newContext({viewport:{width,height:820},serviceWorkers:'block',deviceScaleFactor:process.env.QA_SHOTS?2:1}),page=await context.newPage();page.setDefaultTimeout(15000)
  const errors=[],sent=[];page.on('pageerror',error=>errors.push(error.message))
  const shot=name=>process.env.QA_SHOTS&&page.screenshot({path:`${process.env.QA_SHOTS}/fx-${name}-${width}.png`})
  const readable=async(selector,what)=>{const bad=await page.evaluate(weakText,selector);assert.deepEqual(bad,[],`${width} ${what}`)}
  await installFactoryFixture(page,async(body,turn)=>{
   sent.push(body)
   const answer=structuredClone(answers[turn-1]),{catalog}=body.current
   for(const row of answer.extras)row.for=row.for.map(target=>typeof target==='string'?catalog.find(item=>item.nameEs===target).id:target)
   // The real server rules decide which prices count.
   return finishFactoryProposal({language:'es',summaryEn:'',summaryEs:'',...answer},body.current,{conversation:true,stated:body.prompt})
  })
  let order=null
  await page.route('**/.netlify/functions/request-saas-site',route=>{order=route.request().postDataJSON().orderData;return route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({ok:false,message:'Fixture stop'})})})
  await page.goto(base+'/builder?template=sazon-en-ruedas&estilo=papel');await page.locator('.factory-template').waitFor();await factoryLanguage(page,'es')
  const box=page.locator('.factory-messages .wf-food-extras')
  assert.equal(await box.count(),0,'Nothing to confirm before there is a menu')
  await factoryTurn(page,'Hamburguesa $12, taco $9 y limonada $4. El queso extra cuesta $1.','Propuse qué se puede cambiar en cada plato.')
  await box.waitFor();assert.match(await box.locator('summary').innerText(),/2 precios por confirmar/)
  await box.locator('summary').click()
  const extra=name=>box.locator(`[data-extra="${name}"]`),price=name=>extra(name).locator('input')
  assert.equal(await price('Queso extra').inputValue(),'1','The price the owner wrote is already there')
  assert.equal(await price('Tocineta').inputValue(),'','A price the owner never wrote is left open')
  assert.match(await extra('Tocineta').innerText(),/En 2 platos/)
  for(const control of await box.locator('summary,input,button,select').all()){const size=await control.boundingBox();assert.ok(size.height>=44&&size.width>=44,'Touch target '+await control.innerText().catch(()=>''))}
  for(const theme of ['dark','light']){await factoryTheme(page,theme);await readable('.factory-messages .wf-food-extras',theme)}
  await box.evaluate(node=>node.scrollIntoView({block:'start'}));await shot('precios')
  // The dish opens with its choices in the live preview.
  if(width<768)await factoryView(page,'preview')
  const frame=page.frameLocator('iframe.wf-template-preview-frame'),card=frame.locator('.ag-cover button').filter({hasText:/^Hamburguesa/})
  await card.click();const detail=frame.locator('.template-detail-modal');await detail.waitFor()
  assert.equal(await detail.locator('.wf-modifier-group').count(),3)
  await detail.locator('[data-modifier-toggle]').last().click();assert.match(await detail.innerText(),/Aguacate\s*Por confirmar/);await shot('plato')
  assert.deepEqual(await detail.evaluate((node,check)=>node.ownerDocument.defaultView.eval('('+check+')')('.template-detail-modal'),weakText.toString()),[],'The choices of the dish are easy to read in the preview')
  for(const option of await detail.locator('.wf-modifier-group button').all())assert.ok(await option.evaluate(node=>node.offsetWidth>240&&node.offsetHeight>=44),'The choices look like the ones of the published page')
  await detail.locator('.template-modal-close').click();if(width<768)await factoryView(page,'chat')
  // Review stays closed until every price is confirmed or the extra is removed.
  await page.getByRole('button',{name:'Revisar y finalizar'}).click()
  const review=page.locator('.factory-review'),panel=review.locator('.wf-food-extras');await panel.waitFor()
  assert.equal(await panel.evaluate(node=>node.open),true,'The review opens what is missing')
  for(const check of await review.locator('.wf-review-check input').all())await check.check()
  // Erasing a price does not make the extra free; only a written 0 does.
  const cheese=panel.locator('[data-extra="Queso extra"] input');await cheese.fill('');await cheese.blur();assert.equal(await cheese.inputValue(),'1')
  await cheese.fill('0');await cheese.blur();assert.equal(await cheese.inputValue(),'0');assert.match(await panel.locator('[data-extra="Queso extra"]').innerText(),/gratis/);await cheese.fill('1')
  const create=review.getByRole('button',{name:'Crear mi cuenta'});assert.ok(await create.isDisabled());assert.match(await review.innerText(),/Confirma el precio de cada extra/)
  await panel.locator('[data-extra="Tocineta"] input').pressSequentially('2.50');assert.equal(await panel.locator('[data-extra="Tocineta"] input').inputValue(),'2.50')
  await panel.evaluate(node=>node.scrollIntoView({block:'start'}));await shot('revision')
  await panel.getByRole('button',{name:'Quitar Aguacate'}).click();assert.equal(await panel.locator('[data-extra]').count(),2)
  assert.doesNotMatch(await review.innerText(),/Confirma el precio de cada extra/)
  // One dish has no choices yet: Factory AI is asked about it from the chat.
  await page.getByRole('button',{name:'Volver al chat'}).click();assert.match(await box.locator('summary').innerText(),/1 de 3 sin opciones/)
  if(!await box.evaluate(node=>node.open))await box.locator('summary').click()
  await box.locator('[data-ask-extras]').click();await page.getByText('Añadí opciones a la limonada.',{exact:true}).waitFor()
  assert.deepEqual(sent[1].current.catalog[0].modifiers.map(group=>group.options.length),[2,2,2]);assert.match(await box.locator('summary').innerText(),/Listo/)
  // The owner can still change one dish by hand.
  await box.locator('.wf-food-dish select').selectOption({label:'Taco'});await box.locator('.wf-modifier-head').first().click()
  await box.getByRole('button',{name:'Quitar Sin queso'}).click();await shot('editar')
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No sideways scroll')
  await page.getByRole('button',{name:'Revisar y finalizar'}).click()
  for(const check of await review.locator('.wf-review-check input').all())await check.check()
  await create.click();await review.getByText('Fixture stop').waitFor()
  assert.deepEqual(order.catalog.map(item=>[item.nameEs,(item.modifiers||[]).map(group=>group.options.map(row=>[row.nameEs,row.price]))]),[
   ['Hamburguesa',[[['Término medio',0],['Bien cocida',0]],[['Sin cebolla',0],['Sin queso',0]],[['Queso extra',1],['Tocineta',2.5]]]],
   ['Taco',[[['Sin cebolla',0]],[['Queso extra',1],['Tocineta',2.5]]]],['Limonada',[[['Sin hielo',0]]]]])
  assert.deepEqual(errors,[]);await context.close();console.log('PASS Factory AI extras',width)
 }))
}finally{await browser.close()}
