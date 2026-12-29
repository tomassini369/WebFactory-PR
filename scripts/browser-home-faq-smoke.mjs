import './qa-report-error.mjs'
import {chromium,webkit,devices} from 'playwright';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const origin='http://127.0.0.1:5179';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5179','--strictPort'],{stdio:'ignore'});
try {
 let ready=false;
 for(let i=0;i<80;i++){try{if((await fetch(origin)).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,100))}
 assert(ready,'Vite did not start');
 for(const [engine,options,label] of [[chromium,{viewport:{width:1440,height:900}},'desktop Chromium'],[webkit,devices['iPhone 13'],'mobile WebKit']]){
  const browser=await engine.launch(engine===webkit?(process.env.QA_WEBKIT_PATH?{executablePath:process.env.QA_WEBKIT_PATH}:{}):(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:{}));
  try{
   for(const theme of ['dark','light'])for(const lang of ['en','es']){
    const context=await browser.newContext(options);
    await context.addInitScript(t=>localStorage.setItem('webfactory-theme-v3-platform',t),theme);
    const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(origin+'/crear');await page.locator('.wf-h-header').waitFor();
    const mobile=label.startsWith('mobile'),menu=page.locator('.wf-public-menu > button');
    await menu.click();
    if(lang==='es'){
     const language=page.getByRole('switch',{name:'English language',exact:true});
     await language.focus();
     await page.keyboard.press('Space');
     await page.getByRole('switch',{name:'Idioma inglés',exact:true}).waitFor();
    }
    assert.equal(await page.locator('html').getAttribute('lang'),lang);
    const link=page.locator('.wf-public-dropdown').getByRole('link',{name:lang==='es'?'Preguntas frecuentes':'FAQ',exact:true});
    await link.waitFor({state:'visible'});assert(await link.isVisible());assert.equal(await link.getAttribute('href'),'#faq');
    // The menu opens with a scale transition: measure the settled target.
    if(mobile){let height=0;for(let i=0;i<60&&height<44;i++){if(i)await page.waitForTimeout(50);height=(await link.boundingBox()).height}assert(height>=44,'FAQ touch target is '+height+'px')}
    await link.focus();await page.keyboard.press('Enter');
    await page.waitForFunction(()=>location.hash==='#faq'&&document.querySelector('#faq').getBoundingClientRect().top>=document.querySelector('.wf-h-header').getBoundingClientRect().bottom&&document.querySelector('#faq').getBoundingClientRect().top<innerHeight);
    if(mobile)assert.equal(await menu.getAttribute('aria-expanded'),'false');
    assert.equal(await page.locator('#faq').count(),1);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.wfTheme),theme);
    const first=page.locator('#faq details').first();
    const summary=first.locator('summary');
    assert.equal(await summary.evaluate(node=>node.firstChild.textContent.trim()),lang==='es'?'¿Puedo vender y recibir citas?':'Can I sell and accept bookings?');
    assert.equal(await summary.locator('span[aria-hidden="true"]').innerText(),'+');
    await summary.focus();
    await page.keyboard.press('Enter');
    await first.locator('p').waitFor({state:'visible'});
    await page.keyboard.press('Enter');
    await first.locator('p').waitFor({state:'hidden'});
    assert.deepEqual(errors,[]);
    console.log(`FAQ verified: ${label}, ${theme}, ${lang}`);await context.close();
   }
  }finally{await browser.close()}
 }
}finally{server.kill()}
