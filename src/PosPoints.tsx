import {useEffect,useState} from 'react'
import {pointsReward,type PointsRules} from '../shared/points.mjs'

type Request=(url:string,init?:RequestInit)=>Promise<any>
const contactOf=({email,phone}:{email:string;phone:string})=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())?{email:email.trim().toLowerCase(),phone:''}:!email.trim()&&phone.replace(/\D/g,'').length>=10?{email:'',phone}:null

/** Balance of the customer being charged. Nothing is asked until there is a contact, nor again once points are off. */
export function usePosPoints({siteId,customer,subtotal,request,active,refresh}:{siteId:string;customer:{email:string;phone:string};subtotal:number;request:Request;active:boolean;refresh:string}) {
  const [found,setFound]=useState<{contact:string;rules:PointsRules;balance:number}|null>(null),[using,setUsing]=useState(false),[off,setOff]=useState(false)
  const value=contactOf(customer),contact=value?JSON.stringify(value):''
  useEffect(()=>{setOff(false)},[siteId])
  useEffect(()=>{setFound(null);setUsing(false)},[contact,siteId])
  // A refused sale asks again, because the balance may have changed at another register.
  useEffect(()=>{
    if(!contact||!active||off)return
    let current=true
    const timer=setTimeout(()=>{request('/.netlify/functions/client-points',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId,action:'check',customer:JSON.parse(contact)})}).then(result=>{if(!current)return;if(result.rules?.enabled)setFound({contact,rules:result.rules,balance:result.balance});else setOff(true)}).catch(()=>{})},500)
    return()=>{current=false;clearTimeout(timer)}
  },[contact,siteId,active,off,refresh])
  const shown=found?.contact===contact?found:null,reward=pointsReward(shown?.rules,shown?.balance||0,subtotal)
  return {found:shown,reward,setUsing,using:using&&reward.points>0,cents:using?reward.cents:0,points:using?reward.points:0}
}

export default function PosPoints({state,lang,blocked}:{state:ReturnType<typeof usePosPoints>;lang:'es'|'en';blocked:boolean}) {
  const {found,reward,using}=state,t=(es:string,en:string)=>lang==='es'?es:en,money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100),count=(value:number)=>value.toLocaleString('en-US')
  if(!found)return null
  const {rules,balance}=found,missing=rules.rewardPoints-balance
  return <div className="pos-points" role="group" aria-label={t('Puntos del cliente','Customer points')}><p role="status"><strong>{t(`Tiene ${count(balance)} puntos`,`Has ${count(balance)} points`)}</strong></p>
    {using?<button type="button" onClick={()=>state.setUsing(false)}>{t(`Quitar puntos (−${money(reward.cents)})`,`Remove points (−${money(reward.cents)})`)}</button>
    :missing>0?<p className="pos-note">{t(`Le faltan ${count(missing)} para ${money(rules.rewardCents)} de descuento.`,`${count(missing)} more for ${money(rules.rewardCents)} off.`)}</p>
    :!reward.points?<p className="pos-note">{t(`Puede usarlos en compras de ${money(rules.rewardCents)} o más.`,`They work on purchases of ${money(rules.rewardCents)} or more.`)}</p>
    :blocked?<p className="pos-note">{t('Quita el otro descuento para usar los puntos.','Remove the other discount to use the points.')}</p>
    :<button type="button" onClick={()=>state.setUsing(true)}>{t(`Usar ${count(reward.points)} puntos · −${money(reward.cents)}`,`Use ${count(reward.points)} points · −${money(reward.cents)}`)}</button>}
  </div>
}
