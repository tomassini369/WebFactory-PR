import {Component,useCallback,useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import TrainingGuide,{calmMotion} from './TrainingGuide'
import type {How} from './guide-target'
import TrainingFinish from './TrainingFinish'
import ClientAdminPage from '../ClientAdminPage'
import Kiosk from '../Kiosk'
import CustomerDisplay from '../CustomerDisplay'
import {WorkspaceServicesProvider} from './workspace-services'
import {PracticeContext} from './practice-context'
import {createPracticeRuntime,type PracticeEvent} from './practice-runtime.mjs'
import {acceptsStep,availableCourses,localize,type Language,type TrainingScope} from './curriculum'
import {hush,say,saveVoice,unlockVoice,voiceOn} from './voice'
import {loadProgress,saveProgress,type TrainingProgress} from './progress'
import '../portal-training.css'

type Props={scope:TrainingScope;courseId:string;lang:Language;onExit:()=>void;onCourseChange?:(id:string)=>void}
export default function TrainingSession(props:Props){
 const [restartKey,setRestartKey]=useState(0),[handsOn,setHandsOn]=useState(false)
 useEffect(()=>setHandsOn(false),[props.courseId])
 const restart=(alone=false)=>{setHandsOn(alone);const progress=loadProgress(props.scope);if(progress.attempts)delete progress.attempts[props.courseId];if(progress.active?.courseId===props.courseId)progress.active=undefined;saveProgress(props.scope,progress);setRestartKey(value=>value+1)}
 const course=availableCourses(props.scope).find(course=>course.id===props.courseId)
 if(!course)return <div className="wf-training"><p role="alert">{props.lang==='es'?'Esta actividad ya no está disponible para tus permisos.':'This activity is no longer available for your permissions.'}</p><button onClick={props.onExit}>{props.lang==='es'?'Volver':'Go back'}</button></div>
 return <PracticeBoundary key={restartKey} lang={props.lang} onRestart={()=>restart()} onExit={props.onExit}><Session key={props.scope.siteId+':'+props.scope.userId+':'+props.scope.role+':'+course.id} {...props} course={course} handsOn={handsOn} onRestart={restart}/></PracticeBoundary>
}
function Session({scope,course,lang:initialLang,onExit,onCourseChange,onRestart,handsOn}:Props&{handsOn:boolean;course:ReturnType<typeof availableCourses>[number];onRestart:(alone?:boolean)=>void}){
 const discarded=useRef(false),courses=availableCourses(scope)
 const [progress]=useState(()=>loadProgress(scope)),attempt=progress.attempts?.[course.id]
 const [runtime]=useState(()=>{const runtime=createPracticeRuntime({...scope,snapshot:attempt?.snapshot});runtime.ui.portalTab ||= course.steps[attempt?.step||0]?.tab||course.tab;return runtime})
 const [index,setIndex]=useState(attempt?.step||0),indexRef=useRef(index),[paused,setPaused]=useState(false),[surface,setSurface]=useState(runtime.surface),[lang,setLang]=useState(initialLang),[saved,setSaved]=useState(true),[notice,setNotice]=useState('')
 // The lesson first plays by itself; the learner can take over at any step.
 const [auto,setAuto]=useState(!handsOn),demonstrated=useRef(attempt?.shown===true),[asked,setAsked]=useState('')
 // The guide stays a moment on the finished step to celebrate it.
 const [working,setWorking]=useState(false),[shown,setShown]=useState(index),praise=shown!==index&&!working,finished=shown>=course.steps.length
 const root=useRef<HTMLDivElement>(null),progressRef=useRef<TrainingProgress>(progress),persistenceTimer=useRef<ReturnType<typeof setTimeout>|null>(null)
 const es=lang==='es',step=course.steps[index]
 const currentProps=useRef({es,onExit});currentProps.current={es,onExit}
 indexRef.current=index
 const persist=useCallback(()=>{
  if(discarded.current)return
  const current=indexRef.current,snapshot=runtime.snapshot(),completed=current>=course.steps.length
  // The trophy is for practice: a lesson the system did, even in part, starts over.
  const watched=demonstrated.current
  const next:TrainingProgress={...progressRef.current,completed:[...new Set([...progressRef.current.completed,...(completed&&!watched?[course.id]:[])])],attempts:{...progressRef.current.attempts,[course.id]:completed&&watched?undefined:{of:course.steps.length,step:current,snapshot,...(watched?{shown:true}:{})}},active:completed?undefined:{courseId:course.id,step:current,snapshot}}
  progressRef.current=next;setSaved(saveProgress(scope,next))
 },[runtime,course.id,course.steps.length,scope.siteId,scope.userId,scope.role])
 useEffect(()=>{
  const title=document.title;document.body.classList.add('wf-training-running');window.scrollTo({top:0,behavior:'instant'})
  return()=>{document.body.classList.remove('wf-training-running');document.title=title}
 },[])
 useEffect(()=>{setLang(initialLang)},[initialLang])
 useEffect(()=>{if(shown===index||working)return;const timer=setTimeout(()=>{setShown(index);setAsked('')},asked?4200:calmMotion()?0:auto?1500:1100);return()=>clearTimeout(timer)},[index,shown,asked,working])
 // The voice follows what the guide shows: each step, each finished step and the trophy.
 const [voice,setVoice]=useState(voiceOn),told=useRef('')
 const lesson=()=>{const current=course.steps[shown];return current?localize(current.title,lang)+'. '+localize(current.instruction,lang):demonstrated.current?(es?'Así se hace. Ahora hazlo tú para ganar el trofeo.':'That is how it works. Now try it yourself to earn the trophy.'):(es?'¡Felicidades! Ganaste el trofeo: ':'Congratulations! You earned the trophy: ')+localize(course.title,lang)+'.'}
 useEffect(()=>{
  if(!voice||paused){hush();told.current='';return}
  if(praise){say((auto?(es?'¡Listo!':'Done!'):(es?'¡Bien hecho!':'Well done!'))+(asked?(es?' El sistema te pregunta si deseas continuar. Toca Aceptar.':' The system asks whether to continue. Tap OK.'):''),lang);told.current='praise';return}
  say(lesson(),lang,told.current==='praise');told.current='step'
 },[shown,praise,paused,voice,lang,auto,asked])
 useEffect(()=>{const away=()=>{if(document.hidden){hush();if(autoRef.current)setPaused(true)}};document.addEventListener('visibilitychange',away);return()=>{document.removeEventListener('visibilitychange',away);hush()}},[])
 const autoRef=useRef(auto);autoRef.current=auto&&!finished
 const point=(label:string,how:How)=>{if(voice&&!paused&&!praise)say((how==='type'?(es?'Ahora escribe en ':'Now type in '):how==='choose'?(es?'Ahora escoge en ':'Now choose in '):(es?'Ahora toca ':'Now tap '))+label+'.',lang)}
 useLayoutEffect(()=>{
  const unsubscribe=runtime.subscribe((event:PracticeEvent)=>{
   if(event.name==='surface.changed'){setSurface(event.detail)}
   if(event.name==='exit.requested'){persist();currentProps.current.onExit();return}
   if(event.name==='navigation.blocked')setNotice(currentProps.current.es?'Ese enlace sale de la práctica y está bloqueado. Tu negocio real no cambió.':'That link leaves practice and is blocked. Your real business is unchanged.')
   const current=course.steps[indexRef.current]
   // Another way into the section also counts: the walk ends on arrival.
   const arrived=current?.route&&event.name==='navigation.changed'&&event.detail?.tab===current.route
   if(current&&(arrived||acceptsStep(current,event,runtime))){
    indexRef.current++;if(arrived)while(course.steps[indexRef.current]?.route)indexRef.current++
    setIndex(indexRef.current);setNotice('');navigator.vibrate?.(30)
   }
   if(persistenceTimer.current)clearTimeout(persistenceTimer.current)
   persistenceTimer.current=setTimeout(persist,150)
  })
  runtime.emit('navigation.changed',{tab:runtime.ui.portalTab})
  for(const [key,value]of Object.entries(runtime.ui))runtime.emit('ui.'+key,value)
  const pagehide=()=>persist();window.addEventListener('pagehide',pagehide)
  return()=>{unsubscribe();window.removeEventListener('pagehide',pagehide);if(persistenceTimer.current)clearTimeout(persistenceTimer.current);persist()}
 },[runtime,course,persist])
 useEffect(()=>{persist()},[index,persist])
 const returnToStep=()=>{
  setNotice('')
  const folded=step&&root.current?.querySelector(step.target)
  if(folded&&!folded.getClientRects().length||folded?.closest('[inert]'))folded!.dispatchEvent(new CustomEvent('wf-reveal',{bubbles:true}))
  if(folded?.closest('[data-pos-part]'))return
  if(step?.surface){runtime.setSurface(step.surface);return}
  if(surface!=='portal')runtime.setSurface('portal')
  // Re-mounting only on explicit recovery restores the adapter checkpoint.
  runtime.emit('coach.navigate',{tab:step?.tab||course.tab})
 }
 const exit=()=>{persist();onExit()}
 const again=(alone=false)=>{discarded.current=true;onRestart(alone)}
 const restart=()=>{if(confirm(es?'¿Reiniciar esta actividad? Solo se borrará su práctica actual.':'Restart this activity? Only this practice attempt will be cleared.'))again(!auto)}
 const completed=new Set([...progressRef.current.completed,...(finished&&!demonstrated.current?[course.id]:[])])
 const nextCourse=courses.find(candidate=>candidate.id!==course.id&&!completed.has(candidate.id))
 return <WorkspaceServicesProvider fetch={runtime.fetch}><PracticeContext.Provider value={runtime}>
  <div className="wf-training-session" ref={root} data-training-active={course.id} data-training-step={step?.id||'finished'} onSubmitCapture={event=>event.preventDefault()} onClickCapture={event=>{
   const anchor=(event.target as Element).closest?.('a[href]');if(!anchor)return
   const href=anchor.getAttribute('href')||''
   if(href==='#practice-display'){event.preventDefault();runtime.setSurface('display')}
   else if(href==='#practice-kiosk'){event.preventDefault();runtime.setSurface('kiosk')}
   else if(!href.startsWith('#')){event.preventDefault();runtime.emit('navigation.blocked')}
  }}>
   {finished?<TrainingFinish course={course} lang={lang} earned={courses.filter(item=>completed.has(item.id)).length} available={courses.length} demo={demonstrated.current} onTry={()=>{unlockVoice();again(true)}} next={onCourseChange&&nextCourse} onNext={()=>{unlockVoice();persist();onCourseChange?.(nextCourse!.id)}} onRepeat={()=>{unlockVoice();again(!auto)}} onExit={exit}/>
   :<TrainingGuide course={course} index={shown} praise={praise} paused={paused} lang={lang} saved={saved} notice={notice} voice={voice} auto={auto} asked={asked} onAsked={setAsked} onAuto={on=>{unlockVoice();setAuto(on);setNotice('')}} onWork={setWorking} onDemonstrate={()=>{demonstrated.current=true}} onStuck={()=>{setAuto(false);setNotice(es?'Continúa tú: toca el control señalado.':'Your turn: tap the signaled control.')}} onVoice={()=>{saveVoice(!voice);if(!voice)unlockVoice();setVoice(!voice)}} onPoint={point} onRemind={()=>{if(voice&&!paused&&!praise)say(lesson(),lang)}} onPause={()=>{unlockVoice();setPaused(value=>!value);setNotice('')}} onExit={exit} onRestart={restart} onGo={returnToStep} onAcknowledge={()=>runtime.emit('guide.acknowledged',{stepId:step?.id})} onLeaveScreen={surface==='portal'?undefined:()=>runtime.setSurface('portal')}/>}
   {surface==='kiosk'?<Kiosk lang={lang} setLang={setLang} pairing={runtime.ui.kioskPaired?'':'practice.demo'}/>:surface==='display'?<CustomerDisplay lang={lang} setLang={setLang} pairing={runtime.ui.displayPaired?'':'practice.demo'}/>:<ClientAdminPage practiceStartTab={runtime.ui.portalTab}/>}
  </div>
 </PracticeContext.Provider></WorkspaceServicesProvider>
}

class PracticeBoundary extends Component<{children:ReactNode;lang:Language;onRestart:()=>void;onExit:()=>void},{failed:boolean}>{
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 render(){if(!this.state.failed)return this.props.children;const es=this.props.lang==='es';return <section className="wf-training"><h2>{es?'No se pudo recuperar esta práctica':'This practice could not be restored'}</h2><p role="alert">{es?'Reinicia la actividad para cargar un ejemplo nuevo. Tu negocio real no cambió.':'Restart the activity to load a fresh example. Your real business is unchanged.'}</p><button onClick={this.props.onRestart}>{es?'Reiniciar actividad':'Restart activity'}</button><button onClick={this.props.onExit}>{es?'Volver al portal':'Back to portal'}</button></section>}
}
