// Count a placement once per page after a full second at least half visible.
const seen=new Set<string>()
export function adEvent(id:string|undefined,kind:'views'|'clicks'|'shares'){
 if(!id||!/^[a-f0-9-]{36}$/.test(id))return
 if(kind==='views'){
  if(seen.has(id))return
  seen.add(id)
 }
 void fetch('/.netlify/functions/marketplace-ad-event',{method:'POST',keepalive:true,
  headers:{'Content-Type':'application/json'},body:JSON.stringify({id,kind})}).catch(()=>{})
}
export function watchAd(id?:string){
 if(!id||seen.has(id)||typeof IntersectionObserver==='undefined')return
 return (element:HTMLElement|null)=>{
  if(!element)return
  let visible=false,timer:number|undefined
  const update=()=>{
   clearTimeout(timer)
   if(visible&&!document.hidden&&!seen.has(id))timer=window.setTimeout(()=>adEvent(id,'views'),1000)
  }
  const observer=new IntersectionObserver(([entry])=>{visible=entry.intersectionRatio>=.5;update()},{threshold:.5})
  observer.observe(element)
  document.addEventListener('visibilitychange',update)
  return ()=>{observer.disconnect();clearTimeout(timer);document.removeEventListener('visibilitychange',update)}
 }
}
