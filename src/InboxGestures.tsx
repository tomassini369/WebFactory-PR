import {useRef, type TouchEvent, type PointerEvent, type ReactNode} from 'react'
import {Pin, PinOff} from 'lucide-react'

// Allow native vertical scroll and browser edge navigation. Only a horizontal
// gesture that crosses the threshold on release can change a pin.
export function SwipeThread({children,pinned,toggle,es}:{children:ReactNode;pinned:boolean;toggle:()=>void;es:boolean}) {
  const start=useRef<{x:number;y:number}|null>(null)
  const suppressUntil=useRef(0)
  function reset(el:HTMLElement){
    start.current=null
    el.style.removeProperty('--slide')
    delete el.dataset.drag
  }
  function move(e:TouchEvent<HTMLDivElement>){
    const origin=start.current, el=e.currentTarget
    if(!origin)return
    const touch=e.touches[0]
    const dx=origin.x-touch.clientX
    if(e.touches.length!==1||Math.abs(touch.clientY-origin.y)>Math.max(12,dx*.6))return reset(el)
    if(dx>8){
      suppressUntil.current=performance.now()+400
      el.dataset.drag='true'
    }
    el.style.setProperty('--slide',-Math.min(94,Math.max(0,dx))+'px')
  }
  return <div className="wf-swipe" onTouchStart={e=>{
    suppressUntil.current=0
    const {clientX:x,clientY:y}=e.touches[0]
    start.current=e.touches.length===1&&x>24&&x<innerWidth-24?{x,y}:null
  }} onTouchMove={move} onTouchCancel={e=>reset(e.currentTarget)}
    onClickCapture={e=>{if(e.detail&&performance.now()<suppressUntil.current){e.preventDefault();e.stopPropagation()}}}
    onTouchEnd={e=>{
      const origin=start.current, end=e.changedTouches[0]
      const apply=origin&&e.currentTarget.dataset.drag&&origin.x-end.clientX>=68&&Math.abs(origin.y-end.clientY)<40
      reset(e.currentTarget)
      if(apply)toggle()
    }}>
    {children}
    <span aria-hidden="true">{pinned?<PinOff size={16}/>:<Pin size={16}/>}{pinned?(es?'Soltar':'Unpin'):(es?'Fijar':'Pin')}</span>
  </div>
}

export function elasticList(){
  let from:number|undefined
  function release(el:HTMLElement){
    from=undefined
    el.style.removeProperty('--edge')
  }
  return {
    onTouchStart(e:TouchEvent<HTMLDivElement>){from=e.touches[0].clientY},
    onTouchMove(e:TouchEvent<HTMLDivElement>){
      const el=e.currentTarget
      if(from===undefined)return
      const dy=e.touches[0].clientY-from
      if(e.touches.length!==1||el.scrollHeight<=el.clientHeight||
        (dy>0?el.scrollTop>0:el.scrollTop+el.clientHeight<el.scrollHeight-1))return release(el)
      el.style.setProperty('--edge',Math.sign(dy)*Math.min(14,Math.sqrt(Math.abs(dy)))+'px')
    },
    onTouchCancel(e:TouchEvent<HTMLDivElement>){release(e.currentTarget)},
    onTouchEnd(e:TouchEvent<HTMLDivElement>){release(e.currentTarget)}
  }
}

// A short tap, keyboard or assistive activation keeps the confirmation dialog.
// Long press commits only on release inside the button, never on a timer.
export function HoldClear({es,disabled,clear}:{es:boolean;disabled:boolean;clear:(held:boolean)=>void}){
  const press=useRef<{id:number;at:number;x:number;y:number}|null>(null)
  const held=useRef(false)
  function cancel(e:PointerEvent<HTMLButtonElement>){
    press.current=null
    held.current=false
    delete e.currentTarget.dataset.holding
  }
  return <button type="button" className="wf-hold" disabled={disabled}
    onPointerDown={e=>{
      cancel(e)
      if(!e.isPrimary||e.button!==0)return
      press.current={id:e.pointerId,at:performance.now(),x:e.clientX,y:e.clientY}
      e.currentTarget.dataset.holding='true'
    }}
    onPointerMove={e=>{const p=press.current;if(p&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>12)cancel(e)}}
    onPointerCancel={cancel} onPointerLeave={cancel}
    onPointerUp={e=>{
      const p=press.current
      cancel(e)
      held.current=!!p&&p.id===e.pointerId&&performance.now()-p.at>=900
    }}
    onClick={e=>{const confirmed=held.current&&e.detail>0;held.current=false;clear(confirmed)}}>
    {es?'Eliminar chat para mí':'Delete chat for me'}
    <small>{es?'Mantén pulsado y suelta para confirmar':'Hold and release to confirm'}</small>
  </button>
}
