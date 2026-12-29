import { chromium, webkit } from 'playwright'
import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'
import { themeControl } from './qa-theme-control.mjs'

const origin = process.env.PREVIEW_URL || 'http://127.0.0.1:5188'
const server = process.env.PREVIEW_URL ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5188', '--strictPort'], { stdio: 'ignore' })
const launchOptions = process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--single-process', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader'] } : {}
const engine=process.env.QA_ENGINE==='webkit'?webkit:chromium
const widths=process.env.LANDING_QA_WIDTHS?.split(',').map(Number) || [320,375,390,430,768,1024,1440]
try {
  for (let i=0;i<80;i++) { try { if ((await fetch(origin)).ok) break } catch {} await new Promise(r=>setTimeout(r,100)) }
  for (const width of widths) {
    for (const theme of ['dark','light']) for (const lang of ['en','es']) {
      const browser=await engine.launch(engine===chromium?launchOptions:{})
      try {
        const page=await browser.newPage({viewport:{width,height:width<=430?568:900},reducedMotion:'reduce'})
        const errors=[];page.on('pageerror',error=>errors.push(error.message))
        await page.addInitScript(theme=>localStorage.setItem('webfactory-theme-v3-platform',theme),theme)
        await page.route('**/.netlify/functions/**',route=>route.fulfill({json:{ok:true,user:null}}))
        await page.goto(origin+'/crear')
        await page.locator('html.ready[data-wf-landing]').waitFor()
        const menu=page.locator('.wf-public-menu > button')
        await menu.click()
        if(lang==='es') await page.getByRole('switch',{name:'English language',exact:true}).press('Space')
        await page.waitForFunction(lang=>document.documentElement.lang===lang,lang)
        assert.equal(await page.locator('html').getAttribute('data-wf-theme'),theme)
        assert.equal(await page.locator('.wf-public-menu').count(),1)
        assert.equal(await page.locator('.wf-public-dropdown a[href="/"]').count(),1)
        assert.equal(await themeControl(page).count(),1)
        assert.equal(await page.locator('.wf-public-dropdown .wf-public-menu-preference').count(),2)
        await themeControl(page).click()
        await page.waitForFunction(theme=>document.documentElement.dataset.wfTheme!==theme,theme)
        await themeControl(page).click()
        await page.waitForFunction(theme=>document.documentElement.dataset.wfTheme===theme,theme)
        await page.keyboard.press('Escape')
        assert.match(await page.locator('h1').innerText(),lang==='es'?/Tu negocio/i:/Your business/i)
        assert.equal(await page.locator('.wf-h-header img:visible').count(),1)
        assert.match(await page.locator('.wf-h-header img:visible').getAttribute('src'),/webfactory-pr-logo/)
        assert.equal(await page.locator('[data-chap]').count(),5)
        assert.equal(await page.locator('#soluciones [data-tour]').count(),4)
        assert.equal(await page.locator('[data-fan] article').count(),6)
        assert.equal(await page.locator('[data-fan] article:visible').count(),3)
        assert.equal(await page.locator('video[src]').count(),0)
        const noOverflow=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)
        assert(await noOverflow(),width+': page overflow')
        const controls=await page.locator('.wf-public-menu > button,.wf-public-login').evaluateAll(elements=>elements.map(el=>{const r=el.getBoundingClientRect();return{x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}}).filter(r=>r.width&&r.height))
        for(const r of controls){assert(r.width>=44&&r.height>=44,width+': touch target');assert(r.x>=0&&r.right<=width,width+': clipped control')}
        for(let i=0;i<controls.length;i++)for(let j=i+1;j<controls.length;j++){const a=controls[i],b=controls[j];assert(!(a.x<b.right&&a.right>b.x&&a.y<b.bottom&&a.bottom>b.y),width+': overlapping controls')}
        await menu.click()
        await page.locator('.wf-public-dropdown [data-tour="1"]').click()
        await page.locator('#tour[open]').waitFor()
        assert.equal(await page.locator('#t1').getAttribute('aria-selected'),'true')
        await page.locator('#t1').press('ArrowRight')
        assert.equal(await page.locator('#t2').getAttribute('aria-selected'),'true')
        for(let i=0;i<4;i++){await page.locator('#t'+i).click();assert(await page.locator('#p'+i).isVisible());assert.equal(await page.locator('#tour [role=tabpanel]:visible').count(),1)}
        await page.keyboard.press('Escape');await page.locator('#tour[open]').waitFor({state:'hidden'})
        await menu.click();await page.locator('.wf-public-dropdown a[href="#planes"]').click()
        await page.locator('#planes[open]').waitFor()
        assert.equal(await page.locator('#planes .card-price').count(),3)
        const prices=await page.locator('#planes .card-price').evaluateAll(elements=>elements.map(el=>({width:el.getBoundingClientRect().width,parentWidth:el.parentElement.getBoundingClientRect().width})))
        for(const price of prices)assert(price.width>0&&price.width<=price.parentWidth,width+': price card containment')
        assert(await noOverflow(),width+': plans overflow')
        const dialog=page.locator('#planes')
        const header=dialog.locator('.landing-plans-header')
        const showHeader=async()=>{
          const result=await header.evaluate(el=>{
            const panel=el.closest('.modal').getBoundingClientRect()
            const r=el.getBoundingClientRect(), title=el.querySelector('h2').getBoundingClientRect(), close=el.querySelector('button').getBoundingClientRect()
            return r.top>=panel.top-1&&r.top>=0&&title.top>=r.top&&title.bottom<=r.bottom&&close.top>=r.top&&close.bottom<=r.bottom&&panel.bottom<=innerHeight+1
          })
          assert(result,width+': fully visible plans title and close button')
        }
        await showHeader()
        const billing=dialog.locator('.membership-interval button')
        await billing.nth(1).click()
        assert.deepEqual(await dialog.locator('.card-price').allTextContents(),['$300','$490','$790'])
        assert.equal(await billing.nth(1).getAttribute('aria-pressed'),'true')
        await billing.nth(0).click()
        assert.deepEqual(await dialog.locator('.card-price').allTextContents(),['$30','$49','$79'])
        const rail=dialog.locator('.pricing-wrapper')
        const cards=dialog.locator('.card-slot')
        const nav=dialog.locator('.membership-nav button:not(:first-child):not(:last-child)')
        if(width<=960){
          await page.waitForFunction(()=>{
            const rail=document.querySelector('#planes .pricing-wrapper')
            const card=rail.children[1].getBoundingClientRect(), viewport=rail.getBoundingClientRect()
            return card.left>=viewport.left-2&&card.right<=viewport.right+2
          })
          assert.equal(await nav.nth(1).getAttribute('aria-current'),'true')
          assert(await dialog.locator('.membership-nav button').evaluateAll(buttons=>buttons.every(b=>b.offsetWidth>=44&&b.offsetHeight>=44)),width+': carousel touch targets')
        }
        for(let i=0;i<3;i++){
          if(width<=960){
            await nav.nth(i).click()
            await page.waitForFunction(i=>{
              const rail=document.querySelector('#planes .pricing-wrapper')
              const card=rail.children[i].getBoundingClientRect(), viewport=rail.getBoundingClientRect()
              return card.left>=viewport.left-2&&card.right<=viewport.right+2&&rail.scrollTop<=1
            },i)
          }
          const cta=cards.nth(i).locator('.card-cta-button')
          await cta.click()
          assert.equal(await cta.getAttribute('aria-expanded'),'true')
          assert(await cta.evaluate(el=>{
            const css=getComputedStyle(el)
            return css.color==='rgb(255, 255, 255)'&&css.backgroundColor!=='rgba(0, 0, 0, 0)'&&css.backgroundColor!=='rgb(255, 255, 255)'
          }),width+': contrasting details button')
          await rail.evaluate(el=>{el.scrollTop=el.scrollHeight})
          assert(await cards.nth(i).locator('.membership-detail').evaluate(el=>el.getBoundingClientRect().bottom<=el.closest('.pricing-wrapper').getBoundingClientRect().bottom+2),width+': expanded detail reachable')
          await showHeader()
          if(width<=960){
            const navigation=dialog.locator('.membership-nav')
            assert(await navigation.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight),width+': reachable carousel navigation')
          }
        }
        await dialog.locator('[data-close]').click()
        await page.locator('#planes[open]').waitFor({state:'hidden'})
        await page.locator('[data-template-next]').click();assert.equal(await page.locator('[data-fan] article:visible').count(),3);assert.equal(await page.locator('[data-dots] button').nth(1).getAttribute('aria-current'),'true')
        await page.locator('[data-prev]').click();assert.equal(await page.locator('[data-dots] button').first().getAttribute('aria-current'),'true')
        await menu.click();await page.locator('.wf-public-dropdown a[href="#faq"]').click()
        await page.waitForFunction(()=>{const r=document.querySelector('#faq').getBoundingClientRect();return r.top>=document.querySelector('.wf-h-header').getBoundingClientRect().bottom-1&&r.top<innerHeight})
        await page.locator('#faq summary').first().click();assert.notEqual(await page.locator('#faq details').first().getAttribute('open'),null)
        assert.deepEqual(errors,[])
        console.log('Home verified:',width,theme,lang)
      }finally{await browser.close()}
    }
  }
  // The ZIP scroll film starts automatically, can be paused, and each chapter can be selected independently.
  for(const width of engine===chromium?[390,1440]:[]){
    const browser=await engine.launch(engine===chromium?launchOptions:{})
    try{
      const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'no-preference'})
      const errors=[];page.on('pageerror',e=>errors.push(e.message))
      await page.route('**/.netlify/functions/**',route=>route.fulfill({json:{ok:true,user:null}}))
      await page.goto(origin+'/crear');await page.locator('html.ready.scrolly').waitFor()
      await page.waitForFunction(()=>document.querySelector('[data-story]').dataset.s==='0')
      // Guard against the observed inherited .hero/.devices regression. The
      // desktop must use the full 1240px ZIP grid, not half of the viewport.
      await page.waitForTimeout(500)
      const geometry=await page.evaluate(()=>{const box=s=>document.querySelector(s).getBoundingClientRect();const grid=box('.hero-grid'),copy=box('.copy'),stage=box('.stage');return {grid:grid.width,copyRight:copy.right,copyBottom:copy.bottom,stageLeft:stage.left,stageTop:stage.top,scrollWidth:document.documentElement.scrollWidth}})
      assert(geometry.grid>=Math.min(1240,width-48)-1,'Hero retains the ZIP layout width')
      if(width>960)assert(geometry.stageLeft>=geometry.copyRight-1,'Devices must not overlap the desktop headline')
      else assert(geometry.stageTop>=geometry.copyBottom-1,'Devices must be below the mobile headline')
      assert(geometry.scrollWidth<=width,'No horizontal overflow')
      assert.equal(await page.evaluate(()=>scrollY),0)
      await page.waitForFunction(()=>scrollY>10, null, {timeout:10000})
      await page.locator('.wf-menu-trigger').click()
      await page.locator('[data-auto]').click()
      await page.waitForFunction(()=>document.querySelector('[data-auto]').getAttribute('aria-pressed')==='false')
      for(let i=1;i<=5;i++){
        await page.locator('[data-rail="'+i+'"]').click()
        await page.waitForFunction(n=>document.querySelector('[data-story]').dataset.s===String(n),i)
        assert.equal(await page.locator('[data-rail="'+i+'"]').getAttribute('aria-current'),'step')
      }
      await page.locator('[data-rail="0"]').click()
      await page.waitForFunction(()=>document.querySelector('[data-story]').dataset.s==='0')
      await page.locator('.wf-menu-trigger').click();await page.locator('[data-auto]').click()
      await page.waitForFunction(()=>scrollY>10)
      await page.locator('.wf-menu-trigger').click();await page.locator('[data-auto]').click()
      await page.waitForFunction(()=>document.querySelector('[data-auto]').getAttribute('aria-pressed')==='false')
      assert.deepEqual(errors,[]);console.log('Scroll film verified:',width)
    }finally{await browser.close()}
  }
}finally{server?.kill()}
