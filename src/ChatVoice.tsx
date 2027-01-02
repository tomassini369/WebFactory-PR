import {ArrowUp,ChevronLeft,LoaderCircle,Pause,Play,Square,Trash2} from 'lucide-react'
import {useEffect,useRef,useState,type RefObject} from 'react'
import type {Attachment} from './chat-files'

export const VOICE_SECONDS=120
const BARS=40
// AAC plays everywhere; the rest record what they can.
const types=['audio/mp4;codecs=mp4a.40.2','audio/webm;codecs=opus','audio/mp4','audio/webm']
export const canRecord=()=>typeof MediaRecorder!=='undefined'&&!!navigator.mediaDevices?.getUserMedia
const mac=()=>/Mac|iPhone|iPad/.test(navigator.platform)
/** The keyboard shortcut that starts a recording and, pressed again, sends it. */
export const voiceKeys=()=>mac()?'⌥R':'Alt+R'
export const isVoiceKey=(e:KeyboardEvent)=>e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.repeat&&e.code==='KeyR'
export const clock=(seconds:number)=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0')
/** The loudness of the whole recording in a fixed number of bars, 0 to 9. */
function summary(levels:number[]){
 const top=Math.max(.02,...levels)
 return Array.from({length:BARS},(_,i)=>{
  const part=levels.slice(Math.floor(i*levels.length/BARS),Math.max(Math.floor(i*levels.length/BARS)+1,Math.floor((i+1)*levels.length/BARS)))
  return Math.round(Math.max(0,...part)/top*9)
 }).join('')
}
const Wave=({wave,done}:{wave:string;done:number})=><span className="wf-voice-wave" aria-hidden="true">{Array.from(wave,(level,i)=><i key={i} data-done={i/wave.length<done||undefined} style={{height:12+Number(level)*9.7+'%'}}/>)}</span>

let playing:HTMLAudioElement|null=null // One voice at a time.
export function VoicePlayer({es,seconds,wave,load}:{es:boolean;seconds:number;wave:string;load:()=>Promise<Blob>}){
 const audio=useRef<HTMLAudioElement|null>(null),address=useRef(''),position=useRef(0),gone=useRef(false)
 const [state,setState]=useState<'idle'|'loading'|'playing'|'error'>('idle'),[at,setAt]=useState(0)
 const move=(value:number)=>{position.current=value;setAt(value)}
 useEffect(()=>{gone.current=false;return()=>{gone.current=true;audio.current?.pause();if(address.current)URL.revokeObjectURL(address.current);audio.current=null;address.current=''}},[])
 useEffect(()=>{
  if(state!=='playing')return
  const timer=setInterval(()=>{if(audio.current)move(Math.min(seconds,audio.current.currentTime))},100)
  return()=>clearInterval(timer)
 },[state,seconds])
 async function toggle(){
  if(state==='loading')return
  if(state==='playing'){audio.current?.pause();return}
  let el=audio.current
  try{
   if(!el||!address.current){
    el=audio.current=new Audio()
    el.load() // While the tap counts: iPhone then allows playing after the download.
    setState('loading')
    const blob=await load()
    if(gone.current)return
    address.current=URL.createObjectURL(blob);el.src=address.current
    el.onpause=()=>setState(now=>now==='playing'?'idle':now)
    el.onended=()=>{setState('idle');move(0)}
   }
   if(playing!==el)playing?.pause()
   playing=el
   // Browser recordings may not say how long they are; setting the position still works.
   if(Math.abs(el.currentTime-position.current)>.2)el.currentTime=position.current
   await el.play()
   if(gone.current)el.pause();else setState('playing')
  }catch{if(!gone.current){audio.current=null;if(address.current)URL.revokeObjectURL(address.current);address.current='';setState('error')}}
 }
 return <span className="wf-voice">
  <button type="button" className="wf-voice-play" aria-busy={state==='loading'} aria-label={state==='playing'?(es?'Pausar':'Pause'):(es?'Escuchar mensaje de voz':'Play voice message')} onClick={()=>void toggle()}>{state==='playing'?<Pause size={22} aria-hidden="true"/>:state==='loading'?<LoaderCircle className="wf-voice-wait" size={22} aria-hidden="true"/>:<Play size={22} aria-hidden="true"/>}</button>
  <span className="wf-voice-track"><Wave wave={wave} done={at/seconds}/>
   <input type="range" min={0} max={seconds} step={.1} value={at} aria-label={es?'Posición del audio':'Audio position'} aria-valuetext={clock(at)+' / '+clock(seconds)} onChange={e=>{move(Number(e.target.value));if(audio.current?.src)audio.current.currentTime=position.current}}/></span>
  <small role={state==='error'?'alert':undefined}>{state==='error'?(es?'No se pudo reproducir. Inténtalo de nuevo.':'Could not play it. Try again.'):clock(state==='playing'||at?at:seconds)}</small>
 </span>
}

/** Takes the place of the text field: record, listen, then send or discard.
 *  While the finger holds the microphone it only shows the time; `control` sends on release. */
export function VoiceRecorder({es,busy,send,close,fail,hold,control}:{hold:boolean;control:RefObject<(()=>void)|null>;es:boolean;busy:boolean;send:(item:Attachment)=>void;close:()=>void;fail:(message:string)=>void}){
 const recorder=useRef<MediaRecorder|null>(null),levels=useRef<number[]>([]),sendNow=useRef(false),sending=useRef(send),button=useRef<HTMLButtonElement>(null),length=useRef(0)
 sending.current=send
 const [time,setTime]=useState(0),[live,setLive]=useState(''),[item,setItem]=useState<Attachment|null>(null)
 useEffect(()=>{
  let active=true,stream:MediaStream|undefined,context:AudioContext|undefined,timer:ReturnType<typeof setInterval>|undefined
  const release=()=>{clearInterval(timer);stream?.getTracks().forEach(track=>track.stop());void context?.close().catch(()=>{});context=undefined}
  const stop=()=>{if(recorder.current?.state==='recording')recorder.current.stop()}
  // Phones silence the microphone in the background: keep what was said so far.
  const hidden=()=>{if(document.visibilityState==='hidden')stop()}
  playing?.pause()
  try{context=new AudioContext()}catch{/* The bars stay flat. */}
  void (async()=>{
   try{
    stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1}})
    if(!active){release();return}
    const type=types.find(value=>MediaRecorder.isTypeSupported(value))
    const made=recorder.current=new MediaRecorder(stream,{...(type?{mimeType:type}:{}),audioBitsPerSecond:32000}),parts:Blob[]=[]
    const analyser=context?.createAnalyser(),samples=new Uint8Array(1024)
    if(context&&analyser){analyser.fftSize=1024;context.createMediaStreamSource(stream).connect(analyser);void context.resume().catch(()=>{})}
    let started=0
    made.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
    made.onerror=stop
    made.onstop=()=>{
     length.current=(performance.now()-started)/1000;release()
     if(!active)return
     const body=new Blob(parts,{type:made.mimeType})
     if(!body.size){fail(es?'No se grabó ningún sonido. Inténtalo de nuevo.':'Nothing was recorded. Try again.');close();return}
     const seconds=Math.min(VOICE_SECONDS,Math.max(1,Math.round(length.current)))
     const ready:Attachment={id:crypto.randomUUID(),name:body.type.includes('mp4')?'voz.m4a':'voz.webm',body,photo:false,voice:{seconds,wave:summary(levels.current)}}
     setItem(ready);if(sendNow.current)sending.current(ready)
    }
    made.onstart=()=>{
     started=performance.now()
     timer=setInterval(()=>{
      let peak=0
      if(analyser){analyser.getByteTimeDomainData(samples);for(const value of samples)peak=Math.max(peak,Math.abs(value-128)/128)}
      levels.current.push(peak)
      setLive(levels.current.slice(-BARS).map(value=>Math.min(9,Math.round(value*14))).join('').padStart(BARS,'0'))
      const passed=(performance.now()-started)/1000
      length.current=passed;setTime(passed);if(passed>=VOICE_SECONDS)stop()
     },80)
    }
    made.start()
    document.addEventListener('visibilitychange',hidden)
   }catch(error){
    release()
    if(!active)return
    fail((error as Error)?.name==='NotAllowedError'
     ?(es?'El micrófono está bloqueado. Permite su uso en los ajustes del navegador o del teléfono.':'The microphone is blocked. Allow it in your browser or phone settings.')
     :(es?'No se pudo usar el micrófono de este dispositivo.':'Could not use this device’s microphone.'))
    close()
   }
  })()
  return()=>{active=false;document.removeEventListener('visibilitychange',hidden);stop();release()}
 },[])
 const finish=(now:boolean)=>{sendNow.current=now;if(recorder.current?.state==='recording')recorder.current.stop()}
 const submit=()=>{if(busy)return;if(item)send(item);else finish(true)}
 // Letting go within the first second was a tap, or the permission question: keep recording hands-free.
 control.current=()=>{if(item||length.current>=1)submit()}
 useEffect(()=>()=>{control.current=null},[])
 const ready=!!live
 // With a real keyboard, Enter sends as soon as there is something to send.
 useEffect(()=>{if(ready&&!hold&&window.matchMedia('(pointer:fine)').matches)button.current?.focus()},[ready,hold])
 const keys=useRef<(e:KeyboardEvent)=>void>(()=>{})
 keys.current=e=>{
  if(isVoiceKey(e)){e.preventDefault();if(item||live)submit()}
  else if(e.key==='Escape'&&!busy&&!document.querySelector('dialog[open]')){e.preventDefault();close()}
 }
 useEffect(()=>{
  const press=(e:KeyboardEvent)=>keys.current(e)
  document.addEventListener('keydown',press)
  return()=>document.removeEventListener('keydown',press)
 },[])
 if(hold&&!item)return <div className="wf-voice-hold" aria-hidden="true"><i className="wf-voice-dot"/><span>{clock(time)}</span><small><ChevronLeft size={16}/>{es?'Desliza para cancelar':'Slide to cancel'}</small></div>
 return <form className="wf-chat-composer wf-voice-form" onSubmit={e=>{e.preventDefault();submit()}}>
  <button type="button" className="wf-voice-drop" disabled={busy} aria-label={es?'Descartar audio':'Discard audio'} title={(es?'Descartar':'Discard')+' (Esc)'} aria-keyshortcuts="Escape" onClick={close}><Trash2 size={21} aria-hidden="true"/></button>
  {item?.voice?<VoicePlayer {...{es,...item.voice}} load={async()=>item.body}/>
   :<span className="wf-voice"><button type="button" className="wf-voice-play" disabled={!live} aria-label={es?'Terminar grabación':'Stop recording'} onClick={()=>finish(false)}><Square size={18} aria-hidden="true"/></button>
    <span className="wf-voice-track"><Wave wave={live||'0'.repeat(BARS)} done={1}/></span><small><i className="wf-voice-dot" aria-hidden="true"/>{clock(time)}</small><span className="wf-chat-author" role="status">{live?(es?'Grabando':'Recording'):(es?'Esperando permiso del micrófono':'Waiting for microphone permission')}</span></span>}
  <button ref={button} aria-busy={busy} aria-label={es?'Enviar':'Send'} title={(es?'Enviar':'Send')+' (Enter)'} disabled={busy||!item&&!live}><ArrowUp size={18} aria-hidden="true"/></button>
 </form>
}
