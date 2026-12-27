import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {preview} from 'vite'
import {chromium,webkit} from 'playwright'
import {getNativeCompositionCandidates} from '../shared/template-composition.mjs'
import {selectPortalSection,openPanelTools,setPortalLanguage} from './qa-workspace-navigation.mjs'
const port=Number(process.env.QA_PORT||5282),isWebKit=process.env.QA_ENGINE==='webkit'
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const origin=process.env.QA_ORIGIN||`http://127.0.0.1:${port}`
const browser=await (isWebKit?webkit:chromium).launch(isWebKit?(process.env.QA_WEBKIT_PATH?{executablePath:process.env.QA_WEBKIT_PATH}:{}):(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:{}))
const user={id:'admin-workspace-fixture',email:'admin-workspace@example.invalid',user_metadata:{},app_metadata:{roles:['admin']},mfa:{required:false}}
const usage={requests:8,failed:1,pending:0,averageMs:1250,estimated:7,credits:5.625,max:10,invalid:false}
const admin={generatedAt:'2026-10-14T16:00:00Z',administrator:{name:'Isolated admin QA',email:user.email},summary:{clients:2,publishedSites:1,connectedStripe:1,blockers:0},capacity:{level:'healthy',safeClientCapacity:20,activeClients:2,estimatedOpenings:18,utilizationPercent:10,model:'Isolated fixture'},integrations:{configured:0,total:0,configuration:[]},operations:{transactionStatuses:{},pendingTransactions:[],stripeWebhookEvents:0,clientWebhookEvents:0},clients:[],subscriptionBilling:{missing:[],ready:false},resources:{factory:{month:'2026-10',starts:3,sites:1,claude:usage,openai:{...usage,requests:0,failed:0,averageMs:null,credits:null,estimated:0,max:null}},netlify:{plan:'QA',utilizationPercent:null,dashboardUrl:'/',source:'Fixture'},storage:{},runtime:{}}}
const revenue={available:true,complete:true,mode:'live',capturedCents:100000,refundedCents:5000,netCents:95000,paymentCount:12,last7DaysCents:26000,periodStart:'2026-10-01',periodEnd:'2026-10-14',generatedAt:admin.generatedAt,days:[0,2400,3600,0,8000,7000,5000].map((netCents,i)=>({date:`2026-10-0${i+3}`,netCents}))}
const noOverflow=async page=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Admin has no document overflow')
try{
 for(const width of (process.env.QA_WIDTHS||'320,375,390,430,768,1024,1440').split(',').map(Number))for(const theme of (process.env.QA_THEMES||'light,dark').split(','))for(const lang of (process.env.QA_LANGS||'es,en').split(',')){
  const context=await browser.newContext({viewport:{width,height:950},reducedMotion:'reduce',serviceWorkers:'block',...(isWebKit?{hasTouch:true}: {})}),page=await context.newPage();const errors=[];let writes=0
  let uploadedTemplate=null,fixtureImports=0,fixtureReview=null,fixtureAdaptation=null
  let fixtureRelease={revision:0,reviewRevision:1,ready:true,stale:false,activeVersion:null,rollbackVersion:null,history:[],runtimeEligible:false}
  const fixtureZip=Buffer.concat([Buffer.from('isolated-import-transport-fixture'),Buffer.from([0,127,128,255])])
  const importMetadata={id:createHash('sha256').update(fixtureZip).digest('hex'),name:'fixture.zip',status:'quarantined',uploadedAt:admin.generatedAt,archiveBytes:fixtureZip.length,expandedBytes:48,fileCount:2,entrypoint:'index.html',counts:{pages:1,styles:1,scripts:0,data:0,documents:0,images:0,fonts:0},inspection:'static-zip-v1'}
  page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(theme=>{if(window===window.top)localStorage.setItem('webfactory-theme-v3-platform',theme)},theme)
  await page.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),name=new URL(request.url()).pathname.split('/').at(-1)
   if(name==='admin-template-imports'){
    // This is a fully intercepted binary transport/UI fixture. No network
    // write is authorized; real ZIP validation is covered by Node tests.
    if(new URL(request.url()).searchParams.get('release')==='1'){
     assert.equal(width,390);assert.equal(new URL(request.url()).searchParams.get('id'),importMetadata.id)
     if(request.method()==='PATCH'){
      const input=request.postDataJSON(),expected=['activate','deactivate'][fixtureRelease.revision]
      assert.deepEqual(input,{action:expected,version:fixtureAdaptation.id,revision:fixtureRelease.revision,reviewRevision:1})
      fixtureRelease={...fixtureRelease,revision:fixtureRelease.revision+1,activeVersion:expected==='activate'?fixtureAdaptation.id:null,history:[{action:expected,version:fixtureAdaptation.id,revision:fixtureRelease.revision+1,reviewRevision:1,changedAt:admin.generatedAt},...fixtureRelease.history]}
     }
     return route.fulfill({json:{ok:true,id:importMetadata.id,release:fixtureRelease}})
    }
    if(new URL(request.url()).searchParams.get('adaptation')==='1'){
     assert.equal(width,390);assert.equal(new URL(request.url()).searchParams.get('id'),importMetadata.id)
     const selections=[{slot:'gallery',resourceId:'gallery-luxury-image-motion-v1',sourceTemplateSlug:'isla-living'}]
     if(request.method()==='PATCH'){
      assert.deepEqual(request.postDataJSON(),{reviewRevision:1,baseTemplateSlug:'northline-barber',selections})
      fixtureAdaptation={id:'b'.repeat(64),createdAt:admin.generatedAt,currentReview:true,runtimeEligible:false,recipe:{archiveId:importMetadata.id,reviewRevision:1,name:fixtureReview.current.name,category:'Barber',design:{templateSlug:'northline-barber',style:'Minimal',templateOverrides:['style'],composition:{schemaVersion:1,revision:'native-sections-v1',baseTemplateSlug:'northline-barber',selections}},mappedSections:['gallery'],unmappedSections:['hero'],sourceBehavior:'not_imported'}}
      return route.fulfill({status:201,json:{ok:true,duplicate:false,adaptation:fixtureAdaptation}})
     }
     if(new URL(request.url()).searchParams.has('version')){
      assert.equal(new URL(request.url()).searchParams.get('version'),fixtureAdaptation.id)
      return route.fulfill({json:{ok:true,id:importMetadata.id,adaptation:fixtureAdaptation,runtimeEligible:false}})
     }
     return route.fulfill({json:{ok:true,id:importMetadata.id,ready:true,reviewRevision:1,adaptations:fixtureAdaptation?[fixtureAdaptation]:[],truncated:false,options:{bases:[{slug:'northline-barber',name:'Northline Barber Studio',category:'Barber',defaultStyle:'Modern'}],resources:getNativeCompositionCandidates().resources.filter(resource=>resource.slot==='gallery')},runtimeEligible:false}})
    }
    if(request.method()==='PATCH'){
     assert.equal(width,390);assert.equal(new URL(request.url()).searchParams.get('id'),importMetadata.id)
     const draft=request.postDataJSON()
     assert.equal(draft.revision,0);assert.equal(draft.category,'Barber');assert.equal(draft.style,'Minimal');assert.deepEqual(draft.sections,['hero','gallery'])
     assert.deepEqual(Object.keys(draft).sort(),['category','name','revision','sections','style'])
     fixtureReview={revision:1,current:{...draft,revision:1,decision:'ready_for_conversion',reviewedAt:admin.generatedAt},history:[],runtimeEligible:false}
     return route.fulfill({json:{ok:true,review:fixtureReview}})
    }
    if(new URL(request.url()).searchParams.get('review')==='1'){
     assert.equal(new URL(request.url()).searchParams.get('id'),importMetadata.id)
     return route.fulfill({json:{ok:true,id:importMetadata.id,inventory:[{path:'index.html',kind:'pages',bytes:24,signals:[]},{path:'style.css',kind:'styles',bytes:24,signals:['cssAnimation']}],review:fixtureReview,options:{categories:['Barber'],styles:['Minimal'],sections:['hero','gallery']},runtimeEligible:false}})
    }
    if(request.method()==='POST'){
     assert.equal(width,390);assert.equal(request.headers()['content-type'],'application/zip')
     assert.equal(new URL(request.url()).searchParams.get('name'),'fixture.zip')
     assert.deepEqual(request.postDataBuffer(),fixtureZip,'ZIP transport preserves every raw byte across browser engines')
     const duplicate=Boolean(uploadedTemplate);uploadedTemplate=importMetadata;fixtureImports++
     return route.fulfill({status:duplicate?200:201,json:{ok:true,duplicate,import:uploadedTemplate}})
    }
    return route.fulfill({json:{ok:true,imports:uploadedTemplate?[uploadedTemplate]:[],truncated:false,limits:{archiveBytes:3*1024*1024}}})
   }
   if(request.method()!=='GET'&&name!=='portal-session'){writes++;throw Error('Admin visual QA cannot modify data: '+name)}
   const data=name==='portal-session'?{ok:true,user}:name==='webfactory-admin-overview'?{ok:true,...admin}:name==='webfactory-admin-revenue'?{ok:true,revenue}:{ok:true,records:[]}
   await route.fulfill({contentType:'application/json',body:JSON.stringify(data)})
  })
  await page.goto(origin+'/webfactory-admin');await page.locator('.gd-admin-dashboard').waitFor();await setPortalLanguage(page,lang)
  assert.equal(await page.locator('html').getAttribute('lang'),lang);assert.equal(await page.locator('html').getAttribute('data-wf-theme'),theme);assert.equal(await page.locator('.gd-admin-dashboard').evaluate(el=>getComputedStyle(el).backgroundImage),'none');assert.equal(await page.locator('.g-nav button').count(),4)
  await page.locator('.g-pagehead__actions').getByRole('button',{name:lang==='es'?'Resumen':'Overview',exact:true}).click()
  await page.locator('.wfa-sales-metrics strong').filter({hasText:'$950.00'}).waitFor()
  assert.deepEqual(await page.locator('.wfa-sales-metrics strong').allTextContents(),['$950.00','$260.00','12','$50.00'])
  await noOverflow(page);assert.equal(await page.locator('.g-dock').count(),1);
  assert.equal(await page.locator('.wfa-sales [role=img]').count(),2,'Existing revenue and refund charts remain present')
  const chart=page.locator('.wfa-sales-chart').first();await openPanelTools(chart);await chart.getByRole('button',{name:lang==='es'?'Ampliar tarjeta':'Expand card',exact:true}).click();assert.equal(await chart.getAttribute('role'),'dialog');await page.keyboard.press('Escape');assert.equal(await chart.getAttribute('role'),null)
  for(const name of lang==='es'?['Clientes','Operaciones','Recursos','Resumen']:['Clients','Operations','Resources','Overview']){try{await selectPortalSection(page,name)}catch(error){console.error('Admin navigation fixture diagnostic',JSON.stringify({name,locale:await page.locator('html').getAttribute('lang'),url:page.url(),headings:await page.locator('.gd-admin-work h1').allTextContents(),navigation:await page.locator('.gd-navigation').allTextContents()}));throw error}
   if(name===(lang==='es'?'Recursos':'Resources')){
    const meter=page.locator('.wfa-factory-usage')
    await meter.getByText('Factory AI',{exact:true}).waitFor()
    assert.equal(await meter.getByRole('status').count(),1)
    assert((await meter.textContent()).includes('7 / 8'))
    assert.equal(await meter.getByText('—',{exact:true}).count(),2)
    assert(await meter.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    const panel=page.locator('.wfa-template-import')
    await panel.getByRole('heading',{name:lang==='es'?'Biblioteca de plantillas':'Template library',exact:true}).waitFor()
    await panel.getByText(lang==='es'?'No hay archivos en esta lista.':'There are no files in this list.',{exact:true}).waitFor()
    assert.equal(await panel.locator('input[type=file]').count(),1)
    const liquid=panel.locator('.wf-liquid-upload');await liquid.locator('[data-part=outer][d]').waitFor({state:'attached'})
    assert.equal(await liquid.locator('[data-part=iconDark]').evaluate(el=>getComputedStyle(el).stroke),theme==='dark'?'rgb(246, 246, 245)':'rgb(28, 28, 24)')
    assert.equal(await liquid.getAttribute('data-phase'),'idle');await noOverflow(page)
    const paper=liquid.locator('[data-part=card]')
    assert.equal(await paper.evaluate(el=>getComputedStyle(el).opacity),'1','original idle document is visible')
    assert.equal(await paper.locator('[data-part=badgeText]').textContent(),'PDF')
    assert(await paper.evaluate(el=>{const r=el.getBoundingClientRect(),w=el.closest('.wf-liquid-upload-wrap').getBoundingClientRect();return r.top>=w.top-1&&r.bottom<=w.bottom+1&&r.left>=w.left-1&&r.right<=w.right+1}),'floating paper fits its responsive wrapper')
    assert.equal(await panel.locator('input[type=file]').evaluate(el=>el.files.length),0,'illustration is not a selected file')
    if(width===390){
     const send=panel.getByRole('button',{name:lang==='es'?'Guardar ZIP':'Save ZIP',exact:true})
     for(let i=0;i<2;i++){
      const fixtureFile={name:'fixture.zip',mimeType:'application/zip',buffer:fixtureZip}
      if(i===0){
       // The original drag gesture must open one real native picker, without sending a demo file.
       // An element can be in the viewport but covered by the bottom dock.
       await panel.locator('.wf-liquid-upload-wrap').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
       const doc=await paper.boundingBox(),pill=await liquid.boundingBox()
       assert.ok(doc&&pill)
       assert.ok(await liquid.evaluate(el=>{
        const r=el.getBoundingClientRect()
        return el.contains(el.getRootNode().elementFromPoint(r.x+r.width/2,r.y+r.height/3))
       }),'drop target is clear of the fixed dock')
       // Arm browser interception before the gesture starts. Enabling it
       // concurrently with mouse.up can miss the synchronous native click.
       const chosen=page.waitForEvent('filechooser')
       await page.mouse.move(doc.x+doc.width/2,doc.y+doc.height/2)
       await page.mouse.down()
       await page.mouse.move(pill.x+pill.width/2,pill.y+pill.height/3,{steps:8})
       await page.waitForFunction(()=>document.querySelector('.wfa-template-import .wf-liquid-upload')?.dataset.label==='release')
       await page.mouse.up()
       const chooser=await chosen
       assert.equal(fixtureImports,0);assert.equal(await panel.locator('input[type=file]').evaluate(el=>el.files.length),0)
       await chooser.setFiles(fixtureFile)
      }else await panel.locator('input[type=file]').setInputFiles(fixtureFile)
      await panel.locator('.wf-liquid-upload[data-phase=selected]').waitFor({state:'attached'})
      // Exercise normal motion on one actual binary fixture per browser, in
      // addition to the reduced-motion matrix. A fast HTTP result must still
      // display the original paced ride before the green finish.
      const fullMotion=i===0&&lang==='en'&&theme==='dark'
      if(fullMotion){
       await page.emulateMedia({reducedMotion:'no-preference'})
       await liquid.evaluate(el=>{
        const times={}
        const observer=new MutationObserver(()=>{const phase=el.dataset.phase;if(!(phase in times))times[phase]=performance.now()})
        observer.observe(el,{attributes:true,attributeFilter:['data-phase']})
        el.__uploadMotion={times,observer}
       })
      }
      await send.click()
      const result=i?(lang==='es'?'El archivo ya estaba guardado · fixture.zip':'File already saved · fixture.zip'):(lang==='es'?'Archivo guardado · fixture.zip':'File saved · fixture.zip')
      await panel.getByRole('status').filter({hasText:result}).waitFor()
      if(fullMotion)await page.waitForFunction(()=>{
       const el=document.querySelector('.wfa-template-import .wf-liquid-upload')
       const pct=Number.parseInt(el?.querySelector('[data-part=pct]')?.textContent||'',10)
       return el?.dataset.phase==='uploading'&&pct>=10&&pct<90
      })
      await panel.locator('.wf-liquid-upload[data-phase=done]').waitFor({state:'attached'})
      if(fullMotion){
       const times=await liquid.evaluate(el=>{const {times,observer}=el.__uploadMotion;observer.disconnect();delete el.__uploadMotion;return times})
       assert.ok(times.finishing-times.uploading>=1500,'fast confirmed transfer retains original staged progress timing')
       await page.emulateMedia({reducedMotion:'reduce'})
      }
     }
     assert.equal(fixtureImports,2);assert.equal(await panel.locator('.wfa-template-import-list li').count(),1)
     await panel.getByRole('button',{name:lang==='es'?'Actualizar archivos':'Refresh files',exact:true}).click()
     await panel.locator('.wfa-template-import-list li').getByText('fixture.zip',{exact:true}).waitFor()
     await panel.locator('details summary').click()
     await panel.getByText(importMetadata.id,{exact:true}).waitFor()
     await panel.getByRole('button',{name:lang==='es'?'Configurar plantilla':'Configure template',exact:true}).click()
     const review=panel.locator('.wfa-template-review')
     await review.getByLabel(lang==='es'?'Categoría':'Category',{exact:true}).selectOption('Barber')
     await review.getByLabel(lang==='es'?'Estilo visual':'Visual style',{exact:true}).selectOption('Minimal')
     const save=review.getByRole('button',{name:lang==='es'?'Guardar configuración':'Save configuration',exact:true})
     assert.equal(await review.locator('[name=rights],[name=rightsReference],[name=decision],[name=reviewCompleted],[name=note]').count(),0)
     assert.doesNotMatch(await review.innerText(),/derechos|licencia|rights|licen[cs]e/i)
     await save.click()
     await review.getByRole('alert').filter({hasText:lang==='es'?'Selecciona al menos una sección.':'Select at least one section.'}).waitFor()
     assert.equal(fixtureReview,null)
     await review.getByRole('checkbox',{name:lang==='es'?'Portada':'hero',exact:true}).check()
     await review.getByRole('checkbox',{name:lang==='es'?'Galería':'gallery',exact:true}).check()
     await save.press('Enter')
     await review.getByRole('status').filter({hasText:lang==='es'?'Configuración guardada.':'Configuration saved.'}).waitFor()
     await review.locator('.wfa-template-adaptation').waitFor()
     assert.equal(await save.isDisabled(),true)
     assert.equal(fixtureReview.runtimeEligible,false)
     await review.getByRole('button',{name:lang==='es'?'Cerrar configuración':'Close configuration',exact:true}).click()
     await panel.getByRole('button',{name:lang==='es'?'Configurar plantilla':'Configure template',exact:true}).click()
     await review.getByText(lang==='es'?'Plantilla configurada':'Template configured',{exact:true}).waitFor()
     await review.getByRole('button',{name:lang==='es'?'Ver adaptaciones':'View adaptations',exact:true}).click()
     const adaptation=review.locator('.wfa-template-adaptation')
     await adaptation.getByLabel(lang==='es'?'Plantilla base nativa':'Native base template',{exact:true}).selectOption('northline-barber')
     const variants=adaptation.getByLabel(lang==='es'?'Variante de Galería':'Variant for gallery',{exact:true})
     assert.match(await variants.locator('option[value="gallery-luxury-image-motion-v1|isla-living"]').textContent(),lang==='es'?/Revelado de galería nativo/:/Native gallery reveal/)
     await variants.selectOption('gallery-luxury-image-motion-v1|isla-living')
     await adaptation.getByRole('button',{name:lang==='es'?'Crear versión y previsualizar':'Create version and preview',exact:true}).click()
     await adaptation.getByRole('status').filter({hasText:lang==='es'?'Versión de adaptación creada.':'Adaptation version created.'}).waitFor()
     const frame=adaptation.frameLocator('iframe')
     await frame.locator('.template-site.visual-minimal').waitFor()
     await frame.locator('[data-template-composition-resource="gallery-luxury-image-motion-v1"]').waitFor()
     await adaptation.getByText(lang==='es'?'Movimiento nativo: Revelado de galería nativo':'Native motion: Native gallery reveal',{exact:true}).waitFor()
     assert.equal(await frame.locator('[data-template-composition-motion="gallery-image-reveal-v1"] figure').first().evaluate(el=>getComputedStyle(el).animationName),'none')
     await adaptation.getByLabel(lang==='es'?'Dispositivo':'Device',{exact:true}).selectOption('tablet')
     assert.equal(await adaptation.locator('iframe').evaluate(el=>el.style.width),'768px')
     await adaptation.getByRole('button',{name:lang==='es'?'Cerrar vista previa':'Close preview',exact:true}).click()
     await adaptation.getByRole('button',{name:lang==='es'?'Ver versión':'View version',exact:true}).click()
     await frame.locator('[data-template-composition-resource="gallery-luxury-image-motion-v1"]').waitFor()
     assert.equal(fixtureAdaptation.runtimeEligible,false)
     const release=adaptation.locator('.wfa-template-release')
     await release.getByText(lang==='es'?'Sin versión activa':'No active version',{exact:true}).waitFor()
     assert.equal(fixtureRelease.revision,0)
     assert.equal(await release.locator('input').count(),0)
     assert.doesNotMatch(await release.innerText(),/aprob|approv|confirm/i)
     const activate=release.getByRole('button',{name:lang==='es'?'Activar para Factory AI':'Activate for Factory AI',exact:true})
     await activate.press('Enter')
     await release.getByRole('status').filter({hasText:lang==='es'?'Versión activada.':'Version activated.'}).waitFor()
     assert.equal(fixtureRelease.revision,1);assert.equal(fixtureRelease.activeVersion,fixtureAdaptation.id)
     await release.getByRole('button',{name:lang==='es'?'Desactivar versión':'Deactivate version',exact:true}).click()
     await release.getByRole('status').filter({hasText:lang==='es'?'Versión desactivada.':'Version deactivated.'}).waitFor()
     assert.equal(fixtureRelease.revision,2);assert.equal(fixtureRelease.activeVersion,null);assert.equal(fixtureRelease.runtimeEligible,false)
     assert.equal(await panel.getByRole('button',{name:/publish|publicar|approve|aprobar/i}).count(),0)
    }
   }
   await noOverflow(page)
  }
  assert.equal(writes,0);assert.deepEqual(errors,[]);console.log(`PASS admin hierarchy, verified fixture revenue, contrast, chart focus and destinations ${width} ${theme} ${lang}`);await context.close()
 }
}finally{await browser.close();await new Promise(resolve=>server.httpServer.close(resolve))}
