import test from 'node:test'
import assert from 'node:assert/strict'
import {applyPageContent} from '../functions/client-admin.mjs'
import {pageGallery} from '../../shared/page-gallery.mjs'

const site={siteId:'one',design:{templateSlug:'a'},business:{},servicePlan:{subscriptionStatus:'active'}}
const image=async()=>({metadata:{contentType:'image/png'}})
const page={hero:'sites/one/cover',gallery:[1,'sites/one/new',0],hidden:['about']}
test('page content keeps template photos in order without copying template files',async()=>{
  const business={}
  await applyPageContent(site,business,page,image)
  assert.deepEqual(business.galleryAssetKeys,['sites/one/new'])
  assert.deepEqual(pageGallery(['new'],['a','b'],business.galleryLayout,'a'),['b','new','a'])
  assert.deepEqual(pageGallery(['new'],['c'],business.galleryLayout,'other'),['new'])
  assert.deepEqual(pageGallery([],['a'],undefined,'a'),['a'])
  await applyPageContent(site,business,{...page,gallery:[]},image)
  assert.deepEqual(pageGallery([],['a'],business.galleryLayout,'a'),[])
})
test('page content rejects foreign images, invalid slots, unsupported sections and inactive plans',async()=>{
  for(const change of [{gallery:['sites/two/test']},{hero:'sites/one/../two'},{gallery:[-1]},{gallery:[0,0]},{hidden:['payments']}])
    await assert.rejects(applyPageContent(site,{}, {...page,...change},image))
  await assert.rejects(applyPageContent(site,{},page,async()=>({metadata:{contentType:'audio/mpeg'}})))
  await assert.rejects(applyPageContent({...site,servicePlan:{}},{},page,image),{status:403})
})

test('independent story images preserve gallery order and enforce ownership',async()=>{
  const business={}
  const about=['sites/one/story','']
  await applyPageContent(site,business,{...page,about},image)
  assert.deepEqual(business.aboutAssetKeys,about)
  assert.deepEqual(business.galleryAssetKeys,['sites/one/new'])
  await applyPageContent(site,business,{...page,gallery:[]},image)
  assert.deepEqual(business.aboutAssetKeys,about)
  for(const invalid of [['sites/two/a',''],['a'],['',false],['','sites/one/../b']])
    await assert.rejects(applyPageContent(site,{}, {...page,about:invalid},image))
})
