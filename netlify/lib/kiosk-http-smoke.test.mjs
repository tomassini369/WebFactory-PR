import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'

// Exercise the actual CI script offline. A failed assertion must never be replayed.
function run(mode){
 const code=`
 process.env.PREVIEW_URL='https://deploy-preview-1--webfactorypr.netlify.app'
 let attempts=0,index=0
 const expected=[401,401,401,403,405,401,401,403,400,413,405,401,401,200]
 globalThis.fetch=async()=>{
  if(index===2){
   console.log('probe',++attempts)
   if('${mode}'==='wrong')return new Response(null,{status:200})
   if('${mode}'==='persistent'||attempts===1)throw new TypeError('fetch failed',{cause:{code:'ECONNRESET'}})
  }
  return new Response(null,{status:expected[index++],headers:{'cache-control':'no-store','x-robots-tag':'noindex','referrer-policy':'no-referrer'}})
 }
 await import('./scripts/kiosk-http-smoke.mjs')
 `
 return spawnSync(process.execPath,['--input-type=module','-e',code],{encoding:'utf8',timeout:10000})
}
test('kiosk probes resume on transport reset and keep every status and privacy check',()=>{
 const result=run('once')
 assert.equal(result.status,0,result.stderr)
 assert.equal(result.stdout.match(/PASS kiosk boundary/g)?.length,13)
 assert.match(result.stdout,/PASS kiosk route/)
 assert.match(result.stderr,/ECONNRESET/)
})
test('an unexpected success on a protected request fails immediately',()=>{
 const result=run('wrong')
 assert.equal(result.status,1)
 assert.match(result.stderr,/private background deletion/)
 assert.doesNotMatch(result.stderr,/Retry kiosk/)
})
test('persistent resets fail after three attempts',()=>{
 const result=run('persistent')
 assert.equal(result.status,1)
 assert.match(result.stderr,/attempt 3/)
 assert.equal(result.stdout.match(/probe /g)?.length,3)
})
