export type AdDraft={
 id:string;title:string;body:string;brand:string;municipality:string;category:string;destination:string
 files:{file:File;slot:number;coverTime?:number}[]
}
export function draftsFor(account:string,change?:AdDraft|string):Promise<AdDraft[]>{
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('wf-ad-drafts',1)
  request.onupgradeneeded=()=>request.result.createObjectStore('drafts')
  request.onerror=()=>reject(request.error)
  request.onsuccess=()=>{
   const db=request.result
   const tx=db.transaction('drafts',change?'readwrite':'readonly')
   const store=tx.objectStore('drafts')
   const read=store.get(account)
   let rows:AdDraft[]=[]
   read.onsuccess=()=>{
    rows=read.result||[]
    if(!change)return
    const key=typeof change==='string'?change:change.id
    rows=rows.filter(row=>row.id!==key)
    if(typeof change!=='string')rows.unshift(change)
    store.put(rows,account)
   }
   tx.onabort=()=>{db.close();reject(tx.error)}
   tx.oncomplete=()=>{db.close();resolve(rows)}
  }
 })
}
