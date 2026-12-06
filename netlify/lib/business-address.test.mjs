import test from 'node:test'
import assert from 'node:assert/strict'
import edge from '../edge-functions/business-address.js'
import {businessAddress} from '../../shared/business-address.mjs'
import {createAddressResolver} from '../functions/business-address.mjs'

const prod='https://webfactorypr.com',preview='https://deploy-preview-154--webfactorypr.netlify.app'
const site={siteId:'site-a',slug:'faro-norte-qa-152',status:'active',servicePlan:{billingModel:'complimentary'}}
test('business share and QR addresses preserve the deployment boundary',()=>{
  assert.equal(businessAddress(prod,'faronorte','site-a',true),'https://faronorte.webfactorypr.com/')
  assert.equal(businessAddress(prod,'faronorte','site-a'),prod+'/sites/faronorte')
  assert.equal(businessAddress(prod,'www','site-a',true),'https://wf--site-a.webfactorypr.com/')
  assert.equal(businessAddress(prod,'a'.repeat(64),'site-a',true),'https://wf--site-a.webfactorypr.com/')
  assert.equal(businessAddress(preview,site.slug,'site-qa-marketplace-152'),preview+'/visitar/faronorte')
})
test('only the business host root redirects; canonical, www and preview pass through',()=>{
  for(const host of [prod,'https://www.webfactorypr.com',preview])assert.equal(edge(new Request(host)),undefined)
  const host='https://faronorte.webfactorypr.com'
  assert.equal(edge(new Request(host+'/?item=corte')).headers.get('location'),prod+'/visitar/faronorte?item=corte')
  assert.equal(edge(new Request(host+'/client-admin')).status,404)
  assert.equal(edge(new Request(host,{method:'POST'})).status,405)
})
test('the tenant registry resolves active businesses and retained aliases inside the preview',async()=>{
  const resolve=createAddressResolver(async label=>label==='faronorte'?site:null,async id=>id===site.siteId?site:null)
  for(const label of ['faronorte','wf--site-a','missing','bad--address']){
    const response=await resolve(new Request(preview+'/visitar/'+label+'?item=corte'),{params:{label},deploy:{context:'deploy-preview'}})
    if(['faronorte','wf--site-a'].includes(label))assert.equal(response.headers.get('location'),preview+'/sites/'+site.slug+'?item=corte')
    else assert.equal(response.status,404)
  }
  const unavailable=createAddressResolver(async()=>({...site,status:'suspended'}))
  assert.equal((await unavailable(new Request(prod),{params:{label:'faronorte'}})).status,404)
})
