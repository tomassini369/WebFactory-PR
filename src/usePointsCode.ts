import {useEffect,useRef,useState} from 'react'
import {pointsReward,type PointsRules} from '../shared/points.mjs'

type Proof={email:string;token:string;balance:number;rules:PointsRules}
export type PointsAsk=(input:Record<string,unknown>)=>Promise<any>
const cleanEmail=(value:string)=>/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value.trim())?value.trim().toLowerCase():''
const message=(reason:unknown,es:boolean,fallback:string)=>{
  // The server answers in both languages, English first.
  const parts=(reason instanceof Error&&!(reason instanceof TypeError)?reason.message:'').split(' / ')
  return (es?parts[1]||parts[0]:parts[0])||fallback
}
/** Points outside the register: the customer proves the email first, then sees and uses the balance. */
export function usePointsCode({ask,email,subtotalCents,lang,scope,signedIn=false}:{ask:PointsAsk;email:string;subtotalCents:number;lang:'es'|'en';scope:string;signedIn?:boolean}) {
  const es=lang==='es',current=cleanEmail(email),request=useRef(ask);request.current=ask
  const [available,setAvailable]=useState(false),[proof,setProof]=useState<Proof|null>(null),[sentTo,setSentTo]=useState(''),[code,setCode]=useState(''),[using,setUsing]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
  const clear=()=>{setProof(null);setSentTo('');setCode('');setUsing(false);setError('')}
  // Scope is empty while there is nothing to pay; a new sale starts without the last customer.
  useEffect(()=>{
    clear();setAvailable(false)
    if(!scope)return
    let live=true
    void request.current({step:'ready'}).then(async result=>{
      if(!live||result?.available!==true)return
      setAvailable(true)
      if(!signedIn)return
      const mine=await request.current({step:'account'})
      if(live&&mine?.token)setProof(mine)
    }).catch(()=>{})
    return()=>{live=false}
  },[scope])
  useEffect(()=>{setCode('');setError('');setSentTo('');setUsing(false)},[current])
  const shown=proof&&proof.email===current?proof:null,reward=pointsReward(shown?.rules,shown?.balance||0,subtotalCents)
  const run=async(work:()=>Promise<void>,fallback:string)=>{if(busy)return;setBusy(true);setError('');try{await work()}catch(reason){setError(message(reason,es,fallback))}finally{setBusy(false)}}
  const send=()=>run(async()=>{
    if(!current)throw new Error('Enter your email first. / Escribe primero tu email.')
    await request.current({step:'send',email:current,lang});setSentTo(current);setCode('')
  },es?'No se pudo pedir el código. Intenta de nuevo.':'The code could not be requested. Try again.')
  const check=()=>run(async()=>{const result=await request.current({step:'check',email:current,code});setProof({...result,email:current});setSentTo('');setCode('')},es?'No se pudo revisar el código. Intenta de nuevo.':'The code could not be checked. Try again.')
  const active=using&&reward.points>0
  return {available,shown,reward,sent:Boolean(sentTo&&sentTo===current),code,setCode,send,check,clear,busy,error,using:active,setUsing,cents:active?reward.cents:0,
    payload:active&&shown?{points:reward.points,pointsCents:reward.cents,pointsToken:shown.token}:{}}
}
export type PointsCodeState=ReturnType<typeof usePointsCode>
