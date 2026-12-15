/*
 * From Uiverse.io by vinodjangid07 - https://uiverse.io/vinodjangid07/popular-owl-27
 * MIT License, Copyright (c) vinodjangid07 (Vinod Jangid)
 *
 * Barra de progreso:
 * From Uiverse.io by JaydipPrajapati1910 - https://uiverse.io/JaydipPrajapati1910/curly-monkey-15
 * MIT License, Copyright (c) JaydipPrajapati1910 (Jaydip Prajapati)
 *
 */
import {useCallback,useEffect,useState,type ReactNode} from 'react'
import WebFactoryLoader from './WebFactoryLoader'

const key='wf-loader-visto'
let visited=location.pathname!=='/' || Boolean(location.hash)
function skipIntro(){
  if(visited || location.hash || /[?&](?:q|categoria|promo|post|token|payment|checkout|session_id)=/.test(location.search) ||
    (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type==='back_forward') return true
  try{return sessionStorage.getItem(key)==='1'}catch{return false}
}

export default function WebFactoryIntro({children,lang}:{
  children:(ready:()=>void)=>ReactNode
  lang:'es'|'en'
}){
  const [gone,setGone]=useState(skipIntro)
  const [minimum,setMinimum]=useState(false)
  const [ready,setReady]=useState(false)
  const [expired,setExpired]=useState(false)
  const complete=useCallback(()=>setReady(true),[])
  const exit=useCallback(()=>setGone(true),[])
  useEffect(()=>{
    visited=true
    try{sessionStorage.setItem(key,'1')}catch{/* Private browsing uses memory. */}
    if(gone)return
    const min=window.setTimeout(()=>setMinimum(true),1500)
    const max=window.setTimeout(()=>setExpired(true),4000)
    return ()=>{window.clearTimeout(min);window.clearTimeout(max)}
  },[gone])
  const done=expired || (minimum && ready)
  return <>
    <div className="wfl-content" inert={!gone&&!done}>{children(complete)}</div>
    {!gone&&<WebFactoryLoader done={done} onExited={exit}
      label={lang==='es'?'Cargando negocios de Puerto Rico…':'Loading businesses in Puerto Rico…'}/>}
  </>
}
