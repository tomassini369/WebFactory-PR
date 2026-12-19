import {useEffect,useRef} from 'react'

export type PageTarget={current:{id?:string}|null}
export function usePageTarget(target:PageTarget|undefined,count:number){
  const list=useRef<HTMLDivElement>(null)
  const addButton=useRef<HTMLButtonElement>(null)
  useEffect(()=>{
    if(!target?.current)return
    const frame=requestAnimationFrame(()=>{
      const request=target.current
      if(!request)return
      target.current=null
      if(!request.id){
        if(count>=100||!addButton.current)return
        addButton.current.click()
        requestAnimationFrame(()=>{
          const rows=list.current?.querySelectorAll<HTMLElement>('[data-page-item]')
          if(rows&&rows.length>count)rows[rows.length-1].querySelector('input')?.focus()
        })
        return
      }
      const row=Array.from(list.current?.querySelectorAll<HTMLElement>('[data-page-item]')||[]).find(el=>el.dataset.pageItem===request.id)
      row?.focus({preventScroll:true})
      row?.scrollIntoView({block:'start'})
    })
    return ()=>cancelAnimationFrame(frame)
  },[target,count])
  return {list,addButton}
}
