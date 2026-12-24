import {useEffect} from 'react'

type Visit={id:string;at:number}
const key=(slug:string)=>'wf-marketplace-visit:'+slug
export function currentVisit(slug?:string):Visit|null{
 try{
  const value=JSON.parse(sessionStorage.getItem(key(slug||''))||'null')
  return value&&Date.now()-value.at<1800000?value:null
 }catch{return null}
}
export function trackDirectoryDirections(slug:string,location?:string){
 if(navigator.doNotTrack==='1')return
 const visit=new Date(Date.now()-14400000).toISOString().slice(0,10)+'.'+crypto.randomUUID()
 void fetch('/.netlify/functions/marketplace-audience',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,visit,location,kind:'directoryDirections'}),keepalive:true}).catch(()=>{})
}
export function trackBookingStart(slug:string){
 const visit=currentVisit(slug)
 if(visit)void fetch('/.netlify/functions/marketplace-audience',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,visit:visit.id,kind:'starts'}),keepalive:true}).catch(()=>{})
}
export function useMarketplaceAudience(slug?:string){
 useEffect(()=>{
  if(!slug||navigator.doNotTrack==='1')return
  const page=new URL(location.href),params=page.searchParams
  const ref=document.referrer?new URL(document.referrer):null
  const internal=ref?.origin===page.origin
  const fromMarketplace=internal&&['/','/cuenta'].includes(ref.pathname)
  const promotion=params.get('wfPromo')||''
  const incoming=fromMarketplace||params.has('desdePerfil')||params.get('desde')==='marketplace'||!!promotion
  const ongoing=currentVisit(slug)
  if(!incoming&&!ongoing)return
  const post=(body:Record<string,unknown>)=>fetch('/.netlify/functions/marketplace-audience',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,...body}),keepalive:true}).catch(()=>undefined)
  let visit=ongoing
  if(incoming&&(!ongoing||fromMarketplace||promotion)&&(!ongoing||history.state?.audienceVisit!==ongoing.id)){
   const at=Date.now()
   visit={at,id:new Date(at-14400000).toISOString().slice(0,10)+'.'+crypto.randomUUID()}
   try{sessionStorage.setItem(key(slug),JSON.stringify(visit));history.replaceState({...history.state,audienceVisit:visit.id},'')}catch{}
   const search=params.get('wfSource')==='search'||internal&&['q','categoria','municipio','item','min','max','date'].some(k=>ref.searchParams.has(k))
   void post({visit:visit.id,kind:'visits',promotion,source:promotion?'promotion':search?'search':params.has('desdePerfil')||ref?.pathname==='/cuenta'?'profile':'feed'})
  }
  if(!visit)return
  const id=visit.id
  function click(e:MouseEvent){
   const link=e.target instanceof Element?e.target.closest('a'):null
   if(!link)return
   const url=new URL(link.href,location.href)
   const kind=url.protocol==='tel:'?'calls':/^(wa\.me|(?:api\.|www\.)?whatsapp\.com)$/.test(url.hostname)?'whatsapp':
    /^(maps\.google\.com|maps\.app\.goo\.gl)$/.test(url.hostname)||url.hostname==='www.google.com'&&url.pathname.startsWith('/maps')||url.protocol==='https:'&&(url.hostname==='waze.com'&&url.pathname==='/ul'||url.hostname==='maps.apple.com')?'directions':null
   if(kind)void post({visit:id,kind,location:link.closest<HTMLElement>('[data-audience-location]')?.dataset.audienceLocation})
  }
  document.addEventListener('click',click,true)
  return()=>document.removeEventListener('click',click,true)
 },[slug])
}
