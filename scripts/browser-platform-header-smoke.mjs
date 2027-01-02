import {middayZone} from './qa-midday-zone.mjs'
import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {spawn} from 'node:child_process'
import {themeControl} from './qa-theme-control.mjs'

const origin=process.env.PREVIEW_URL||'http://127.0.0.1:5196'
const server=process.env.PREVIEW_URL?null:spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5196','--strictPort'],{stdio:'ignore'})
const engine=process.env.QA_ENGINE==='webkit'?webkit:chromium
const launchOptions=engine===chromium&&process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--single-process','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader']}:{}
const routes=process.env.HEADER_QA_ROUTES?.split(',')??['/','/crear','/templates','/builder','/builder?edit=qa','/cuenta','/client-admin','/webfactory-admin','/password-recovery','/privacy','/terms','/refund-policy','/copyright']
const scenarios=process.env.HEADER_QA_WIDTHS?.split(',').map((w,i)=>[Number(w),i%2?'dark':'light',i%2?'en':'es'])??[[320,'light','es'],[390,'dark','en'],[768,'light','en'],[1440,'dark','es']]
try{
 for(let i=0;i<100;i++){try{if((await fetch(origin)).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 for(const [width,theme,lang] of scenarios){
  const browser=await engine.launch(launchOptions)
  try{
   const page=await browser.newPage({timezoneId:middayZone,viewport:{width,height:844},hasTouch:width<768,reducedMotion:'reduce',serviceWorkers:'block'})
   const errors=[];page.on('pageerror',e=>errors.push(e.message))
   await page.addInitScript(({theme,lang})=>{for(const area of ['platform','business'])localStorage.setItem('webfactory-theme-v3-'+area,theme);const now=new Date(),boundary=new Date(now),hour=now.getHours();if(hour>=19)boundary.setDate(boundary.getDate()+1);boundary.setHours(hour>=6&&hour<19?19:6,0,0,0);localStorage.setItem('webfactory-theme-v3-market',theme+':'+boundary.getTime());localStorage.setItem('webfactory-language',lang)},{theme,lang})
   await page.route('**/.netlify/functions/**',async route=>{
     const name=new URL(route.request().url()).pathname.split('/').at(-1)
     if(name==='client-admin'||name==='webfactory-admin')return route.fulfill({status:401,json:{ok:false,user:null,sites:[]}})
     if(name.includes('marketplace'))return route.fulfill({json:{ok:true,user:null,businesses:[],sites:[],promotions:[],posts:[],locations:[],categories:[],items:[]}})
     return route.fulfill({json:{ok:true,user:null}})
   })
   let baseline
   for(const path of routes){
    await page.goto(origin+path)
    const header=page.locator('.wf-platform-header:visible')
    await header.waitFor()
    const trigger=header.locator('.wf-menu-trigger')
    assert.equal(await header.count(),1,path+' duplicate header')
    assert.equal(await header.locator('.wf-platform-brand').count(),1,path+' logo')
    assert.equal(await header.locator('.wf-platform-brand img:visible').count(),1,path+' visible logo')
    assert.equal(await trigger.count(),1,path+' menu')
    await page.waitForFunction(l=>document.documentElement.lang===l,lang)
    await page.waitForFunction(t=>document.documentElement.dataset.wfTheme===t,theme)
    await page.waitForFunction(()=>![...document.querySelectorAll('[data-skeleton=page]')].some(el=>el.getClientRects().length))
    if(path==='/password-recovery')await page.locator('.ca-login .ca-error').waitFor()
    const geometry=await header.evaluate(h=>{
     const s=getComputedStyle(h),m=h.querySelector('.wf-menu-trigger'),b=getComputedStyle(m),r=m.getBoundingClientRect(),logo=h.querySelector('.wf-platform-brand .wf-adaptive-logo-slot').getBoundingClientRect()
     return {height:h.getBoundingClientRect().height,background:s.backgroundColor,color:s.color,border:s.borderBottomColor,logoWidth:logo.width,triggerWidth:r.width,triggerHeight:r.height,triggerBorder:b.borderTopWidth,triggerBg:b.backgroundColor,overflow:document.documentElement.scrollWidth>innerWidth+1}
    })
    assert(!geometry.overflow,path+' horizontal overflow')
    assert(geometry.triggerWidth>=43.5&&geometry.triggerHeight>=43.5,path+' accessible menu')
    assert.equal(geometry.triggerBorder,'0px',path+' no enclosing burger border')
    assert.equal(geometry.triggerBg,'rgba(0, 0, 0, 0)',path+' no enclosing burger background')
    const {overflow,...comparable}=geometry
    if(!baseline)baseline=comparable
    else for(const key of Object.keys(baseline)){
     if(typeof baseline[key]==='number')assert(Math.abs(baseline[key]-comparable[key])<1.1,`${path} ${key}: ${comparable[key]} != ${baseline[key]}`)
     else assert.equal(comparable[key],baseline[key],path+' '+key)
    }
    await trigger.click()
    const menu=header.locator('.wf-public-dropdown')
    await menu.waitFor()
    assert.equal(await trigger.getAttribute('aria-expanded'),'true')
    assert.equal(await menu.locator('.wf-public-menu-preference').count(),2,path+' one language and theme')
    if(path==='/templates'||path.startsWith('/builder')){
     const back=menu.locator('a.wf-return-to-page')
     assert.equal(await back.count(),1,path+' one contextual return')
     assert.equal(await back.getAttribute('href'),path.includes('?edit=')?'/client-admin':'/crear')
     assert.equal(await back.locator('svg').count(),1,path+' back arrow')
    }else{
     assert.equal(await menu.locator('a[href="/"]').count(),1,path+' Marketplace navigation appears once')
     assert.equal(await menu.locator('a[href="/"] svg').count(),0,path+' Marketplace text only')
    }
    await themeControl(menu).waitFor({state:'attached'})
    assert.equal(await menu.locator('.wf-mode-pair input[role=switch]').count(),1,path+' one theme switch')
    assert(await menu.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1}),path+' dropdown in viewport')
    const language=menu.getByRole('switch',{name:/English language|Idioma inglés/})
    await language.waitFor({state:'attached'})
    assert.equal(await language.isChecked(),lang==='en')
    if(path==='/builder'||path==='/privacy'||path==='/crear'){
     await language.press('Space');await page.waitForFunction(l=>document.documentElement.lang!==l,lang)
     await language.press('Space');await page.waitForFunction(l=>document.documentElement.lang===l,lang)
     await themeControl(menu).click()
     await page.waitForFunction(t=>document.documentElement.dataset.wfTheme!==t,theme)
     await themeControl(menu).click();await page.waitForFunction(t=>document.documentElement.dataset.wfTheme===t,theme)
    }
    await trigger.press('Escape')
    assert.equal(await trigger.getAttribute('aria-expanded'),'false')
    assert.equal(await menu.getAttribute('inert'),'')
    console.log('Header parity verified:',width,theme,lang,path)
   }
   assert.deepEqual(errors,[])
  }finally{await browser.close()}
 }
}finally{server?.kill()}
