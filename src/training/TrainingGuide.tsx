import {useEffect,useLayoutEffect,useRef,useState,type CSSProperties} from 'react'
import {ArrowRight,Check,Hand,MoreHorizontal,Pause,Play,RotateCcw,Volume2,VolumeX,X} from 'lucide-react'
import {controlName,currentControl,findControl,howTo,openLayers,openModal,placeBubble,screenBox,travel,type Box,type How} from './guide-target'
import {canSpeak,talking} from './voice'
import {answerQuestions,choiceIn,operate} from './demo'
import {localize,stepPath,stepSample,type Language,type TrainingCourse} from './curriculum'

export const calmMotion=()=>matchMedia('(prefers-reduced-motion:reduce)').matches
type Props={course:TrainingCourse;index:number;praise:boolean;paused:boolean;lang:Language;saved:boolean;notice:string;voice:boolean;auto:boolean;asked:string;onAsked:(question:string)=>void;onAuto:(on:boolean)=>void;onStuck:()=>void;onWork:(on:boolean)=>void;onDemonstrate:()=>void;onVoice:()=>void;onPoint:(label:string,how:How)=>void;onRemind:()=>void;onPause:()=>void;onExit:()=>void;onRestart:()=>void;onGo:()=>void;onAcknowledge:()=>void;onLeaveScreen?:()=>void}
/** The lesson floats over the regular dashboard: a pulsing signal on the control
 * to use, a hand that shows the gesture and one small bubble that keeps out of the way. */
export default function TrainingGuide(p:Props){
 const es=p.lang==='es',step=p.course.steps[p.index],total=p.course.steps.length
 const layer=useRef<HTMLDivElement>(null),signal=useRef<HTMLDivElement>(null),hand=useRef<HTMLDivElement>(null),bubble=useRef<HTMLElement>(null),pressing=useRef(false)
 const list=useRef<HTMLUListElement>(null),[choices,setChoices]=useState<{names:string[];pick:number;style:CSSProperties}|null>(null)
 const [found,setFound]=useState(false),[offscreen,setOffscreen]=useState(false),[options,setOptions]=useState(false),[idle,setIdle]=useState(false),[aim,setAim]=useState<{name:string;how:How}|null>(null)
 const live=useRef(p);live.current=p
 const jump=useRef(()=>{})
 useLayoutEffect(()=>{
  // The top layer keeps the signals over the full screen POS, sheets and menus.
  const element=layer.current!
  if(typeof element.showPopover!=='function')return
  element.popover='manual';element.showPopover()
  return()=>{if(element.matches(':popover-open'))element.hidePopover()}
 },[])
 useEffect(()=>{
  // An open menu or sheet leaves everything around it out of reach, the guide too:
  // touches on the bubble are passed on, and during the demonstration any other pauses.
  const pass=(event:MouseEvent|TouchEvent)=>{
   if(!event.isTrusted||!openModal()||event.type==='click'&&!(event as MouseEvent).detail||event.composedPath().includes(layer.current!))return
   const point='touches' in event?event.touches[0]||event.changedTouches[0]:event,card=bubble.current;if(!point||!card)return
   const over=(element:Element)=>{const box=element.getBoundingClientRect();return point.clientX>=box.left&&point.clientX<=box.right&&point.clientY>=box.top&&point.clientY<=box.bottom}
   const inside=card.dataset.on==='true'&&over(card);if(!inside&&!(live.current.auto&&!live.current.paused))return
   event.stopImmediatePropagation();if(event.type==='mousedown'||event.type==='click')event.preventDefault()
   if(event.type!=='click')return
   if(inside)[...card.querySelectorAll('button')].find(over)?.click();else live.current.onPause()
  }
  const kinds=['pointerdown','pointerup','mousedown','mouseup','touchstart','touchend','click'] as const
  kinds.forEach(kind=>window.addEventListener(kind,pass,true));return()=>kinds.forEach(kind=>window.removeEventListener(kind,pass,true))
 },[])
 useEffect(()=>{setOptions(false);setIdle(false)},[p.index,p.paused])
 useEffect(()=>{
  // The bubble stays under the finger until it lifts; a button that moves away loses its click.
  // Text that arrives inside the bubble pushes the button too, so the bubble makes up for it.
  const card=bubble.current!;let pressed:Element|null=null,top=0,left=0
  const still=new MutationObserver(()=>{if(!pressed?.isConnected)return;const box=pressed.getBoundingClientRect(),x=left-box.left,y=top-box.top;if(Math.abs(x)>=1||Math.abs(y)>=1)card.style.transform=`translate(${x}px,${y}px) ${card.style.transform}`})
  const hold=(event:PointerEvent)=>{
   pressing.current=true;card.style.transform=getComputedStyle(card).transform;card.style.transition='none'
   pressed=(event.target as Element).closest('button');if(!pressed)return
   const box=pressed.getBoundingClientRect();top=box.top;left=box.left;still.observe(card,{childList:true,subtree:true,characterData:true})
  }
  const free=()=>{if(pressing.current)setTimeout(()=>{still.disconnect();pressed=null;pressing.current=false;card.style.transition=''})}
  card.addEventListener('pointerdown',hold);window.addEventListener('pointerup',free,true);window.addEventListener('pointercancel',free,true)
  return()=>{still.disconnect();card.removeEventListener('pointerdown',hold);window.removeEventListener('pointerup',free,true);window.removeEventListener('pointercancel',free,true)}
 },[])
 useEffect(()=>{
  const path=stepPath(p.course,step)
  let control:HTMLElement|null=null,last='',frame=0,layers=-1,disposed=false,typed=0,active=Date.now(),shape='8px',pointed=false,reminded=false
  // The demonstration explains, moves the hand, presses and waits for the result.
  let busy=false,settled=Date.now(),lost=Date.now(),operated:HTMLElement|null=null,operatedAt=0,repeats=0,scrolls=0,moving=false,tight=false,focus:Element|null=null,heard=false,talk={at:Date.now(),words:(localize(step.title,p.lang)+' '+localize(step.instruction,p.lang)).split(/\s+/).length},release=()=>{}
  const told=()=>{
   const time=Date.now()-talk.at
   if(live.current.voice&&talking()){heard=true;return time>talk.words*650+5000}
   return heard&&live.current.voice?true:time>talk.words*300+1200
  }
  const act=async(target:HTMLElement)=>{
   busy=true;live.current.onWork(true)
   const marks=[hand.current,signal.current],wait=(time:number)=>new Promise(resolve=>setTimeout(resolve,time)),press=async()=>{marks.forEach(mark=>mark?.setAttribute('data-press','true'));await wait(650);marks.forEach(mark=>mark?.removeAttribute('data-press'))}
   await press()
   const picked=target instanceof HTMLSelectElement&&!calmMotion()&&!disposed?choiceIn(target):undefined
   if(picked){
    // The device draws the real list on its own; show the same options opening.
    const all=[...(target as HTMLSelectElement).options],first=Math.max(0,Math.min(picked.index-2,all.length-5)),box=screenBox(target),below=innerHeight-box.bottom>250,left=Math.max(12,Math.min(box.left,innerWidth-232))
    setChoices({names:all.slice(first,first+5).map(option=>option.text),pick:picked.index-first,style:{left,minWidth:Math.min(innerWidth-12-left,Math.max(200,box.right-box.left)),maxWidth:innerWidth-12-left,...(below?{top:box.bottom+6}:{bottom:innerHeight-box.top+6})}})
    await wait(1100);focus=list.current?.querySelector('[data-pick=true]')||null;await wait(1700);if(!disposed)await press()
   }
   if(!disposed&&target.isConnected){
    const restore=answerQuestions(question=>live.current.onAsked(question));release=restore
    const place=path.findIndex(selector=>findControl(selector)===target)
    live.current.onDemonstrate()
    await operate(target,stepSample(p.course,step,Math.max(0,place),p.lang),calmMotion(),()=>disposed)
    setChoices(null);focus=null;await wait(700);restore()
   }
   setChoices(null);focus=null;operated=target;operatedAt=Date.now();busy=false;live.current.onWork(false)
  }
  const play=()=>{
   const now=Date.now()
   if(!live.current.auto||live.current.paused||busy||moving||disposed||document.hidden||!told())return
   if(!control){if(now-lost>1600){lost=now;live.current.onGo()}return}
   if(hidden(screenBox(control))&&scrolls<3){scrolls++;settled=now;show();return}
   if(now-settled<1600||now-operatedAt<1800)return
   if(step.read){busy=true;live.current.onDemonstrate();live.current.onAcknowledge();return}
   if(control===operated){if(now-operatedAt<2800)return;if(++repeats>2){busy=true;live.current.onStuck();return}}
   void act(control)
  }
  const typing=()=>{const element=document.activeElement;return element instanceof HTMLElement&&element.matches('input:not([type=checkbox],[type=radio]),textarea')?element:null}
  const area=():Box=>{const view=window.visualViewport,left=view?.offsetLeft||0,top=view?.offsetTop||0,width=view?.width||innerWidth,height=view?.height||innerHeight;return {left:left+12,top:top+12,right:left+Math.min(width,document.documentElement.clientWidth)-12,bottom:top+height-12}}
  const hidden=(box:Box)=>{const view=area(),height=Math.min(box.bottom,view.bottom)-Math.max(box.top,view.top),width=Math.min(box.right,view.right)-Math.max(box.left,view.left);return height<Math.min(box.bottom-box.top,90)*.7||width<Math.min(box.right-box.left,90)*.7}
  const show=()=>{
   if(!control)return
   if(live.current.auto&&!calmMotion()){moving=true;void travel(control,()=>disposed).then(()=>{moving=false;settled=Date.now()});return}
   control.scrollIntoView({block:control.getBoundingClientRect().height>innerHeight*.7?'start':'center',inline:'nearest',behavior:calmMotion()?'instant':'smooth'})
  }
  jump.current=show
  const look=()=>{
   if(disposed||pressing.current)return
   const count=openLayers(),element=layer.current
   // A sheet that opened later sits above the guide; bring the guide back up.
   if(element&&count!==layers&&element.matches(':popover-open')){const focused=document.activeElement;element.hidePopover();element.showPopover();if(focused instanceof HTMLElement&&focused!==document.activeElement)focused.focus({preventScroll:true})}
   layers=openLayers()
   if(busy||live.current.praise)return
   const next=live.current.paused?null:currentControl(path,Date.now()-typed<1500?typing():null)
   if(next!==control){
    control?.removeAttribute('data-training-current');control=next;tight=false;last='';active=settled=lost=Date.now();scrolls=0;setIdle(false)
    if(control){
     const name=step.read?'':controlName(control);setAim(name?{name,how:howTo(control)}:null)
     if(pointed&&name){live.current.onPoint(name,howTo(control));heard=false;talk={at:Date.now(),words:name.split(/\s+/).length+2}}
     pointed=true
     control.setAttribute('data-training-current','true');shape=getComputedStyle(control).borderTopLeftRadius
     if(hidden(screenBox(control))&&!typing())show()
    }
   }
   setFound(Boolean(control));if(control)setOffscreen(hidden(screenBox(control)))
   if(live.current.auto){play();return}
   if(Date.now()-active>9000){setIdle(true);if(!reminded&&!live.current.paused&&Date.now()-active>14000){reminded=true;live.current.onRemind()}}
  }
  const draw=()=>{
   frame=requestAnimationFrame(draw)
   const ring=signal.current,pointer=hand.current,card=bubble.current
   if(!ring||!pointer||!card||live.current.praise)return
   if(pressing.current){last='';return}
   const view=area(),held=focus||control,target=held?.isConnected&&held.getClientRects().length?screenBox(held):null,away=target&&hidden(target),modal=openModal()
   const key=[target?.left,target?.top,target?.right,target?.bottom,view.right,view.bottom,view.top,card.offsetWidth,card.offsetHeight,Boolean(modal),Boolean(list.current),control?.contains(document.activeElement)].join()
   if(key===last)return
   last=key
   const lit=Boolean(target&&!away)
   ring.dataset.on=String(lit)
   pointer.dataset.on=String(lit&&!step.read&&!(control?.contains(document.activeElement)&&typing()))
   card.dataset.on=String(!modal||lit||live.current.paused)
   if(target&&lit){
    const pad=6,left=Math.max(4,target.left-pad),top=Math.max(4,target.top-pad),right=Math.min(view.right+8,target.right+pad),bottom=Math.min(view.bottom+8,target.bottom+pad)
    Object.assign(ring.style,{transform:`translate(${left}px,${top}px)`,width:right-left+'px',height:bottom-top+'px',borderRadius:`calc(${shape} + ${pad}px)`})
    pointer.style.transform=`translate(${left+(right-left)*(right-left>220?.5:.68)}px,${top+Math.min((bottom-top)*.62,(bottom-top)-10)}px)`
   }
   const focused=typing(),avoid=[...(list.current?[screenBox(list.current)]:[]),...(focused&&!control?.contains(focused)?[screenBox(focused)]:[]),...path.map(findControl).filter((element):element is HTMLElement=>Boolean(element)&&element!==control).map(screenBox)]
   const spot=placeBubble(live.current.paused?{...view,bottom:view.bottom-84}:view,{width:card.offsetWidth,height:card.offsetHeight},lit?target:null,avoid)
   // On a small screen the bubble shortens instead of hiding the control.
   if(!tight&&target&&lit&&!step.read&&spot.left<target.right&&spot.left+card.offsetWidth>target.left&&spot.top<target.bottom&&spot.top+card.offsetHeight>target.top){tight=true;last=''}
   card.dataset.tight=String(tight)
   card.dataset.side=lit?spot.side:'corner'
   card.style.transform=`translate(${Math.round(spot.left)}px,${Math.round(spot.top)}px)`
   if(target)card.style.setProperty('--tail',Math.max(22,Math.min((spot.side==='left'||spot.side==='right'?(target.top+target.bottom)/2-spot.top:(target.left+target.right)/2-spot.left),(spot.side==='left'||spot.side==='right'?card.offsetHeight:card.offsetWidth)-22))+'px')
  }
  const onInput=()=>{typed=Date.now();active=typed;setIdle(false)},onPress=()=>{active=Date.now();setIdle(false);setTimeout(look,60)}
  look();draw()
  const timer=setInterval(look,200)
  document.addEventListener('input',onInput,true);document.addEventListener('click',onPress,true)
  return()=>{disposed=true;release();clearInterval(timer);cancelAnimationFrame(frame);document.removeEventListener('input',onInput,true);document.removeEventListener('click',onPress,true);control?.removeAttribute('data-training-current')}
 },[p.index,p.paused,p.auto,p.course,step])
 const mode=p.auto?(es?'Demostración':'Demonstration'):p.course.mode==='practice'?(es?'Práctica':'Practice'):(es?'Guía':'Guide')
 return <div className="wf-training-guide" ref={layer} data-praise={p.praise} data-paused={p.paused} data-idle={idle&&!p.praise} data-auto={p.auto}>
  {p.auto&&!p.paused&&<div className="wf-training-shield" onClick={p.onPause}/>}
  <i className="wf-training-frame" aria-hidden="true"/>
  <div className="wf-training-signal" ref={signal} aria-hidden="true" data-on="false" data-kind={step.read?'read':'act'}><i/><i/><span><Check/></span></div>
  {choices&&<ul className="wf-training-choices" ref={list} style={choices.style} aria-hidden="true">{choices.names.map((name,index)=><li key={index} data-pick={index===choices.pick}>{name}</li>)}</ul>}
  <div className="wf-training-hand" ref={hand} aria-hidden="true" data-on="false"><i/><svg viewBox="0 0 48 56"><path d="M17 25V8.5a4.5 4.5 0 0 1 9 0V22c0-2 1.6-3.6 3.6-3.6s3.6 1.6 3.6 3.6v2c0-1.8 1.5-3.2 3.3-3.2s3.2 1.4 3.2 3.2v2.6c0-1.6 1.3-2.8 2.8-2.8s2.8 1.2 2.8 2.8V38c0 9-6 15-15 15-7 0-10.800-3-14-8.500L8.600 33.600c-1-1.900-.4-4 1.300-5 1.800-1 3.800-.5 5 1.100L17 32.500Z"/></svg></div>
  <aside className="wf-training-coach" ref={bubble} aria-labelledby="wf-training-coach-title" data-on="true">
   <header className="wf-training-session-bar">
    <div><strong>{p.paused?(es?'Guía en pausa':'Guide paused'):mode}</strong><span>{es?`Paso ${p.index+1} de ${total}`:`Step ${p.index+1} of ${total}`}</span></div>
    <nav aria-label={es?'Controles del entrenamiento':'Training controls'}>
     {!p.paused&&<button type="button" className="wf-training-options-toggle" aria-expanded={options} aria-label={es?'Opciones de práctica':'Practice options'} onClick={()=>setOptions(value=>!value)}><MoreHorizontal aria-hidden="true"/></button>}
     {!p.paused&&canSpeak()&&<button type="button" aria-pressed={p.voice} aria-label={p.voice?(es?'Silenciar la voz':'Mute the voice'):(es?'Activar la voz':'Turn on the voice')} onClick={p.onVoice}>{p.voice?<Volume2 aria-hidden="true"/>:<VolumeX aria-hidden="true"/>}</button>}
     <button type="button" onClick={p.onPause} aria-label={p.paused?(es?'Continuar guía':'Resume guide'):(es?'Pausar guía':'Pause guide')}>{p.paused?<Play aria-hidden="true"/>:<Pause aria-hidden="true"/>}</button>
     <button type="button" onClick={p.onExit} aria-label={es?'Salir de Training':'Exit Training'}><X aria-hidden="true"/></button>
    </nav>
   </header>
   <progress max={total} value={p.index+(p.praise?1:0)} aria-label={es?'Pasos completados':'Completed steps'}/>
   {!p.paused&&<div className="wf-training-coach-content">
    <div key={p.index+String(p.praise)} className="wf-training-coach-body" aria-live="polite">{p.praise?<h2 id="wf-training-coach-title" className="wf-training-praise"><Check aria-hidden="true"/>{p.auto?(es?'¡Listo!':'Done!'):(es?'¡Bien hecho!':'Well done!')}</h2>:<><h2 id="wf-training-coach-title">{localize(step.title,p.lang)}</h2><p>{localize(step.instruction,p.lang)}</p></>}{p.praise&&p.asked&&<p>{es?'El sistema pregunta: ':'The system asks: '}“{p.asked}” {es?'Toca Aceptar.':'Tap OK.'}</p>}</div>
    {!p.praise&&aim&&found&&<p className="wf-training-aim"><Hand aria-hidden="true"/><span>{aim.how==='type'?(es?'Escribe aquí: ':'Type here: '):aim.how==='choose'?(es?'Escoge aquí: ':'Choose here: '):(es?'Toca aquí: ':'Tap here: ')}<strong>{aim.name}</strong></span></p>}
    {!p.praise&&<div className="wf-training-coach-actions">
     {p.auto||found&&!offscreen&&!step.read?null:!found||offscreen?<button key="go" type="button" className="wf-training-primary wf-training-go" onClick={()=>found?jump.current():p.onGo()}>{es?'Llévame':'Take me there'}<ArrowRight aria-hidden="true"/></button>:<button key="ack" type="button" className="wf-training-primary wf-training-ack" onClick={p.onAcknowledge}>{es?'Entendido':'Got it'}<Check aria-hidden="true"/></button>}
     <button type="button" className="wf-training-mode" onClick={()=>p.onAuto(!p.auto)}>{p.auto?<><Hand aria-hidden="true"/>{es?'Hacerlo yo':'Do it myself'}</>:<><Play aria-hidden="true"/>{es?'Muéstrame':'Show me'}</>}</button>
    </div>}
    {options&&<div className="wf-training-session-options">
     {p.onLeaveScreen&&<button type="button" onClick={p.onLeaveScreen}>{es?'Volver al portal de práctica':'Back to practice portal'}</button>}
     <button type="button" onClick={p.onRestart}><RotateCcw aria-hidden="true"/>{es?'Reiniciar actividad':'Restart activity'}</button>
     <small>{es?'Datos de ejemplo: sin cobros ni cambios reales.':'Sample data: no charges or real changes.'}</small>
     <small role="status">{p.saved?(es?'Progreso guardado en este dispositivo':'Progress saved on this device'):(es?'No se pudo guardar; mantén abierta esta sesión.':'Could not save; keep this session open.')}</small>
    </div>}
    {p.notice&&!p.praise&&<p className="wf-training-notice" role="status">{p.notice}</p>}
   </div>}
  </aside>
 </div>
}
