import {useCallback,useEffect,useRef,useState} from 'react'
import {nearbyRadii,validVisitorPoint,type NearbyFilter} from '../shared/marketplace-nearby.mjs'
type ErrorKind='denied'|'unavailable'|'timeout'
export function useNearbyDiscovery(scope?:string|null){
 const [search,setSearch]=useState<NearbyFilter|null>(null),[pending,setPending]=useState(false),[error,setError]=useState<ErrorKind|null>(null)
 const generation=useRef(0)
 const clear=useCallback(()=>{generation.current++;setSearch(null);setPending(false);setError(null)},[])
 useEffect(()=>{clear();return()=>{generation.current++}},[scope,clear])
 function request(){
  const id=++generation.current
  setSearch(null);setError(null)
  if(!navigator.geolocation||!window.isSecureContext){setPending(false);setError('unavailable');return}
  setPending(true)
  const fail=(kind:ErrorKind)=>{if(generation.current===id){setPending(false);setError(kind)}}
  try{navigator.geolocation.getCurrentPosition(position=>{
   if(generation.current!==id)return
   const point={lat:position.coords.latitude,lng:position.coords.longitude}
   if(!validVisitorPoint(point)){fail('unavailable');return}
   setSearch({point,radius:5});setPending(false)
  },reason=>fail(reason.code===1?'denied':reason.code===3?'timeout':'unavailable'),{enableHighAccuracy:false,maximumAge:60000,timeout:12000})}catch{fail('unavailable')}
 }
 function setRadius(radius:number){if(nearbyRadii.includes(radius))setSearch(current=>current?{...current,radius}:null)}
 return {search,pending,error,request,clear,setRadius}
}
export type NearbyDiscovery=ReturnType<typeof useNearbyDiscovery>
