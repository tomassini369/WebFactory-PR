import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const script=readFileSync(new URL('../../assets/theme-bootstrap.js',import.meta.url),'utf8')
function page(pathname,hour,minute=0,values=new Map()){
  let time=new Date(2026,11,15,hour,minute)
  const context={
    window:{},location:{pathname},document:{documentElement:{dataset:{}}},
    Date:class extends Date{constructor(date=time){super(date)}},
    localStorage:{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}
  }
  runInNewContext(script,context)
  return {initial:context.document.documentElement.dataset.wfTheme,
    resolve:context.window.wfAppearance.resolve,
    at:(day,h,m=0)=>{time=new Date(2026,11,day,h,m)}}
}
test('local first paint and live changes across both boundaries',()=>{
  for(const path of ['/','/cuenta/','/negocios/demo','/pagar','/pay/demo/token','/track/token']){
    const p=page(path,5,59)
    assert.equal(p.initial,'dark')
    for(const [h,m,expected] of [[6,0,'light'],[18,59,'light'],[19,0,'dark'],[23,59,'dark']]){
      p.at(15,h,m)
      assert.equal(p.resolve(path),expected)
      assert.equal(page(path,h,m).initial,expected)
    }
  }
})
test('night override lasts through midnight but expires at dawn',()=>{
  const values=new Map()
  const p=page('/',21,0,values)
  p.resolve('/','light')
  assert.equal(page('/cuenta',22,0,values).initial,'light')
  p.at(16,0)
  assert.equal(p.resolve('/'),'light')
  p.at(16,19)
  assert.equal(p.resolve('/'),'dark')
  p.at(17,8)
  p.resolve('/','dark')
  p.at(18,9)
  assert.equal(p.resolve('/'),'light')
})
test('business and platform defaults and overrides remain separate',()=>{
  const values=new Map()
  const p=page('/client-admin/',9,0,values)
  assert.equal(p.initial,'dark')
  assert.equal(p.resolve('/webfactory-admin'),'light')
  p.resolve('/client-admin','light')
  p.resolve('/crear','dark')
  assert.equal(page('/client-admin/',9,0,values).initial,'light')
  assert.equal(page('/builder',9,0,values).initial,'dark')
  assert.equal(page('/',9,0,values).initial,'light')
})
test('blocked storage still allows manual choice',()=>{
  const p=page('/client-admin',10,0,null)
  assert.equal(p.initial,'dark')
  p.resolve('/client-admin','light')
  assert.equal(p.resolve('/client-admin'),'light')
})
