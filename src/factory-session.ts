// Only the current tab can resume its draft on reload. IndexedDB keeps File
// objects intact without base64 expansion or putting photos in localStorage.
const pointer='wf-factory-session-v1'
const ttl=24*60*60*1000
type Entry<T>={id:string;expires:number;draft:T}
let connection:Promise<IDBDatabase>|undefined
function database(){
 return connection??=new Promise<IDBDatabase>((resolve,reject)=>{
  const req=indexedDB.open('wf-factory-session',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('drafts',{keyPath:'id'}).createIndex('expiry','expires')
  req.onsuccess=()=>resolve(req.result)
  req.onerror=req.onblocked=()=>reject(Error('Storage unavailable'))
 })
}
async function transaction<T>(action:(store:IDBObjectStore)=>IDBRequest<T>){
 const db=await database()
 return new Promise<T>((resolve,reject)=>{
  const tx=db.transaction('drafts','readwrite')
  tx.onabort=()=>reject(tx.error)
  const req=action(tx.objectStore('drafts'))
  tx.oncomplete=()=>resolve(req.result)
 })
}
export function factorySession<T>(){
 let id='',closed=false
 return {
  get text(){return sessionStorage.getItem(pointer+'-text-'+id)||''},
  set text(value:string){
   if(!id||closed)return
   if(value)sessionStorage.setItem(pointer+'-text-'+id,value)
   else sessionStorage.removeItem(pointer+'-text-'+id)
  },
  async open(){
   const navigation=performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined
   const previous=sessionStorage.getItem(pointer)
   const resume=navigation?.type==='reload'&&previous
   if(previous&&!resume)sessionStorage.removeItem(pointer+'-text-'+previous)
   id=resume||crypto.randomUUID()
   sessionStorage.setItem(pointer,id)
   const row=await transaction(store=>{
    const expired=store.index('expiry').openKeyCursor(IDBKeyRange.upperBound(Date.now()))
    expired.onsuccess=()=>{const cursor=expired.result;if(cursor){store.delete(cursor.primaryKey);cursor.continue()}}
    return store.get(id)
   }) as Entry<T>|undefined
   if(!closed&&row&&row.expires>Date.now())return row.draft
   if(row)sessionStorage.removeItem(pointer+'-text-'+id)
  },
  async save(draft:T){
   if(closed||!id||sessionStorage.getItem(pointer)!==id)throw Error('Session ended')
   await transaction(store=>store.put({id,expires:Date.now()+ttl,draft}))
  },
  async discard(){
   closed=true
   try{sessionStorage.removeItem(pointer+'-text-'+id);if(sessionStorage.getItem(pointer)===id)sessionStorage.removeItem(pointer)}catch{/* unavailable */}
   if(id)await transaction(store=>store.delete(id)).catch(()=>{})
  }
 }
}
export function restoreFiles<T extends {assets:{url:string;file:File}[]}>(draft:T){
 const links=new Map(draft.assets.map(asset=>[asset.url,URL.createObjectURL(asset.file)]))
 function rebind(value:any):any{
  if(typeof value==='string')return links.get(value)??value
  if(!value||typeof value!=='object'||value instanceof Blob)return value
  if(Array.isArray(value))return value.map(rebind)
  return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,rebind(v)]))
 }
 return rebind(draft) as T
}
