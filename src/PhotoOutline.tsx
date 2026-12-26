import {useRef,useState} from 'react'
export type Point=[number,number]
const clamp=(n:number)=>Math.max(0,Math.min(1000,Math.round(n)))

// The model supplies coordinates only. Read colors from the original photo,
// never from a model-rendered substitute. Do not upscale the crop.
export async function extractOriginal(image:HTMLImageElement,points:Point[],name:string){
 await image.decode()
 const width=image.naturalWidth,height=image.naturalHeight
 if(points.length<3||width*height>25000000)throw Error('size')
 const xy=points.map(([x,y])=>[width*clamp(x)/1000,height*clamp(y)/1000])
 const xs=xy.map(p=>p[0]),ys=xy.map(p=>p[1])
 const x=Math.floor(Math.min(...xs)),y=Math.floor(Math.min(...ys))
 const canvas=document.createElement('canvas')
 canvas.width=Math.ceil(Math.max(...xs))-x;canvas.height=Math.ceil(Math.max(...ys))-y
 if(!canvas.width||!canvas.height)throw Error('empty')
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 if(!ctx)throw Error('canvas')
 ctx.beginPath()
 xy.forEach(([u,v],i)=>i?ctx.lineTo(u-x,v-y):ctx.moveTo(u-x,v-y))
 ctx.closePath();ctx.clip();ctx.drawImage(image,-x,-y)
 if(!ctx.getImageData(0,0,canvas.width,canvas.height).data.some((a,i)=>i%4===3&&a>0))throw Error('empty')
 const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'))
 if(!blob||blob.size>8*1024*1024)throw Error('size')
 return new File([blob],name.replace(/\.[^.]+$/,'')+'-original.png',{type:'image/png'})
}

export default function PhotoOutline({url,initial,es,disabled,save}:{
 url:string;initial:Point[];es:boolean;disabled:boolean;save:(image:HTMLImageElement,points:Point[])=>void
}){
 const [custom,setCustom]=useState<Point[]>()
 const points=custom??initial
 const image=useRef<HTMLImageElement>(null)
 const t=(a:string,b:string)=>es?a:b
 function at(e:React.PointerEvent):Point{
  const box=image.current!.getBoundingClientRect()
  return [clamp((e.clientX-box.left)*1000/box.width),clamp((e.clientY-box.top)*1000/box.height)]
 }
 function move(i:number,p:Point){setCustom(points.map((v,k)=>i===k?p:v))}
 return <details className="wf-outline">
  <summary>{t('Recortar sin alterar el producto','Cut out the original pixels')}</summary>
  <small>{t('Toca el borde para añadir puntos. Arrástralos o usa las flechas para ajustar. Este recorte se hace en tu dispositivo.','Tap the outline to add points. Drag points or use arrow keys to adjust. Cropping runs on your device.')}</small>
  <div className="wf-outline-frame">
   <img ref={image} src={url} alt={t('Foto para trazar el contorno','Photo for tracing')} draggable={false}/>
   <svg aria-hidden="true" viewBox="0 0 1000 1000" preserveAspectRatio="none" onPointerDown={e=>{
    if(disabled||points.length>=80)return
    const p=at(e)
    if(points.length<3||!initial.length||!points.some(p=>initial.includes(p))){setCustom([...points,p]);return}
    let best=Infinity,index=0
    points.forEach(([x,y],i)=>{
     const [u,v]=points[(i+1)%points.length],dx=u-x,dy=v-y
     const a=Math.max(0,Math.min(1,((p[0]-x)*dx+(p[1]-y)*dy)/(dx*dx+dy*dy||1)))
     const d=Math.hypot(x+a*dx-p[0],y+a*dy-p[1])
     if(d<best){best=d;index=i+1}
    })
    setCustom([...points.slice(0,index),p,...points.slice(index)])
   }}>
    <polygon points={points.map(p=>p.join(',')).join(' ')} fill="#0002" stroke="white" strokeWidth="6"/>
    <polygon points={points.map(p=>p.join(',')).join(' ')} fill="none" stroke="black" strokeWidth="3" strokeDasharray="8"/>
   </svg>
   {points.map(([x,y],i)=><button type="button" key={i} aria-label={t('Punto ','Point ')+(i+1)} disabled={disabled}
    style={{left:x/10+'%',top:y/10+'%'}}
    onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)}
    onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))move(i,at(e))}}
    onKeyDown={e=>{
     const step=e.shiftKey?20:3
     if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();setCustom(points.filter((_,k)=>k!==i));return}
     if(!e.key.startsWith('Arrow'))return
     e.preventDefault()
     move(i,[clamp(x+(e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0)),clamp(y+(e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0))])
    }}/>)}
  </div>
  <div className="wf-outline-tools">
   <button type="button" disabled={disabled||points.length<3} onClick={()=>save(image.current!,points)}>{t('Recortar original','Crop original')}</button>
   <button type="button" disabled={disabled||!points.length} onClick={()=>setCustom(points.slice(0,-1))}>{t('Quitar último punto','Remove last point')}</button>
   <button type="button" disabled={disabled} onClick={()=>setCustom([])}>{t('Trazar de nuevo','Redraw')}</button>
   {!!initial.length&&<button type="button" disabled={disabled} onClick={()=>setCustom(undefined)}>{t('Restaurar sugerencia','Restore suggestion')}</button>}
  </div>
 </details>
}
