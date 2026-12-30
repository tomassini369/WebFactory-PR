import './qa-report-error.mjs'
// Local loopback only. Reuse actual handlers with an in-memory admin store.
// No network writes, no private credentials, no project build/runtime execution.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {basename} from 'node:path'
import {preview} from 'vite'
import {chromium,webkit} from 'playwright'
import {storage,zip} from './qa-template-project-fixtures.mjs'
import {selectPortalSection,setPortalLanguage} from './qa-workspace-navigation.mjs'
import {createProjectUploadHandler} from '../netlify/functions/admin-template-project-upload.mjs'
import {createTemplateImportHandler} from '../netlify/functions/admin-template-imports.mjs'
import {processProjectUpload} from '../netlify/lib/template-project-upload.mjs'
import {listApprovedTemplateRecipes} from '../netlify/lib/approved-template-resources.mjs'
import {readOriginal} from '../netlify/lib/template-original.mjs'
import {PROJECT_LIMITS,prepareTemplateProject} from '../shared/template-project-zip.mjs'

const path=process.env.WF_QA_ZIP
const bytes=path?await readFile(path):zip([
 {path:'index.html',body:'<!doctype html><h1>Review</h1>'},
 {path:'package-lock.json',body:'{"lockfileVersion":3}'},
 {path:'vite.config.js',body:'throw Error("Do not run")'},
 {path:'node_modules/fixture/data.bin',method:0,body:Buffer.alloc(PROJECT_LIMITS.chunkBytes,42)},
])
const sourceName=path?basename(path):'Project (1).zip'
const digest=createHash('sha256').update(bytes).digest('hex')
const prepared=await prepareTemplateProject(new Blob([bytes]))
const engine=process.env.QA_ENGINE==='webkit'?webkit:chromium
const executablePath=engine===webkit?process.env.QA_WEBKIT_PATH:process.env.QA_CHROMIUM_PATH
const port=Number(process.env.QA_PORT||5485),origin='http://127.0.0.1:'+port
const {store,rows}=storage()
const actor={id:'local-admin',email:'admin@example.invalid',user_metadata:{},app_metadata:{roles:['admin']},mfa:{required:false}}
const deps={authorize:async()=>actor,getStore:()=>store}
const project=createProjectUploadHandler(deps),imports=createTemplateImportHandler(deps)
let chunkCount=0,completion,worker,problem
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const browser=await engine.launch({executablePath})
try{
 const width=Number(process.env.QA_WIDTH||390)
 const page=await browser.newPage({viewport:{width,height:950},hasTouch:width<=470,serviceWorkers:'block',reducedMotion:'no-preference'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),name=url.pathname.split('/').at(-1)
  if(url.origin!==origin)return route.abort()
  if(!url.pathname.startsWith('/.netlify/functions/'))return req.method()==='GET'?route.continue():route.abort()
  try{
   if(name==='admin-template-project-upload'||name==='admin-template-imports'){
    const request=new Request(url,{method:req.method(),headers:req.headers(),body:req.postDataBuffer()})
    if(name==='admin-template-project-upload'&&req.method()==='PATCH')chunkCount++
    const response=await (name==='admin-template-imports'?imports:project)(request)
    const json=await response.json()
    assert.ok(response.ok,JSON.stringify(json))
    return route.fulfill({status:response.status,json})
   }
   if(name==='admin-template-project-background'){
    assert.equal(req.method(),'POST')
    worker=processProjectUpload(store,actor,url.searchParams.get('id')).then(result=>{completion=result})
    return route.fulfill({status:202,body:''})
   }
   assert.ok(req.method()==='GET'||name==='portal-session')
   if(name==='portal-session')return route.fulfill({json:{ok:true,user:actor}})
   if(name==='webfactory-admin-overview')return route.fulfill({json:{ok:true,administrator:{name:'Local QA',email:actor.email},summary:{clients:0,publishedSites:0,connectedStripe:0,blockers:0},capacity:{level:'healthy',safeClientCapacity:10,activeClients:0,estimatedOpenings:10,utilizationPercent:0,model:'Fixture'},integrations:{configured:0,total:0,configuration:[]},operations:{transactionStatuses:{},pendingTransactions:[],refunds:[],stripeWebhookEvents:0,clientWebhookEvents:0},clients:[],subscriptionBilling:{missing:[],ready:false},resources:{netlify:{plan:'QA',utilizationPercent:null,dashboardUrl:'/',source:'Fixture'},storage:{},runtime:{}}}})
   return route.fulfill({json:{ok:true,records:[]}})
  }catch(e){problem=e;return route.fulfill({status:500,json:{ok:false,message:'Fixture failed'}})}
 })
 await page.goto(origin+'/webfactory-admin')
 await page.locator('.gd-admin-dashboard').waitFor()
 await setPortalLanguage(page,'en')
 await selectPortalSection(page,'Resources')
 const panel=page.locator('.wfa-template-import'),control=panel.locator('.wf-liquid-upload')
 await panel.getByText('No files in this list.').waitFor()
 await panel.locator('.wf-liquid-upload-wrap').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
 if(process.env.QA_SHOTS)await page.screenshot({path:process.env.QA_SHOTS+'-idle.png'})
 await panel.locator('input[type=file]').setInputFiles(path||{name:sourceName,mimeType:'application/zip',buffer:bytes})
 await panel.locator('.wf-liquid-upload[data-phase=selected]').waitFor()
 assert.equal(await control.locator('[data-part=badgeText]').textContent(),'ZIP')
 await panel.getByRole('button',{name:'Save ZIP'}).click()
 await page.waitForFunction(()=>{
  const root=document.querySelector('.wfa-template-import .wf-liquid-upload')
  const pct=root.querySelector('[data-part=pct]')
  return root.dataset.phase==='failed'||(root.dataset.phase==='uploading'&&parseInt(pct.textContent)>5&&parseInt(pct.textContent)<99&&Number(getComputedStyle(pct).opacity)>.3)
 })
 if(process.env.QA_SHOTS)await page.screenshot({path:process.env.QA_SHOTS+'-motion.png'})
 if(problem)throw problem
 assert.notEqual(await control.getAttribute('data-phase'),'failed',await panel.locator('[role=alert]').allTextContents().then(a=>a.join()))
 await panel.getByRole('status').filter({hasText:'Original verified'}).waitFor()
 await worker
 assert.equal(completion.state,'ready',completion.error)
 assert.equal(chunkCount,Math.ceil(bytes.length/PROJECT_LIMITS.chunkBytes))
 assert.equal(completion.result.import.id,digest)
 assert.equal(completion.result.import.sourceEntries,prepared.sourceEntries)
 assert.equal(completion.result.import.fileCount,prepared.retained)
 assert.ok(bytes.equals(Buffer.from(await (await readOriginal(store,digest)).arrayBuffer())))
 assert.ok(rows.get('archives/'+digest+'.zip').data.equals(Buffer.from(await prepared.archive.arrayBuffer())))
 await panel.locator('.wf-liquid-upload[data-phase=done]').waitFor()
 if(process.env.QA_SHOTS)await page.screenshot({path:process.env.QA_SHOTS+'-done.png'})
 await control.locator('input[type=file]').click()
 await panel.locator('.wf-liquid-upload[data-phase=idle]').waitFor()
 await panel.getByRole('button',{name:'Refresh files'}).click()
 await panel.getByText(sourceName,{exact:true}).waitFor()
 await panel.locator('details summary').click()
 await panel.getByText(digest,{exact:true}).waitFor()
 const reference='/design-preview/upload/index.html'
 const known=digest==='7a19d64c1d2e8dad20c9d29c12c4d66e4aaa271bae8a4f7eb50c9fe7ce6d6f09'
 assert.equal(await panel.locator('a[href="'+reference+'"]').count(),known?1:0)
 // Verify the actual private API, with a synthetic native mapping kept only
 // in this test's in-memory store. No source file is loaded by Factory AI.
 const catalog=async()=>(await listApprovedTemplateRecipes({},{enabled:true,getStore:()=>store})).recipes
 await panel.getByRole('button',{name:'Configure template',exact:true}).click()
 const config=panel.locator('.wfa-template-review')
 await config.getByLabel('Category',{exact:true}).selectOption('Barber')
 await config.getByLabel('Visual style',{exact:true}).selectOption('Minimal')
 await config.getByRole('checkbox',{name:'gallery',exact:true}).check()
 assert.doesNotMatch(await config.innerText(),/rights|license|approve/i)
 await config.getByRole('button',{name:'Save configuration',exact:true}).click()
 const adaptation=config.locator('.wfa-template-adaptation')
 await adaptation.getByLabel('Native base template',{exact:true}).selectOption('northline-barber')
 await adaptation.getByLabel('Variant for gallery',{exact:true}).selectOption('gallery-luxury-image-motion-v1|isla-living')
 await adaptation.getByRole('button',{name:'Create version and preview',exact:true}).click()
 const release=adaptation.locator('.wfa-template-release')
 const activate=release.getByRole('button',{name:'Activate for Factory AI',exact:true})
 await activate.waitFor()
 assert.deepEqual(await catalog(),[])
 assert.equal(await release.locator('input').count(),0)
 await activate.click()
 await release.getByText('Version activated.',{exact:true}).waitFor()
 const active=await catalog()
 assert.equal(active.length,1);assert.equal(active[0].sourceBehavior,'not_imported')
 assert.equal(rows.get('releases/'+digest+'.json').data.revision,1)
 await release.getByRole('button',{name:'Deactivate version',exact:true}).click()
 await release.getByText('Version deactivated.',{exact:true}).waitFor()
 assert.deepEqual(await catalog(),[])
 assert.ok(bytes.equals(Buffer.from(await (await readOriginal(store,digest)).arrayBuffer())))
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
 // Exercise the fixed, reviewed preview build in its own sandbox. Neither
 // the user-selected ZIP nor an uploaded JavaScript module is served here.
 const demo=await browser.newPage({viewport:{width,height:950},hasTouch:true})
 const unexpected=[]
 demo.on('pageerror',e=>errors.push(e.message))
 await demo.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url())
  if(url.origin===origin&&req.method()==='GET'&&[reference,'/design-preview/upload/reference.js','/design-preview/upload/reference.css'].includes(url.pathname))return route.continue()
  unexpected.push(url.pathname)
  return route.abort()
 })
 await demo.goto(origin+reference)
 assert.equal(await demo.locator('iframe').getAttribute('sandbox'),'allow-scripts')
 const frame=demo.frameLocator('iframe'),ui=frame.locator('.upload')
 await ui.locator('[data-part=outer][d]').waitFor({state:'attached'})
 const card=await ui.locator('[data-part=card]').boundingBox()
 assert.ok(card)
 await demo.touchscreen.tap(card.x+card.width/2,card.y+card.height/2)
 await frame.locator('[data-phase=uploading]').waitFor()
 await frame.locator('[data-phase=done]').waitFor()
 assert.equal(await ui.locator('[data-part=pct]').textContent(),'100%')
 assert.deepEqual(unexpected,[])
 assert.deepEqual(errors,[])
 console.log('PASS',engine.name(),width,bytes.length,'bytes',chunkCount,'chunks',prepared.sourceEntries,'entries',prepared.retained,'review files',digest)
} catch(error){console.error(problem||completion?.error||error);throw error}
finally{await browser.close();await server.close()}
