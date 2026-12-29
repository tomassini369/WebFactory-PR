import assert from 'node:assert/strict'
import { chromium, webkit, devices } from 'playwright'
import { createServer } from 'vite'

// Only isolated fixtures. No authentication or production writes.
const engine=process.env.QA_ENGINE==='webkit'?webkit:chromium
const executablePath=process.env.QA_ENGINE==='webkit'?process.env.QA_WEBKIT_PATH:process.env.QA_CHROMIUM_PATH
const local=process.env.QA_ORIGIN?null:await createServer({server:{host:'127.0.0.1',port:5276,strictPort:true}})
if(local)await local.listen()
const origin=process.env.QA_ORIGIN||'http://127.0.0.1:5276'
const browser=await engine.launch(executablePath?{executablePath,...(engine===chromium?{args:['--no-sandbox']}: {})}:undefined)
const phone=devices['iPhone 13']
const errors=[]
const fixture=async(page,lang,theme,mode='browser')=>{
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/.netlify/functions/**',route=>{
    const endpoint=new URL(route.request().url()).pathname.split('/').at(-1)
    if(endpoint==='client-customer-display'||endpoint==='client-kiosk')return route.fulfill({status:401,json:{error:'Unpaired fixture'}})
    return route.fulfill({json:{ok:true,user:null,sites:[],entries:[]}})
  })
  await page.addInitScript(({lang,theme,mode})=>{
    localStorage.setItem('webfactory-language',lang)
    localStorage.setItem('webfactory-template-language',lang)
    localStorage.setItem('webfactory-theme-v3-platform',theme)
    window.__fullscreenCalls=0
    if(mode==='unsupported'){
      Object.defineProperty(document,'fullscreenEnabled',{configurable:true,get:()=>false})
    }else if(mode==='standalone'){
      Object.defineProperty(navigator,'standalone',{configurable:true,get:()=>true})
    }else if(mode==='reject'){
      Object.defineProperty(document,'fullscreenEnabled',{configurable:true,get:()=>true})
      HTMLElement.prototype.requestFullscreen=function(){window.__fullscreenCalls++;return Promise.reject(new Error('Denied'))}
    }else{
      const native=HTMLElement.prototype.requestFullscreen
      if(native)HTMLElement.prototype.requestFullscreen=function(...args){window.__fullscreenCalls++;return native.apply(this,args)}
    }
  },{lang,theme,mode})
}
const menu=async page=>{
  const trigger=page.locator('.wf-public-menu > button').first()
  await trigger.waitFor()
  await trigger.click()
  return page.locator('.wf-public-dropdown').first()
}
const fits=async page=>{
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No document horizontal overflow')
}
try{
  for(const width of [320,375,390,430,768,1024,1440]){
    for(const [lang,theme] of [['en','dark'],['es','light']]){
      const page=await browser.newPage({viewport:{width,height:820},serviceWorkers:'block',reducedMotion:'reduce'})
      await fixture(page,lang,theme)
      await page.goto(origin+'/builder')
      const composer=page.locator('vs-prompt')
      await composer.locator('textarea').waitFor()
      assert.equal(await page.evaluate(()=>window.__fullscreenCalls),0,'No automatic fullscreen request')
      for(const height of [670,820]){
        await page.setViewportSize({width,height})
        await page.waitForFunction(h=>innerHeight===h,height)
        await page.waitForTimeout(80)
        const rect=await composer.boundingBox()
        assert.ok(rect&&rect.y>=0&&rect.y+rect.height<=height+1,'Composer stays in visible viewport '+JSON.stringify({width,height,rect}))
        await fits(page)
      }
      const dropdown=await menu(page)
      const supported=await page.evaluate(()=>document.fullscreenEnabled===true&&typeof document.documentElement.requestFullscreen==='function')
      assert.equal(await dropdown.locator('.wf-fullscreen-action').count(),supported?1:0)
      if(supported){
        const action=dropdown.locator('.wf-fullscreen-action')
        assert.equal(await action.getAttribute('aria-label'),lang==='es'?'Pantalla completa':'Full screen')
        const box=await action.boundingBox()
        assert.ok(box&&box.height>=44&&box.width>=44)
      }
      await page.keyboard.press('Escape')
      assert.equal(await page.locator('.wf-public-menu > button').getAttribute('aria-expanded'),'false')
      await page.close()
      console.log('PASS viewport, localized menu and touch target',width,lang,theme)
    }
  }
  // Real browser click, state synchronization, leaving without reloading.
  const page=await browser.newPage({viewport:{width:1100,height:780},serviceWorkers:'block'})
  await fixture(page,'en','dark')
  await page.goto(origin+'/builder')
  let dropdown=await menu(page)
  if(await dropdown.locator('.wf-fullscreen-action').count()){
    await dropdown.locator('.wf-fullscreen-action').click()
    await page.waitForFunction(()=>document.fullscreenElement===document.documentElement)
    assert.equal(await page.evaluate(()=>window.__fullscreenCalls),1)
    dropdown=await menu(page)
    assert.equal(await dropdown.locator('.wf-fullscreen-action').getAttribute('aria-label'),'Exit full screen')
    await dropdown.locator('.wf-fullscreen-action').click()
    await page.waitForFunction(()=>!document.fullscreenElement)
    console.log('PASS actual request/exit fullscreen')
  }
  await page.close()
  for(const mode of ['unsupported','standalone','reject']){
    const p=await browser.newPage({...phone,serviceWorkers:'block'})
    await fixture(p,'es','light',mode)
    await p.goto(origin+'/builder')
    const drop=await menu(p)
    const button=drop.locator('.wf-fullscreen-action')
    if(mode==='reject'&&await button.count()){
      await button.click()
      await drop.getByRole('status').waitFor({state:'visible'})
      assert.equal(await p.locator('.wf-public-menu > button').getAttribute('aria-expanded'),'true')
      assert.equal(await p.evaluate(()=>window.__fullscreenCalls),1)
    }else{
      assert.equal(await button.count(),0)
      assert.equal(await p.evaluate(()=>window.__fullscreenCalls),0)
    }
    await p.close()
    console.log('PASS phone fallback',mode)
  }
  const routes=[['/','.mk-header'],['/crear','.wf-platform-header'],['/templates/brisa-cocina','.template-header'],['/kiosk','.kiosk-header'],['/customer-display','.wf-customer-display header']]
  for(const [path,header] of routes){
    const p=await browser.newPage({viewport:{width:390,height:700},serviceWorkers:'block',reducedMotion:'reduce'})
    await fixture(p,'en','light')
    await p.goto(origin+path)
    await p.locator(header).first().waitFor()
    await p.waitForTimeout(150)
    assert.ok(await p.locator(header).first().isVisible())
    await fits(p)
    assert.equal(await p.evaluate(()=>window.__fullscreenCalls),0)
    await p.close()
    console.log('PASS route',path)
  }
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  await local?.close()
}
