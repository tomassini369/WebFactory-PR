// A template chosen in the gallery reaches Factory AI: the design is ready and only the owner's content is missing.
import './qa-report-error.mjs'
import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import {factoryLanguage,factoryTurn,factoryView,installFactoryFixture} from './qa-factory-conversation.mjs'
const base=process.env.QA_BASE||'http://127.0.0.1:5444'
const widths=(process.env.QA_WIDTHS||'320,390,1440').split(',').map(Number)
const timeout=15000
const browser=await(process.env.QA_ENGINE==='webkit'?webkit:chromium).launch()
try{
 await Promise.all(widths.map(async width=>{
  const page=await browser.newPage({viewport:{width,height:820},serviceWorkers:'block'})
  page.setDefaultTimeout(timeout)
  const shot=name=>process.env.QA_SHOTS&&page.screenshot({path:`${process.env.QA_SHOTS}/${name}-${width}.png`})
  const sent=[]
  await installFactoryFixture(page,body=>{
   sent.push({chosen:body.templateChosen,slug:body.current.design.templateSlug,catalog:body.current.catalog.length})
   return {language:'es',reply:'Seguimos con tu horario.',business:{nameEn:'Barbería Ejemplo',nameEs:'Barbería Ejemplo'},catalog:[{type:'service',nameEn:'Haircut',nameEs:'Recorte',price:20,requiresAppointment:true,duration:30}]}
  })
  await page.goto(base+'/templates/northline-barber')
  const link=page.locator('a[href="/builder?template=northline-barber&estilo=poste"]').last()
  await link.waitFor({state:'attached'});await page.goto(base+await link.getAttribute('href'))
  const bar=page.locator('.factory-template');await bar.waitFor();await factoryLanguage(page,'es')
  assert.match(await bar.textContent(),/Tu plantilla.*Northline/)
  assert.match(await page.locator('.factory-welcome').textContent(),/El diseño ya está/)
  assert.match(await bar.locator('summary').textContent(),/0 de 6/)
  await shot('chat')
  const frame=page.frameLocator('iframe.wf-template-preview-frame')
  await factoryView(page,'preview');await frame.locator('.ag-poste .ag-cover').waitFor()
  assert.match(await frame.locator('.template-site').textContent(),/Tu negocio/,'The page is visible before the first message')
  await shot('preview');await factoryView(page,'chat')
  await factoryTurn(page,'Soy Barbería Ejemplo, recorte $20','Seguimos con tu horario.')
  assert.deepEqual(sent[0],{chosen:true,slug:'northline-barber',catalog:0},'The template travels with the first message, without sample items')
  assert.match(await bar.locator('summary').textContent(),/1 de 6/)
  await bar.locator('summary').click();await shot('steps')
  for(const target of [bar.locator('summary'),bar.locator('.factory-template-change')])assert.ok((await target.boundingBox()).height>=44)
  // Changing the template keeps what the owner already wrote, and can be undone.
  await bar.locator('.factory-template-change select').selectOption('mesa-viva');await bar.locator('.factory-template-change select').selectOption('brisa-cocina')
  assert.match(await bar.locator('summary').textContent(),/1 de/)
  await page.getByRole('button',{name:'Deshacer'}).click();await page.getByRole('button',{name:'Deshacer'}).click()
  assert.equal(await bar.locator('.factory-template-change select').inputValue(),'northline-barber')
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No sideways scroll')
  const plain=await browser.newPage({viewport:{width,height:820},serviceWorkers:'block'})
  await plain.goto(base+'/builder');await plain.locator('.factory-welcome').waitFor()
  assert.equal(await plain.locator('.factory-template').count(),0,'Without a chosen template nothing changes')
  await plain.close();await page.close()
  console.log('PASS factory starts from the chosen template',width)
 }))
}finally{await browser.close()}
