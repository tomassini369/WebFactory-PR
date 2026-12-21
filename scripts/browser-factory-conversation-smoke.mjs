import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
const base=process.env.QA_BASE||'http://127.0.0.1:5444'
const browser=await (process.env.QA_ENGINE==='webkit'?webkit:chromium).launch()
try{
 for(const width of [320,375,390,430,768,1024,1440]){
  const lang=width===390?'es':'en',theme=width===375||width===1440?'light':'dark'
  const page=await browser.newPage({viewport:{width,height:820}})
  try{
   await page.addInitScript(({lang,theme})=>{if(window===window.top){localStorage.setItem('webfactory-language',lang);localStorage.setItem('webfactory-theme-v2',theme)}},{lang,theme})
   let turns=0,uploads=0,creates=0
   await page.route('**/api/builder-ai',async route=>{
    const body=route.request().postDataJSON();turns++
    assert.equal(body.mode,'conversation')
    if(turns===2){assert.equal(body.current.business.name,'Factory Fixture');assert.equal(body.history.length,2);assert.equal(body.prompt,'Sí')}
    await route.fulfill({json:{ok:true,proposal:{language:turns===1?'en':'es',reply:turns===1?'What else?':'¿Algo más?',summaryEn:'Draft',summaryEs:'Borrador',business:turns===1?{nameEn:'Factory Fixture',nameEs:'Factory Fixture',contactName:'Fixture owner',email:'owner@example.invalid',category:'Restaurant'}:{},design:turns===1?{templateSlug:'brisa-cocina',primary:'#112233'}:{},features:{},catalog:[],team:[],questions:[],hours:{},payments:{methods:{}},policies:{}}}})
   })
   await page.route('**/.netlify/functions/upload-builder-asset',route=>{uploads++;return route.abort()})
   await page.route('**/.netlify/functions/request-saas-site',route=>{creates++;return route.abort()})
   page.on('dialog',dialog=>dialog.accept())
   await page.goto(base+'/builder')
   const composer=page.locator('vs-prompt')
   await composer.locator('textarea').waitFor({state:'visible'})
   const composerBox=await composer.boundingBox();assert.ok(composerBox&&composerBox.y>=0&&composerBox.y+composerBox.height<=821,'composer must be visible inside viewport')
   assert.equal(await page.locator('.builder-head').count(),0)
   assert.equal(await page.locator('.wf-builder-nav').count(),0)
   assert.ok(await page.locator('.factory-workspace').evaluate(el=>el.scrollWidth<=el.clientWidth+2))
   if(width===390||width===1440){
    await composer.locator('textarea').fill('Create a restaurant')
    await composer.locator('textarea').press('Enter')
    await page.getByText('What else?',{exact:true}).waitFor()
    await composer.locator('textarea').fill('Sí')
    await composer.locator('textarea').press('Enter')
    await page.getByText('¿Algo más?',{exact:true}).waitFor()
    assert.equal(await composer.getAttribute('lang'),'es')
    assert.equal(uploads,0);assert.equal(creates,0)
    assert.equal(await page.evaluate(()=>localStorage.getItem('webfactory-v3-builder-draft')),null)
    await page.reload()
    await composer.locator('textarea').waitFor()
    assert.equal(await page.getByText('¿Algo más?',{exact:true}).count(),0)
    assert.equal(await composer.locator('textarea').inputValue(),'')
   }
  }finally{await page.close()}
 }
 console.log('Factory conversation viewport, context, language and temporary draft smoke passed')
}finally{await browser.close()}
