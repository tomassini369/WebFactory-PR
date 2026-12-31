import AdCenter from './AdCenter'
import {useEffect,useRef,useState} from 'react'
import {usePortalSession} from './portal-session'
import type {PostMedia} from './PromotionPost'
import {startVisiblePolling} from './visible-polling'
import {requestJson} from '../shared/http-client.mjs'
import {PortalPanel} from './PortalPanel'
import './content-claims-console.css'
type Daily=Record<string,{views:number;clicks:number;likes?:number;saves?:number;shares?:number}>
export type LinkedPromotion={days?:Daily;brand?:string;destination?:string;category?:string;id:string;title:string;municipalities:string[];body:string;media:PostMedia[];endsAt:number}
export type Campaign={publicLocation?:{address:string;mapsUrl:string;point?:{lat:number;lng:number}|null};hasSession?:boolean;municipality?:string;category?:string;paidAt?:number;days?:Daily;promotion?:string;destination?:string;media?:PostMedia[];id:string;siteId:string;slug:string;brand?:string;title:string;body:string;status:string;revision:number;offer:{amount:number;days:number;terms:string};endsAt:number|null}
export async function adRequest(query:string,body?:Record<string,unknown>){return requestJson('/.netlify/functions/marketplace-ads'+query,{method:body?'POST':'GET',...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})},{requireOk:true})}

export default function MarketplaceAdvertising({siteId='',slug='',external=false,account,lang}:{account?:string;siteId?:string;slug?:string;external?:boolean;lang:'es'|'en'}){
 const es=lang==='es',[offer,setOffer]=useState<{version:string;amount:number;days:number;terms:string}|null>(null),[rows,setRows]=useState<Campaign[]>([]),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('')
 const [linked,setLinked]=useState<LinkedPromotion|null>(null),[linkedUnavailable,setLinkedUnavailable]=useState(false)
 const user=usePortalSession()
 const scope=external?{scope:'advertiser'}:{siteId}
 const returned=useRef(false)
 const gate=useRef(false),pending=rows.some(r=>r.status==='checkout_pending')
 async function readCampaigns(){const query=external?'?scope=advertiser':'?siteId='+encodeURIComponent(siteId)
  let data=await adRequest(query)
  const id=new URLSearchParams(location.search).get('marketplaceAd')
  const open=data.campaigns?.find((r:Campaign)=>r.id===id&&r.status==='checkout_pending')
  if(open&&!returned.current){
   returned.current=true
   try{
    const check=await adRequest('',{...scope,action:'verify',id,revision:open.revision})
    if(!check.pending)data=await adRequest(query)
   }catch{setError(es?'No se pudo verificar el pago.':'Unable to verify payment.')}
  }
  setLinked(data.linkedPromotion||null);setLinkedUnavailable(data.linkedPromotionUnavailable===true);setOffer(data.offer||null);setRows(Array.isArray(data.campaigns)?data.campaigns:[]);setLoaded(true)}
 async function load(){if(gate.current)return;gate.current=true;setBusy(true);setError('');try{await readCampaigns()}catch(e){setError(e instanceof Error?e.message:'Error')}finally{gate.current=false;setBusy(false)}}
 useEffect(()=>{if(!pending)return;const polling=startVisiblePolling(load,5000,{immediate:false});return()=>polling.stop()},[siteId,pending])
 useEffect(()=>{setOffer(null);setRows([]);setLoaded(false);void load()},[siteId])
 async function action(payload:Record<string,unknown>,onStored?:()=>Promise<void>){
  if(gate.current)return false
  gate.current=true;setBusy(true);setError('');setMessage('')
  let stored=false
  try{
   if(payload.action==='checkout'&&rows.some(row=>row.id===payload.id&&row.hasSession&&row.status==='checkout_pending')){
    const check=await adRequest('',{...scope,...payload,action:'verify'})
    if(!check.pending){await readCampaigns();return true}
   }
   let result=await adRequest('',{...scope,...payload})
   if(payload.action==='apply'){
    stored=true
    await onStored?.()
    result=await adRequest('',{...scope,action:'checkout',id:result.id,revision:result.revision})
   }
   if(result.url){window.location.assign(result.url);return true}
   await readCampaigns()
   return true
  }catch(e){
   setError(e instanceof Error?e.message:'Error')
   try{await readCampaigns()}catch{/* keep the original payment error */}
   return stored
  }finally{gate.current=false;setBusy(false)}
 }
 const center=<AdCenter {...{external,siteId,slug,es,rows,offer,linked,linkedUnavailable,action,busy,loaded,error,message,load}}
  account={external?account!:'business:'+siteId+':'+user?.id}/>
 if(external)return center
 return <PortalPanel className="content-claims-console ca-panel"><div id="mc-campaigns">{center}</div></PortalPanel>
}
