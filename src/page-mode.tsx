import {createContext,useContext,useLayoutEffect,useRef,useState} from 'react'
import {useWebFactoryTheme} from './theme'
import type {PageMode} from '../shared/page-theme.mjs'

/** Lets an editor decide which mode its preview shows. Nothing here is saved. */
export const PreviewMode=createContext<[PageMode|undefined,(mode:PageMode)=>void]|null>(null)
const saved=():PageMode|undefined=>{try{const value=localStorage.getItem('webfactory-theme-v3-site');return value==='light'||value==='dark'?value:undefined}catch{return undefined}}
/**
 * The mode a visitor picked on business pages before, or nothing: then the page opens as its style was drawn.
 * It is read before the first paint, so the page never changes colour while it loads.
 */
export function usePageMode(preview=false){
  const editor=useContext(PreviewMode),{setTheme}=useWebFactoryTheme(),[mode,setMode]=useState<PageMode|undefined>(()=>preview?undefined:saved())
  return [preview&&editor?editor[0]:mode,(next:PageMode)=>{if(preview&&editor)return editor[1](next);setMode(next);if(!preview)setTheme(next)}] as const
}
/** Windows, menus and native fields around the page follow the same mode. */
export function usePageRoot(){
  const root=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{const mode=root.current?.dataset.mode;if(mode)root.current!.ownerDocument.documentElement.dataset.wfTheme=mode})
  return root
}
