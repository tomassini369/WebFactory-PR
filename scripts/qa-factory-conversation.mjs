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
export async function factoryTurn(page,prompt,reply){
 const input=page.locator('vs-prompt').locator('textarea')
 await input.waitFor({state:'visible'})
 await input.fill(prompt)
 await input.press('Enter')
 await page.getByText(reply,{exact:true}).waitFor()
 assert.equal(await input.inputValue(),'','Successful turn clears the composer')
}
export async function factoryView(page,view){
 const trigger=page.locator('.factory-top .wf-public-menu > button')
 if(await trigger.getAttribute('aria-expanded')!=='true')await trigger.click()
 const names={chat:/^Chat$/,preview:/^(Preview|Vista previa)$/,split:/^(Chat and preview|Chat y vista previa)$/}
 await page.locator('.factory-top .wf-public-dropdown').getByRole('button',{name:names[view]}).click()
 assert.equal(await page.locator('.factory-workspace').getAttribute('data-view'),view)
 assert.equal(await trigger.getAttribute('aria-expanded'),'false')
}
