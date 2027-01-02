import './qa-report-error.mjs'
import {selectPortalSection,setPortalLanguage,withWorkspaceMenu} from './qa-workspace-navigation.mjs'
import assert from 'node:assert/strict'
import {preview} from 'vite'
import {chromium,webkit} from 'playwright'
const engine=process.env.QA_ENGINE||'chromium',port=Number(process.env.QA_PORT||5333)
const server=process.env.QA_ORIGIN?null:await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const launchBrowser=()=>(engine==='webkit'?webkit:chromium).launch({...(engine==='webkit'?(process.env.QA_WEBKIT_PATH?{executablePath:process.env.QA_WEBKIT_PATH}:{}):(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:{})),...(process.env.QA_ORIGIN&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})})
try{
 for(const role of ['owner','employee']){
  const browser=await launchBrowser()
  try{
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'}),errors=[];page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(()=>localStorage.setItem('webfactory-language','es'))
  await page.goto((process.env.QA_ORIGIN||`http://127.0.0.1:${port}`)+'/design-preview/portal/preview.html?role='+role)
  await page.locator('.gd-client-dashboard').waitFor()
  await page.locator('html[lang="es"]').waitFor({state:'attached'})
  await setPortalLanguage(page,'en')
  await page.locator('html[lang="en"]').waitFor({state:'attached'})
  assert.equal(await page.locator('.design-review-banner').count(),1)
  assert.equal(await page.locator('.wf-workforce').count(),0)
  if(role==='employee'){
   await selectPortalSection(page,'View appointments')
   await page.getByRole('heading',{name:'My appointments',exact:true}).waitFor()
   await withWorkspaceMenu(page,async()=>assert.equal(await page.locator('.gd-navigation').getByRole('button',{name:'Business settings',exact:true}).count(),0))
   assert.equal(await page.locator('.gd-client-work').getByText('Sample business',{exact:true}).count(),1)
  }else{await page.locator('.g-pagehead__actions').getByRole('button',{name:'Overview',exact:true}).click();await page.locator('.bcc').waitFor()}
  const blocked=await page.evaluate(async()=>{try{await fetch('/.netlify/functions/client-admin',{method:'PATCH',body:'{}'});return ''}catch(error){return error.message}});assert.match(blocked,/disabled.*Training/);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[])
  console.log('PASS isolated phone review',engine,role)
  }finally{await browser.close()}
 }
}catch(error){console.error('::error title=Isolated commercial review::'+String(error?.stack||error).replace(/%/g,'%25').replace(/\n/g,'%0A'));throw error}finally{if(server)await new Promise(resolve=>server.httpServer.close(resolve))}
