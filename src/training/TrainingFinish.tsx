import {useEffect,useRef} from 'react'
import {ArrowRight,Hand,RotateCcw} from 'lucide-react'
import {calmMotion} from './TrainingGuide'
import {localize,type Language,type TrainingCourse} from './curriculum'

export function TrophyArt(){
 return <svg className="wf-trophy-art" viewBox="0 0 200 210" aria-hidden="true">
  <defs><linearGradient id="wf-trophy-gold" x1="0" x2="1"><stop offset="0" stopColor="#b9780c"/><stop offset=".28" stopColor="#ffd866"/><stop offset=".5" stopColor="#fff0ae"/><stop offset=".72" stopColor="#f5b92e"/><stop offset="1" stopColor="#a5660a"/></linearGradient><linearGradient id="wf-trophy-base" x1="0" x2="1"><stop offset="0" stopColor="#16253d"/><stop offset=".5" stopColor="#3b557d"/><stop offset="1" stopColor="#101c30"/></linearGradient><clipPath id="wf-trophy-cup"><path d="M52 24h96c0 52-10 88-48 94-38-6-48-42-48-94Z"/></clipPath></defs>
  <g fill="none" stroke="url(#wf-trophy-gold)" strokeWidth="10" strokeLinecap="round"><path d="M55 40H28c-2 28 10 46 36 50"/><path d="M145 40h27c2 28-10 46-36 50"/></g>
  <path fill="url(#wf-trophy-gold)" d="M91 112h18l5 34H86Z"/><path fill="url(#wf-trophy-gold)" d="M70 146h60l6 14H64Z"/>
  <rect x="54" y="160" width="92" height="32" rx="7" fill="url(#wf-trophy-base)"/><rect x="76" y="169" width="48" height="13" rx="3" fill="url(#wf-trophy-gold)"/>
  <path fill="url(#wf-trophy-gold)" d="M52 24h96c0 52-10 88-48 94-38-6-48-42-48-94Z"/><rect x="45" y="15" width="110" height="15" rx="7.500" fill="url(#wf-trophy-gold)"/>
  <path className="wf-trophy-star" fill="#fff8dc" stroke="#a5660a" strokeWidth="2.500" strokeLinejoin="round" d="m100 42 8.200 16.600 18.300 2.700-13.200 12.900 3.100 18.200L100 83.800l-16.400 8.600 3.100-18.200-13.200-12.900 18.300-2.700Z"/>
  <g clipPath="url(#wf-trophy-cup)"><path className="wf-trophy-shine" fill="#fff" opacity=".6" d="M20 10h22L8 130h-22Z"/></g>
 </svg>
}
function Confetti(){
 const canvas=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{
  const element=canvas.current,context=element?.getContext('2d')
  if(!element||!context||calmMotion())return
  const width=innerWidth,height=innerHeight,ratio=Math.min(devicePixelRatio||1,2);element.width=width*ratio;element.height=height*ratio;context.scale(ratio,ratio)
  const colors=['#ffcf4a','#f08a24','#4d8fe8','#34b27b','#ef5d74','#ffffff'],small=Math.min(1,width/900)
  const bits=Array.from({length:width<600?110:190},(_,i)=>{const side=i%2,angle=(side?-Math.PI*.68:-Math.PI*.32)+(Math.random()-.5)*.75,speed=(9+Math.random()*11)*(.72+small*.5);return {x:side?width+8:-8,y:height*.72,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed*1.15,size:6+Math.random()*6,spin:Math.random()*6,turn:(Math.random()-.5)*.3,color:colors[i%colors.length],round:i%5===0,delay:i%3*14}})
  let frame=0,time=0,previous=performance.now()
  const draw=(now:number)=>{
   const pace=Math.min((now-previous)/16.7,3);previous=now;time+=pace;context.clearRect(0,0,width,height)
   for(const bit of bits){
    if(time<bit.delay)continue
    bit.vx*=.985**pace;bit.vy=Math.min(bit.vy+.28*pace,3.600);bit.x+=(bit.vx+Math.sin(time/14+bit.spin)*.6)*pace;bit.y+=bit.vy*pace;bit.spin+=bit.turn*pace
    context.save();context.globalAlpha=Math.max(0,Math.min(1,(330-time)/60));context.translate(bit.x,bit.y);context.rotate(bit.spin);context.scale(1,Math.cos(bit.spin*2.200));context.fillStyle=bit.color
    if(bit.round){context.beginPath();context.arc(0,0,bit.size/2,0,7);context.fill()}else context.fillRect(-bit.size/2,-bit.size/3,bit.size,bit.size*.66)
    context.restore()
   }
   if(time<330)frame=requestAnimationFrame(draw);else context.clearRect(0,0,width,height)
  }
  frame=requestAnimationFrame(draw);return()=>cancelAnimationFrame(frame)
 },[])
 return <canvas ref={canvas} className="wf-training-confetti" aria-hidden="true"/>
}
export default function TrainingFinish({course,lang,earned,available,demo,onTry,next,onNext,onRepeat,onExit}:{course:TrainingCourse;lang:Language;earned:number;available:number;demo:boolean;onTry:()=>void;next?:TrainingCourse;onNext:()=>void;onRepeat:()=>void;onExit:()=>void}){
 const es=lang==='es',dialog=useRef<HTMLDialogElement>(null),title=useRef<HTMLHeadingElement>(null),all=!demo&&earned>=available
 useEffect(()=>{const element=dialog.current;if(element&&!element.open){element.showModal();title.current?.focus({preventScroll:true})}return()=>{if(element?.open)element.close()}},[])
 return <dialog ref={dialog} className="wf-training-finish" aria-labelledby="wf-training-finish-title" onCancel={event=>{event.preventDefault();onExit()}}>
  <div className="wf-training-finish-card">
   {demo?<div className="wf-training-turn" aria-hidden="true"><Hand/></div>:<div className="wf-training-trophy" aria-hidden="true"><i/><b/><b/><b/><b/><TrophyArt/></div>}
   <h2 ref={title} tabIndex={-1} id="wf-training-finish-title">{demo?(es?'Ahora te toca a ti':'Now it is your turn'):all?(es?'¡Completaste todo el entrenamiento!':'You finished all the training!'):(es?'¡Felicidades!':'Congratulations!')}</h2>
   {demo?<p>{es?'Ya viste cómo se hace. Practica todos los pasos para ganar el trofeo':'You saw how it is done. Practice every step to earn the trophy'} <strong>{localize(course.title,lang)}</strong></p>:<p>{es?'Ganaste el trofeo':'You earned the trophy'} <strong>{localize(course.title,lang)}</strong></p>}
   <div className="wf-training-finish-score"><span>{demo?(es?'Demostración completa':'Demonstration complete'):es?`${course.steps.length} ${course.steps.length===1?'paso completado':'pasos completados'}`:`${course.steps.length} ${course.steps.length===1?'step':'steps'} completed`}</span><span>{es?`Trofeos: ${earned} de ${available}`:`Trophies: ${earned} of ${available}`}</span><progress max={available} value={earned} aria-label={es?'Trofeos ganados':'Trophies earned'}/></div>
   <div className="wf-training-finish-actions">
    {demo&&<button type="button" className="wf-training-primary wf-training-next" onClick={onTry}><Hand aria-hidden="true"/><span>{es?'Ahora hazlo tú':'Now you try it'}</span></button>}
    {next&&<button type="button" className={demo?'wf-training-next':'wf-training-primary wf-training-next'} onClick={onNext}><span>{es?'Siguiente: ':'Next: '}{localize(next.title,lang)}</span><ArrowRight aria-hidden="true"/></button>}
    <button type="button" onClick={onExit}>{es?'Volver al portal':'Back to portal'}</button>
    <button type="button" className="wf-training-repeat" onClick={onRepeat}><RotateCcw aria-hidden="true"/>{demo?(es?'Verlo otra vez':'Watch again'):(es?'Repetir':'Repeat')}</button>
   </div>
  </div>
  {!demo&&<Confetti/>}
 </dialog>
}
