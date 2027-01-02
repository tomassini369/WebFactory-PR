import {useEffect,useState} from 'react'
import type {BusinessLook} from '../shared/business-screen-colors.mjs'

export type PublicBusinessDesign={templateSlug:string;primary:string;secondary:string;templateOverrides:string[];pageStyle?:string}
export const neutralLook:BusinessLook={primary:'#20242a',accent:'#4c5b67',cream:'#f6f7f8'}
const load=()=>Promise.all([import('./template-appearance'),import('./templateData')])

/** The colours of the business page. Undefined while unknown; neutral if they cannot be read, so nothing waits for them forever. */
export function useBusinessLook(design:PublicBusinessDesign|null|undefined){
 const [look,setLook]=useState<BusinessLook>()
 useEffect(()=>{void load().catch(()=>{})},[]) // Fetched beside the data, not after it.
 useEffect(()=>{
  if(design===undefined)return
  if(!design){setLook(neutralLook);return}
  let active=true
  load().then(([{templateAppearance},{templateBySlug}])=>templateAppearance(templateBySlug(design.templateSlug),design)).then(({primary,accent,cream})=>({primary,accent,cream}),()=>neutralLook).then(next=>{if(active)setLook(next)})
  return()=>{active=false}
 },[design])
 return look
}
