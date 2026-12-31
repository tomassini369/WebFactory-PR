import assert from 'node:assert/strict'
import test from 'node:test'
import {businessScreenColors,contrast} from '../../shared/business-screen-colors.mjs'
import {colorPalettes} from '../../shared/color-palettes.mjs'
import {templateConfigs} from '../../src/templateData.ts'
import {createHash} from 'node:crypto'
import {createPublicOrderTrackingHandler} from '../functions/public-order-tracking.mjs'
import {publicBusinessDesign} from './public-business-design.mjs'

const looks=[...templateConfigs.map(t=>({primary:t.dark,accent:t.accent,cream:t.cream})),...colorPalettes.map(p=>({primary:p.primary,accent:p.secondary,cream:'#F3F6FB'})),
 ...['#000000','#ffffff','#ffff00','#ff0000','#0000ff','#808080'].flatMap(primary=>['#000000','#ffffff','#ffff00','#777777'].flatMap(accent=>['#ffffff','#101010'].map(cream=>({primary,accent,cream}))))]
test('every template, palette and extreme colour stays readable day and night',()=>{
 for(const look of looks)for(const [mode,c] of Object.entries(businessScreenColors(look))){
  const at=(a,b,min)=>assert(contrast(c[a]||a,c[b]||b)>=min,`${mode} ${a} on ${b} ${JSON.stringify(look)}`)
  for(const ground of ['--mk-canvas','--mk-surface','--mk-raised']){at('--mk-text',ground,7);at('--mk-muted',ground,4.5);at('--ca-icon',ground,4.5);at('--mk-control',ground,3);at('--biz-mark',ground,3)}
  at('--biz-main-ink','--biz-main',4.5);at('--biz-second-ink','--biz-second',4.5);at('--biz-mark-ink','--biz-mark',4.5);at('--biz-second-edge','--mk-surface',3);at('--biz-initial','#ffffff',4.5)
 }
})
test('the main button keeps the exact colour of the business',()=>{
 for(const look of looks)for(const c of Object.values(businessScreenColors(look)))assert.equal(c['--biz-main'],look.accent)
})
test('only the page colours leave the server',()=>{
 assert.deepEqual(publicBusinessDesign({design:{templateSlug:'barber',primary:'#112233',secondary:'url(x)',templateOverrides:['primary','style',4],notes:'private'}}),{templateSlug:'barber',primary:'#112233',secondary:'',templateOverrides:['primary']})
 assert.deepEqual(publicBusinessDesign(null),{templateSlug:'',primary:'',secondary:'',templateOverrides:[]})
})
test('order tracking sends the colours once, with the brand, and only to whoever holds the link',async()=>{
 const token='t'.repeat(32),hash=createHash('sha256').update(token).digest('hex'),record={siteId:'s',transactionId:'x',kind:'order',trackingHash:hash,items:[],status:'confirmed',paymentStatus:'paid'}
 const handler=createPublicOrderTrackingHandler({getStore:()=>({get:async key=>key===`tracking/${hash}.json`?{siteId:'s',transactionId:'x'}:key.includes('/orders/')?record:null}),getSite:async()=>({siteId:'s',business:{name:'Demo'},design:{templateSlug:'luna-market',notes:'private'}})})
 const ask=async query=>(await handler(new Request('https://example.invalid/?'+query))).json()
 assert.deepEqual((await ask(`token=${token}&brand=1`)).business,{name:'Demo',logo:'',design:{templateSlug:'luna-market',primary:'',secondary:'',templateOverrides:[]}})
 assert.equal((await ask(`token=${token}`)).business,undefined)
 assert.deepEqual(await ask(`token=${'z'.repeat(32)}&brand=1`),{ok:false,message:'Order not found.'})
})
