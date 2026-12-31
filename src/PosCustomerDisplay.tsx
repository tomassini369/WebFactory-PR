import {usePractice} from './training/practice-context'
import {useWorkspaceFetch,useWorkspacePaused} from './training/workspace-services'
import {useEffect,useRef,useState} from 'react'
import CopyButton from './CopyButton'
import type {PosLine} from './pos-domain'
import {startVisiblePolling} from './visible-polling'
import {displayRequest} from './customer-display-api'
type Recovery={id:string;kind:'direct'|'card';transactionId:string;checkoutUrl?:string}
export default function PosCustomerDisplay({siteId,operatorId,canShareStorefront,lang,items,customer,discountCents,tipCents,attemptId,invalid,onRestoreAttempt,onRestoring,onPaired}:{siteId:string;operatorId:string;canShareStorefront:boolean;lang:'es'|'en';items:PosLine[];customer:{name:string;email:string;phone:string};discountCents:number;tipCents:number;attemptId:string;invalid:boolean;onRestoreAttempt:(value:Recovery|null)=>void;onRestoring:(value:boolean)=>void;onPaired?:(value:boolean)=>void}){
 const fetch=useWorkspaceFetch(),paused=useWorkspacePaused(),practice=usePractice()
 const request=(input:unknown,signal?:AbortSignal)=>displayRequest(fetch,{method:'POST',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(input)})
 const storageKey=`wf-pos-display:${siteId}:${operatorId}`
 const readSaved=()=>{try{if(practice)return null;const v=JSON.parse(localStorage.getItem(storageKey)||'null');return /^[a-f0-9]{32}$/.test(v?.id||'')?{id:v.id,pairUrl:''}:null}catch{return null}}
 const [session,setSession]=useState<{id:string;pairUrl:string}|null>(readSaved),[paired,setPaired]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const [orderId,setOrderId]=useState(''),[sharedOrder,setSharedOrder]=useState('')
 const restore=useRef(onRestoreAttempt);restore.current=onRestoreAttempt
 const restoring=useRef(Boolean(session)),sequence=useRef(0),draft=useRef({items,customer,discountCents,tipCents,attemptId,invalid}),syncNow=useRef<(()=>void)|null>(null),lastSent=useRef('')
 useEffect(()=>{onPaired?.(paired);return()=>onPaired?.(false)},[paired,onPaired])
 const t=(a:string,b:string)=>lang==='es'?a:b
 draft.current={items,customer,discountCents,tipCents,attemptId,invalid}
 const remember=()=>{if(practice||!session)return true;try{localStorage.setItem(storageKey,JSON.stringify({id:session.id}));return true}catch{setError(t('El navegador no permite recordar esta vinculación.','This browser cannot remember the pairing.'));return false}}
 const forget=()=>{try{localStorage.removeItem(storageKey)}catch{}}
 useEffect(()=>{
  if(!session||paused)return;let stopped=false;lastSent.current=''
  const sync=async(signal:AbortSignal)=>{
   if(stopped||!restoring.current&&draft.current.invalid)return
   try{
    if(restoring.current){
     onRestoring(true)
     const data=await request({siteId,action:'resume',id:session.id},signal)
     if(stopped)return
     sequence.current=data.sequence;setPaired(data.paired);setSharedOrder(data.storefrontOrderId||'');restore.current(data.activeAttempt||null);restoring.current=false;onRestoring(false);setError('');return
    }
    const snapshot=draft.current;lastSent.current=JSON.stringify(snapshot)
    const data=await request({siteId,action:'sync',id:session.id,sequence:++sequence.current,...snapshot},signal)
    if(!stopped){setPaired(data.paired);setSharedOrder(data.storefrontOrderId||'');if(!data.paired||remember())setError('')}
   }catch(e){if(!stopped){lastSent.current='';setError(e instanceof Error?e.message:'Error');if(restoring.current&&[403,404,409].includes(Number((e as {status?:number}).status))){forget();restoring.current=false;onRestoring(false);setSession(null);setPaired(false)}}}
  }
  const polling=startVisiblePolling(sync,5000,{timeoutMs:8000});syncNow.current=polling.refresh
  return()=>{stopped=true;syncNow.current=null;polling.stop();onRestoring(false)}
 },[session,siteId,paused,fetch])
 useEffect(()=>{if(!session||invalid||paused||restoring.current)return;const timer=setTimeout(()=>{if(lastSent.current!==JSON.stringify(draft.current))syncNow.current?.()},350);return()=>clearTimeout(timer)},[session,items,customer,discountCents,tipCents,attemptId,invalid,siteId,paused])
 const connect=async()=>{setBusy(true);setError('');try{const data=await request({siteId,action:'create'});sequence.current=0;restoring.current=false;setPaired(false);setSession(data)}catch(e){setError(e instanceof Error?e.message:'Error')}finally{setBusy(false)}}
 const shareStorefront=async(transactionId:string)=>{if(!session||busy||attemptId)return;setBusy(true);setError('');try{const data=await request({siteId,action:'share_storefront',id:session.id,transactionId});setSharedOrder(data.storefrontOrderId||'');setOrderId('')}catch(e){setError(e instanceof Error?e.message:'Error')}finally{setBusy(false)}}
 const revoke=async()=>{if(!session)return;setBusy(true);try{await request({siteId,action:'revoke',id:session.id});forget();setSession(null);setPaired(false);setError('')}catch(e){setError(e instanceof Error?e.message:'Error')}finally{setBusy(false)}}
 return <details className="pos-customer-display"><summary>{t('Pantalla del cliente','Customer display')}</summary><p>{t('Vincula una segunda pantalla para mostrar únicamente esta venta. Sin acceso administrativo.','Pair a second screen to show only this sale. No administrative access.')}</p>{session?<><p role="status">{paired?t('Pantalla vinculada · sincronización activa','Screen paired · synchronization active'):t('Enlace listo · vence en diez minutos','Link ready · expires in ten minutes')}</p>{!paired&&session.pairUrl&&<><a href={session.pairUrl} target="_blank" rel="noopener noreferrer">{t('Abrir pantalla','Open screen')}</a><CopyButton value={session.pairUrl} lang={lang}/><p>{t('Abre el enlace en la segunda pantalla y confirma la vinculación. No lo compartas con otros dispositivos.','Open the link on the second screen and confirm pairing. Do not share it with other devices.')}</p></>}<button disabled={busy} onClick={revoke}>{t('Desconectar pantalla','Disconnect screen')}</button></>:<button disabled={busy} onClick={connect}>{t('Vincular pantalla','Pair screen')}</button>}{paired&&canShareStorefront&&!practice&&<div><label>{t('Número de orden de la tienda','Online order number')}<input value={orderId} onChange={event=>setOrderId(event.target.value)} maxLength={160} disabled={busy||Boolean(attemptId)}/></label><button type="button" disabled={busy||Boolean(attemptId)||!orderId.trim()} onClick={()=>shareStorefront(orderId.trim())}>{t('Mostrar QR de la orden','Show order QR')}</button>{sharedOrder&&<button type="button" disabled={busy||Boolean(attemptId)} onClick={()=>shareStorefront('')}>{t('Retirar orden de la pantalla','Remove order from screen')}</button>}</div>}{error&&<p role="alert">{error}</p>}{invalid&&session&&<p role="status">{t('Corrige la venta para sincronizarla.','Correct the sale to synchronize it.')}</p>}</details>
}
