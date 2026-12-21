import test from 'node:test'
import assert from 'node:assert/strict'
import {prepareBuilderMedia,copyBuilderDraftAsset} from './builder-media.mjs'
import {png,mp3} from '../../scripts/fixtures/factory-media.mjs'
const draftId='isolated-fixture-draft-123456',siteId='site-fixture'
test('staging validates image and actual MP3 content, strips private tags and rejects forged MIME',async()=>{
 const image=await prepareBuilderMedia(new File([png],'cover.png',{type:'image/png'}))
 const audio=await prepareBuilderMedia(new File([mp3],'song.mp3',{type:'audio/mpeg'}))
 assert.deepEqual(image,png)
 assert.ok(audio.length<mp3.length)
 assert.equal(audio[0],255)
 await assert.rejects(prepareBuilderMedia(new File([png],'fake.mp3',{type:'audio/mpeg'})),/MPEG Layer III/)
 await assert.rejects(prepareBuilderMedia(new File([mp3],'fake.png',{type:'image/png'})),/does not match/)
 await assert.rejects(prepareBuilderMedia(new File(['fixture'],'notes.txt',{type:'text/plain'})),/Unsupported/)
})
test('final staging copy validates scope, MIME, expiry and uses the actual tenant music path',async()=>{
 const stage=new Map(),written=new Map()
 const draftStore={async get(k){return stage.get(k)?.bytes},async getMetadata(k){return {metadata:stage.get(k)?.metadata}}}
 const assetStore={async set(k,bytes,opts){written.set(k,{bytes,metadata:opts.metadata})}}
 const logo='drafts/'+draftId+'/logo.png',song='drafts/'+draftId+'/song.mp3',fake='drafts/'+draftId+'/fake.png'
 stage.set(logo,{bytes:png,metadata:{contentType:'image/png',size:png.length}})
 stage.set(song,{bytes:mp3,metadata:{contentType:'audio/mpeg',size:mp3.length}})
 stage.set(fake,{bytes:mp3,metadata:{contentType:'image/png'}})
 const copy=(assetKey,label,audio=false)=>copyBuilderDraftAsset({draftStore,assetStore,assetKey,draftId,siteId,label,audio})
 const image=await copy(logo,'logo')
 const music=await copy(song,'track',true)
 assert.match(image,/^sites\/site-fixture\/logo-[a-f0-9-]{36}$/)
 assert.match(music,/^sites\/site-fixture\/music\/[a-f0-9-]{36}\.mp3$/)
 assert.deepEqual(written.get(image).bytes,png)
 assert.ok(written.get(music).bytes.length<mp3.length)
 await assert.rejects(copy('drafts/another-draft/cover.png','hero'),/scope/)
 await assert.rejects(copy('drafts/'+draftId+'/expired.png','hero'),/expired/)
 await assert.rejects(copy(song,'hero'),/Unexpected/)
 await assert.rejects(copy(fake,'hero'),/Invalid staged image/)
 assert.equal(written.size,2)
})
