import test from 'node:test'
import assert from 'node:assert/strict'
import {businessLink,consumerSection} from '../../src/consumer-navigation.ts'

const root=new URL('https://webfactorypr.com/')
test('marketplace visits preserve the product and carry the return context',()=>{
 const listing=new URL(businessLink('/negocios/faro',root),root)
 assert.equal(listing.searchParams.get('desde'),'marketplace')
 assert.equal(businessLink('/sites/faro?item=corte#catalog',listing),'/sites/faro?item=corte&desde=marketplace#catalog')
})
test('profile section survives both business pages',()=>{
 const profile=new URL('/cuenta#favoritos',root)
 const listing=new URL(businessLink('/negocios/faro',profile),root)
 const site=new URL(businessLink('https://webfactorypr.com/sites/faro',listing),root)
 assert.equal(consumerSection(site),'favoritos')
})
test('external advertiser destinations stay intact',()=>{
 assert.equal(businessLink('https://example.org/sites/test',root),'https://example.org/sites/test')
})
