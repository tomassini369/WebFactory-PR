import assert from 'node:assert/strict'

// All unrelated browser checks use deterministic provider fixtures, never live metered AI.
export const factoryProposal=(patch={})=>({language:'en',reply:'Fixture reply',summaryEn:'Fixture proposal',summaryEs:'Propuesta de prueba',business:{},design:{},features:{},catalog:[],team:[],questions:[],hours:{},payments:{methods:{}},policies:{},...patch})
export const fixtureBusiness=(name,category='Other')=>({nameEn:name,nameEs:name,category,contactName:'Fixture Owner',email:'fixture@example.invalid'})
export async function installFactoryFixture(page,respond){
 let turns=0
 await page.route('**/api/builder-ai',async route=>{
  const request=route.request()
  assert.equal(request.method(),'POST')
  assert.match(request.headers().accept,/text\/event-stream/)
  const body=request.postDataJSON()
  assert.equal(body.mode,'conversation')
  const proposal=factoryProposal(await respond(body,++turns))
  await route.fulfill({status:200,contentType:'text/event-stream',body:'data: '+JSON.stringify({type:'complete',proposal})+'\n\n'})
 })
}
export async function factoryTurn(page,prompt,reply,via='keyboard'){
 const input=page.locator('vs-prompt').locator('textarea')
 await input.waitFor({state:'visible'})
 await input.click()
 await input.fill(prompt)
 const send=page.locator('vs-prompt').locator('button.tb__send:not(:disabled)')
 await send.waitFor()
 // Capture transport metadata only, never a prompt, payload, media, or credential.
 const network=[]
 const isFactory=request=>new URL(request.url()).pathname==='/api/builder-ai'&&request.method()==='POST'
 const onRequest=request=>{if(isFactory(request))network.push('POST')}
 const onResponse=response=>{if(isFactory(response.request()))network.push('HTTP '+response.status()+' '+(response.headers()['content-type']||'no content-type'))}
 const onFailure=request=>{if(isFactory(request))network.push('request failed: '+(request.failure()?.errorText||'unknown').slice(0,120))}
 page.on('request',onRequest);page.on('response',onResponse);page.on('requestfailed',onFailure)
 try{
  if(via==='button')await send.click();else await input.press('Enter')
  await page.getByText(reply,{exact:true}).waitFor()
 }catch(error){
  const alert=page.locator('.factory-error')
  const alertText=await alert.count()?await alert.first().innerText():'none'
  throw new Error('Fixture reply missing ('+via+'); messages='+await page.locator('.factory-message').count()+', composerEmpty='+(await input.inputValue()==='')+', alert='+alertText+', network='+JSON.stringify(network),{cause:error})
 }finally{page.off('request',onRequest);page.off('response',onResponse);page.off('requestfailed',onFailure)}
 assert.equal(await input.inputValue(),'','Successful turn clears the composer')
}
export async function factoryView(page,view){
 const controls=page.locator('.factory-top .factory-view-controls')
 const names={chat:/^Chat$/,preview:/^(Preview|Vista previa)$/,split:/^(Chat and preview|Chat y vista previa)$/}
 const radio=controls.getByRole('radio',{name:names[view]})
 await radio.locator('..').click()
 await page.locator('.factory-workspace[data-view="'+view+'"]').waitFor()
 assert.equal(await radio.isChecked(),true)
 assert.equal(await controls.locator('input[type=radio]:checked').count(),1)
}
async function factoryMenu(page){
 const trigger=page.locator('.wf-creation-header .wf-public-menu > button')
 if(await trigger.getAttribute('aria-expanded')!=='true')await trigger.click()
 return {trigger,menu:page.locator('.wf-creation-header .wf-public-dropdown')}
}
export async function factoryLanguage(page,lang){
 const {trigger,menu}=await factoryMenu(page)
 const toggle=menu.locator('.wf-menu-language input')
 if(await toggle.isChecked()!==(lang==='en'))await menu.locator('.wf-menu-language').click()
 assert.equal(await page.locator('html').getAttribute('lang'),lang)
 await trigger.click()
}
export async function factoryTheme(page,theme){
 const {trigger,menu}=await factoryMenu(page)
 const toggle=menu.locator('.wf-mode-pair input')
 if(await toggle.isChecked()!==(theme==='dark'))await menu.locator('.wf-mode-pair').click()
 assert.equal(await page.locator('html').getAttribute('data-wf-theme'),theme)
 await trigger.click()
}
