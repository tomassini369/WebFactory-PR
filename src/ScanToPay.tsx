import {useEffect,useRef,useState} from 'react'
import {X} from 'lucide-react'
import {payToken} from './pay-link'
import './pay-page.css'
type Reader=(video:HTMLVideoElement)=>Promise<string>
/** The reader of the phone when it has one; otherwise a small one that arrives only here. */
async function qrReader():Promise<Reader>{
 const Native=(window as unknown as {BarcodeDetector?:{new(options:{formats:string[]}):{detect(source:HTMLVideoElement):Promise<Array<{rawValue:string}>>};getSupportedFormats():Promise<string[]>}}).BarcodeDetector
 if(Native&&(await Native.getSupportedFormats().catch(()=>[] as string[])).includes('qr_code')){
  const detector=new Native({formats:['qr_code']})
  return async video=>(await detector.detect(video))[0]?.rawValue||''
 }
 const {default:read}=await import('jsqr'),canvas=document.createElement('canvas'),ink=canvas.getContext('2d',{willReadFrequently:true})!
 return async video=>{
  const scale=Math.min(1,640/Math.max(video.videoWidth,video.videoHeight))
  canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale)
  ink.drawImage(video,0,0,canvas.width,canvas.height)
  return read(ink.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height)?.data||''
 }
}
/** Reads the QR of a sale. The picture is looked at here and never leaves the phone. */
export default function ScanToPay({lang,onClose}:{lang:'es'|'en';onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),video=useRef<HTMLVideoElement>(null),es=lang==='es',t=(a:string,b:string)=>es?a:b
 const [state,setState]=useState<'starting'|'looking'|'blocked'>('starting'),[wrong,setWrong]=useState(false)
 useEffect(()=>{const node=dialog.current;node?.showModal();return()=>node?.close()},[])
 useEffect(()=>{
  let live=true,stream:MediaStream|undefined,timer:ReturnType<typeof setTimeout>|undefined
  void (async()=>{
   try{
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false})
    const node=video.current
    if(!live||!node){stream.getTracks().forEach(track=>track.stop());return}
    node.srcObject=stream;await node.play()
    const read=await qrReader()
    if(!live)return
    setState('looking')
    const look=async()=>{
     if(!live)return
     const text=node.videoWidth?await read(node).catch(()=>''):''
     if(!live)return
     const token=payToken(text)
     if(token){live=false;stream?.getTracks().forEach(track=>track.stop());location.assign('/pagar#'+token);return}
     if(text)setWrong(true)
     timer=setTimeout(()=>void look(),180)
    }
    void look()
   }catch{if(live)setState('blocked')}
  })()
  return()=>{live=false;clearTimeout(timer);stream?.getTracks().forEach(track=>track.stop())}
 },[])
 return <dialog ref={dialog} className="cc-panel mac-alerts scan-dialog" aria-label={t('Escanear y pagar','Scan and pay')} onClose={()=>{if(!dialog.current?.open)onClose()}}>
  <h2>{t('Escanear y pagar','Scan and pay')}<button type="button" autoFocus aria-label={t('Cerrar','Close')} onClick={()=>dialog.current?.close()}><X size={22}/></button></h2>
  {state==='blocked'?<p role="alert">{t('No pudimos usar la cámara aquí. Abre la cámara de tu teléfono y apunta al código: te traerá a la misma pantalla de pago.','We could not use the camera here. Open your phone camera and point it at the code: it brings you to the same payment screen.')}</p>
  :<><div className="scan-view"><video ref={video} playsInline muted aria-hidden="true"/></div>
   <p role="status">{wrong?t('Ese código no es de una venta de WebFactory. Apunta al de la caja o el kiosco.','That code is not a WebFactory sale. Point at the one on the register or kiosk.'):state==='starting'?t('Abriendo la cámara…','Opening the camera…'):t('Apunta al código de la caja o el kiosco.','Point at the code on the register or kiosk.')}</p></>}
 </dialog>
}
