// Only touches the existing isolated draft-assets store, never finalized tenant assets.
export async function cleanupExpiredBuilderAssets(store,now=Date.now(),ttl=24*60*60*1000){
 let removed=0
 for await(const page of store.list({prefix:'drafts/',paginate:true})){
  for(const {key} of page.blobs){
   if(!/^drafts\/[a-zA-Z0-9-]{20,80}\//.test(key))continue
   const info=await store.getMetadata(key)
   const uploaded=Date.parse(info?.metadata?.uploadedAt||'')
   if(Number.isFinite(uploaded)&&now-uploaded>ttl){await store.delete(key);removed++}
  }
 }
 return removed
}
