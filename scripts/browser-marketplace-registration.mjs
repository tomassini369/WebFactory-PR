import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
const live=process.env.QA_ORIGIN,origin=live||'http://127.0.0.1:5329'
const server=live?null:await preview({preview:{host:'127.0.0.1',port:5329}})
const browser=await chromium.launch({executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox'],...(live&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})})
try{
for(const verified of [false,true]){
 const page=await browser.newPage({ignoreHTTPSErrors:true,serviceWorkers:'block',viewport:{width:verified?1440:390,height:844}})
 page.setDefaultTimeout(18000)
 let session=false,registered=false,recovered=false,changes=0
 await page.addInitScript(lang=>localStorage.setItem('webfactory-language',lang),verified?'en':'es')
 await page.route('**/.netlify/**',r=>{
 const path=new URL(r.request().url()).pathname.split('/').pop()
 if(path==='portal-recovery'){recovered=true;return r.fulfill({json:{ok:true}})}
 if(path==='marketplace-credentials'){assert(session);changes++;return r.fulfill({json:{ok:true,pending:true}})}
 if(path==='settings')return r.fulfill({json:{disable_signup:false,autoconfirm:false,external:{email:true}}})
 if(path==='marketplace-register'){
  const p=r.request().postDataJSON()
  if(p.action==='confirm'){assert(registered);session=true;return r.fulfill({json:{ok:true,signedIn:true}})}
  assert(p.acceptedTerms&&p.adult&&p.name)
  registered=true;return r.fulfill({status:verified?201:202,json:{ok:true,confirmationRequired:!verified}})
 }
 if(path==='portal-login'){assert(registered&&verified);session=true}
 if(path==='portal-session')return r.fulfill({json:{ok:true,user:session?{id:'qa',email:'qa@example.invalid',name:'QA',confirmedAt:'2026-12-12',roles:[],mfa:{required:false,verified:false}}:null}})
 return r.fulfill({json:{ok:true,entries:[],truncated:false,ads:[],offers:[],profile:{name:'QA',municipality:'',favorites:[],following:[],needsAcceptance:false,restricted:false,revision:0}}})
 })
 await page.goto(origin+'/cuenta?qa=forms154',{waitUntil:'domcontentloaded'})
 await page.locator('a[href="/cuenta?modo=recuperar"]').click()
 assert.equal(await page.locator('.mk-auth-form input[type=password]').count(),0)
 await page.locator('input[name=email]').fill('qa@example.invalid')
 await page.locator('.mk-auth-form > button').click()
 await page.locator('.mk-auth-card [role=status]').waitFor()
 assert(recovered)
 await page.locator('.mk-auth-links a[href="/cuenta?modo=crear"]').click()
 await page.locator('input[name=surname]').waitFor()
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 for(const [name,value] of Object.entries({name:'QA',surname:'User',email:'qa@example.invalid',repeatEmail:'qa@example.invalid',repeatPassword:'isolated fixture password',password:'isolated fixture password'}))await page.locator('.mk-auth-form input[name='+name+']').fill(value)
 for(const box of await page.locator('.mk-auth-form input[type=checkbox]').all())await box.check()
 const reveal=page.locator('.wf-account-secret button').first()
 await reveal.click()
 assert.equal(await page.locator('input[name=password]').getAttribute('type'),'text')
 assert.equal(await page.locator('input[name=repeatPassword]').getAttribute('type'),'password')
 await reveal.click()
 for(const [name,correct] of [['repeatEmail','qa@example.invalid'],['repeatPassword','isolated fixture password']]){
  const field=page.locator('input[name='+name+']')
  await field.fill('wrong-value@example.invalid')
  await page.locator('.mk-auth-form > button').click()
  await page.locator('[role=alert]').filter({hasText:/coinciden|match/}).waitFor()
  assert(!registered)
  await field.fill(correct)
 }
 await page.locator('.mk-auth-form > button').click()
 if(!verified){
 await page.locator('[role=status]').filter({hasText:/Check your email|Revisa tu correo/}).waitFor()
 assert(!session)
 await page.goto(origin+'/cuenta?qa=welcome154#confirmation_token=fixture',{waitUntil:'domcontentloaded'})
 await page.locator('.mk-auth-card .mk-account-button').click()
 }
 await page.waitForURL(origin+'/cuenta#mi-perfil')

 await page.locator('[data-view="mi-perfil"]').waitFor()
 await page.goto(origin+'/cuenta#perfil',{waitUntil:'domcontentloaded'})
 await page.locator('.mk-security').getByText(/Correo confirmado|Email verified/).waitFor()
 await page.locator('.mk-security-row').first().click()
 await page.locator('input[name=currentPassword]').fill('isolated fixture password')
 await page.locator('input[name=newEmail]').fill('changed@example.invalid')
 await page.locator('input[name=repeatEmail]').fill('changed@example.invalid')
 await page.locator('.mk-security form > button').click()
 await page.locator('.mk-security [role=status]').waitFor()
 assert.equal(changes,1)
 await page.locator('.mk-security-row').last().click()
 await page.locator('input[name=newPassword]').waitFor()
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 console.log('PASS verified=',verified)
 await page.close()
}
}finally{await browser.close();await server?.close()}
