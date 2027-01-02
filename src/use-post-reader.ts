import {useCallback,useEffect,useRef,useState} from 'react'

const KEY='wfReader'
/**
 * Full-screen reader shared by the Marketplace feeds. The same <dialog> shows the feed inline and, once expanded,
 * covers the whole screen, so a playing video keeps its position. The browser's own back gesture closes it too.
 */
export function usePostReader({inline,onCollapse}:{inline:boolean;onCollapse?:(post?:HTMLElement)=>void}){
 const viewer=useRef<HTMLDialogElement>(null)
 const [expanded,setExpanded]=useState(false)
 // The post being opened, until the full screen is placed on it.
 const pending=useRef('')
 const open=useRef(false),after=useRef(onCollapse)
 useEffect(()=>{after.current=onCollapse})
 const close=useCallback(()=>{
  const panel=viewer.current
  if(!panel||!open.current)return
  const post=(pending.current&&document.getElementById('post-'+pending.current))||Array.from(panel.querySelectorAll<HTMLElement>('article')).find(el=>el.getBoundingClientRect().bottom>panel.clientHeight/2)
  open.current=false;pending.current=''
  panel.close();if(inline)panel.show();setExpanded(false)
  after.current?.(post)
  if(!inline)return
  requestAnimationFrame(()=>{post?.scrollIntoView({block:'start',behavior:'instant'});post?.querySelector<HTMLButtonElement>('.mp-expand')?.focus({preventScroll:true})})
 },[inline])
 useEffect(()=>{
  // Leave the entry behind only when the person is still on it; a link inside the post already moved on.
  const back=()=>{if(open.current&&!history.state?.[KEY])close()}
  window.addEventListener('popstate',back)
  return()=>window.removeEventListener('popstate',back)
 },[close])
 function expand(id:string){
  const panel=viewer.current
  if(!panel||open.current)return
  open.current=true;pending.current=id
  panel.close();panel.showModal();setExpanded(true)
  // showModal() focuses the first link, and Safari then draws a box around the business name.
  panel.focus({preventScroll:true})
  if(!history.state?.[KEY])history.pushState({...history.state,[KEY]:true},'')
  requestAnimationFrame(()=>{
   if(pending.current!==id)return
   pending.current='';document.getElementById('post-'+id)?.scrollIntoView({block:'start',behavior:'instant'})
  })
 }
 const collapse=()=>{if(history.state?.[KEY])history.back();else close()}
 return {viewer,expanded,expand,collapse}
}
