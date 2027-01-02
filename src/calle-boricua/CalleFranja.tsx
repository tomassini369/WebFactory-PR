import {useEffect,useRef} from 'react'
import './calle-franja.css'

/** La misma calle 3D de la portada, en miniatura y sin pantallas: la guagua llega y se estaciona. Solo adorno. */
export default function CalleFranja({className='',parked=false}:{className?:string;parked?:boolean}){
 const caja=useRef<HTMLDivElement>(null)
 useEffect(()=>{
  const el=caja.current,guagua=el?.querySelector<HTMLElement>('.cf-guagua')
  if(parked||!el||!guagua||matchMedia('(prefers-reduced-motion:reduce)').matches)return
  let viaje:Animation|undefined
  const ver=new IntersectionObserver(([entrada])=>{
   if(!entrada.isIntersecting||viaje)return
   guagua.classList.add('cf-rueda')
   viaje=guagua.animate([{translate:'-75cqw 0'},{translate:'0 0'}],{duration:1900,easing:'cubic-bezier(.15,.7,.3,1)'})
   viaje.onfinish=()=>guagua.classList.remove('cf-rueda')
  },{threshold:.4})
  ver.observe(el)
  return()=>{ver.disconnect();viaje?.cancel();guagua.classList.remove('cf-rueda')}
 },[parked])
 return <div ref={caja} className={`cf ${className}`.trim()} aria-hidden="true"><div className="cf-casas"/><div className="cf-guagua"><b/><i/><i/><span/></div></div>
}
