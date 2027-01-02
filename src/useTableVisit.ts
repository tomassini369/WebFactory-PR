import {useEffect,useState} from 'react'

export type TableVisit={table:number;locationId:string;at:number}
// A table is only good for one meal: later the same phone may be somewhere else.
const MEAL=4*3600000
/** The table whose QR opened this page. It survives the trip to the payment page; null when nobody scanned one. */
export function useTableVisit(slug:string){
 const key='wf-table:'+slug
 const [visit,setVisit]=useState<TableVisit|null>(()=>{
  if(!slug)return null
  const params=new URLSearchParams(location.search),table=Number(params.get('mesa'))
  if(Number.isSafeInteger(table)&&table>0)return {table,locationId:params.get('sucursal')||'',at:Date.now()}
  try{
   const saved=JSON.parse(sessionStorage.getItem(key)||'null')
   return saved&&Number.isSafeInteger(saved.table)&&Date.now()-saved.at<MEAL?{table:saved.table,locationId:String(saved.locationId||''),at:saved.at}:null
  }catch{return null}
 })
 useEffect(()=>{if(visit)try{sessionStorage.setItem(key,JSON.stringify(visit))}catch{/* Storage may be blocked; the page still works. */}},[key,visit])
 return [visit,setVisit] as const
}
