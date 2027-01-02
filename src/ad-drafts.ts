type DraftFile={file:File;slot:number;coverTime?:number}
export type AdDraft={
 publicLocation?:{address:string;mapsUrl:string;point?:{lat:number;lng:number}|null};promotion?:string;item?:string;id:string;title:string;body:string;brand:string;municipality:string;category:string;destination:string
 files:DraftFile[]
}
type StoredFile=DraftFile|(Omit<DraftFile,'file'>&{bytes:ArrayBuffer;name:string;type:string;lastModified:number})
type StoredDraft=Omit<AdDraft,'files'>&{files:StoredFile[]}

export async function draftsFor(account:string,change?:AdDraft|string):Promise<AdDraft[]>{
 // Read the bytes before opening the transaction. WebKit can reject a
 // disk-backed File from the file picker when cloning it into IndexedDB.
 let next:StoredDraft|undefined
 if(change&&typeof change!=='string'){
  const files:StoredFile[]=[]
  for(const {file,slot,coverTime} of change.files){
   files.push({bytes:await file.arrayBuffer(),name:file.name,type:file.type,lastModified:file.lastModified,slot,coverTime})
  }
  next={...change,files}
 }
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('wf-ad-drafts',1)
  request.onupgradeneeded=()=>request.result.createObjectStore('drafts')
  request.onerror=()=>reject(request.error)
  request.onsuccess=()=>{
   const db=request.result
   const tx=db.transaction('drafts',change?'readwrite':'readonly')
   const store=tx.objectStore('drafts')
   const read=store.get(account)
   let rows:StoredDraft[]=[]
   read.onsuccess=()=>{
    rows=read.result||[]
    if(!change)return
    const key=typeof change==='string'?change:change.id
    rows=rows.filter(row=>row.id!==key)
    if(next)rows.unshift(next)
    store.put(rows,account)
   }
   tx.onabort=()=>{db.close();reject(tx.error)}
   tx.oncomplete=()=>{
    db.close()
    try{
     resolve(rows.map(row=>({...row,files:row.files.map(entry=>'file' in entry?entry:{
      file:new File([entry.bytes],entry.name,{type:entry.type,lastModified:entry.lastModified}),
      slot:entry.slot,coverTime:entry.coverTime
     })})))
    }catch(error){reject(error)}
   }
  }
 })
}
