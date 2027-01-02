import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium,webkit} from 'playwright'
import {setTemplateLanguage} from './qa-template-header.mjs'
const origin='http://127.0.0.1:5197', server=await createServer({server:{host:'127.0.0.1',port:5197,strictPort:true}})
await server.listen()
const {templateConfigs}=await server.ssrLoadModule('/src/templateData.ts')
const engine=process.env.QA_ENGINE==='webkit'?webkit:chromium
const browser=await engine.launch(engine===chromium&&process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox','--single-process','--disable-dev-shm-usage']}: {})
const page=await browser.newPage({reducedMotion:'reduce',serviceWorkers:'block'})
const errors=[];page.on('pageerror',e=>errors.push(e.message))
let count=0
try{
 for(const width of (process.env.QA_WIDTHS||'320,375,390,430,768,1024,1440').split(',').map(Number)){
  await page.setViewportSize({width,height:844})
  const lang=width<768?'es':'en'
  for(const config of templateConfigs){
   await page.goto(origin+'/templates/'+config.slug)
   const header=page.locator('.wf-storefront-header');await header.waitFor()
   await setTemplateLanguage(page,lang)
   const trigger=header.locator('.wf-menu-trigger'),menu=header.locator('.wf-public-dropdown')
   const back=page.locator('.wf-template-notice a.wf-return-to-page')
   assert.equal(await page.locator('.wf-platform-header').count(),1)
   assert.equal(await back.getAttribute('href'),'/templates')
   assert.equal(await back.innerText(),lang==='es'?'Volver a la página':'Return to page')
   assert.equal(await back.locator('svg').count(),1)
   assert.equal(await header.locator('.template-cart-button').count(),Number(config.cartEnabled))
   const geometry=await header.evaluate(el=>{const r=el.getBoundingClientRect(),b=el.querySelector('.wf-menu-trigger'),s=getComputedStyle(b),br=b.getBoundingClientRect();return {h:r.height,overflow:document.documentElement.scrollWidth>innerWidth+1,w:br.width,th:br.height,border:s.borderTopWidth,bg:s.backgroundColor}})
   assert.equal(geometry.overflow,false,config.slug+' '+width)
   assert.ok(Math.abs(geometry.h-(width<768?73:83))<1,JSON.stringify(geometry))
   assert(geometry.w>=44&&geometry.th>=44);assert.equal(geometry.border,'0px');assert.equal(geometry.bg,'rgba(0, 0, 0, 0)')
   await trigger.press('Enter');await menu.waitFor()
   assert.equal(await menu.locator('.wf-menu-language').count(),1)
   assert.equal(await menu.locator('.wf-mode-pair').count(),0,'Merchant palette is not a platform appearance preference')
   assert.equal(await menu.locator('a[href="#team"]').count(),Number(config.employees.length>0))
   assert.equal(await menu.locator('a[href="#contact"]').count(),1)
   assert(await menu.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1}))
   await trigger.press('Escape');assert.equal(await trigger.getAttribute('aria-expanded'),'false')
   count++
  }
  console.log('All '+templateConfigs.length+' sample headers passed',width,lang)
 }
 await page.goto(origin+'/templates/'+templateConfigs[0].slug)
 await setTemplateLanguage(page,'es')
 await page.locator('.wf-template-notice a.wf-return-to-page').click();await page.locator('.templates-page').waitFor()
 assert.equal(new URL(page.url()).pathname,'/templates')
 assert.equal(await page.locator('html').getAttribute('lang'),'es')
 await page.locator('.wf-platform-header .wf-menu-trigger').click()
 const back=page.locator('.wf-platform-header a.wf-return-to-page')
 assert.equal(await back.getAttribute('href'),'/crear')
 await back.click();await page.locator('.wf-h-header').waitFor()
 assert.match(new URL(page.url()).pathname,/^\/crear\/?$/)
 assert.deepEqual(errors,[]);console.log('Verified sample → gallery → commercial landing and '+count+' header checks')
}finally{await browser.close();await server.close()}
