import {useState,type CSSProperties} from 'react'
import type {CareStyleId} from '../../shared/page-styles.mjs'

const labels:Record<Exclude<CareStyleId,'esmalte'|'tinte'>,[string,string,string,string]>={
 rocio:['Soltar una gota','Recoger la gota','Release a drop','Take the drop back'],mirada:['Subir el labial','Guardar el labial','Open the lipstick','Close the lipstick'],
 oro:['Abrir el espejo','Cerrar el espejo','Open the compact','Close the compact'],lumen:['Pasar la luz','Repetir la luz','Run the light','Reset the light'],
 blower:['Encender la secadora','Apagar la secadora','Turn the dryer on','Turn the dryer off'],rizos:['Estirar los rizos','Soltar los rizos','Stretch the curls','Let the curls go'],
 seda:['Dejar caer la seda','Cubrir con la seda','Let the silk fall','Cover with the silk'],geometra:['Hacer el corte','Unir la foto','Make the cut','Join the photo'],
 loto:['Abrir la flor','Cerrar la flor','Open the flower','Close the flower'],piedras:['Apilar las piedras','Soltar las piedras','Stack the stones','Scatter the stones'],
 brisa:['Respirar','Descansar','Breathe','Rest'],onsen:['Abrir las puertas','Cerrar las puertas','Open the doors','Close the doors'],pulso:['Mover la bola','Devolver la bola','Roll the ball','Roll it back'],
}
export const isCare=(id:string):id is CareStyleId=>id in labels||id==='esmalte'||id==='tinte'
const polish=['#c8102e','#ff5fa2','#0f7f6e','#ef8a00','#3b1fb0']
// The sample photo has copper hair on a white room: turning the hue changes the hair and leaves the rest as it is.
const shades=[['#b5482c',0],['#c43a78',-44],['#7b49c4',-98],['#2c6fc9',-155],['#1f8f7c',170]] as const
/** A hanging curl, drawn as a spring seen from the side. */
const curl=(turns:number)=>Array.from({length:turns*16+1},(_,i)=>{const a=i*Math.PI/8;return `${i?'L':'M'}${(30+21*Math.sin(a)).toFixed(1)} ${(8+i*1.5+7*Math.cos(a)).toFixed(1)}`}).join('')
const curls=[-5,-4,-3,-2,-1,0,1,2,3,4,5]

/** Beauty, hair salons and wellness: each object does what the service does. */
export default function CareObject({kind,photo,es,on,toggle}:{kind:CareStyleId;photo:string;es:boolean;on:boolean;toggle:()=>void}){
 const [pick,setPick]=useState(0),img=<img src={photo} alt=""/>
 if(kind==='esmalte'){
  const color=polish[pick%polish.length],before=polish[(pick+polish.length-1)%polish.length]
  return <button type="button" className="ag-object ts-esmalte-object" aria-label={es?'Probar otro color':'Try another color'} onClick={()=>setPick(pick+1)} style={{'--polish':color,'--before':before} as CSSProperties}>
   <span className="cr-hand">{img}</span>
   <span className="cr-nails">{[0,1,2,3,4].map(i=><i key={i} style={{'--i':i} as CSSProperties}><b key={pick}/></i>)}</span>
   <svg className="cr-bottle" viewBox="0 0 120 220" aria-hidden="true"><path d="M42 4h36l6 104H36z" fill="#1c0a30"/><path d="M50 10h8l-2 92h-10z" fill="#fff" opacity=".28"/><rect x="38" y="106" width="44" height="14" fill="#cfc3dd"/><path d="M30 118h60c16 0 22 12 22 28v44c0 16-8 24-22 24H30c-14 0-22-8-22-24v-44c0-16 6-28 22-28z" fill="var(--polish)"/><path d="M22 138c0-6 4-10 10-10v74c-6 0-10-4-10-10z" fill="#fff" opacity=".45"/></svg>
  </button>
 }
 if(kind==='tinte')return <button type="button" className="ag-object ts-tinte-object" aria-label={es?'Probar otro tono':'Try another shade'} onClick={()=>setPick(pick+1)}>
  <span className="cr-fan" aria-hidden="true">{shades.map(([color],i)=><i key={color} data-chosen={pick%shades.length===i||undefined} style={{'--i':i-2,background:color} as CSSProperties}/>)}</span>
  <span className="cr-hair" style={{filter:`hue-rotate(${shades[pick%shades.length][1]}deg)`}}>{img}</span>
 </button>
 return <button type="button" className={'ag-object ts-'+kind+'-object'} aria-pressed={on} aria-label={labels[kind][(es?0:2)+(on?1:0)]} onClick={toggle}>
  {kind==='rocio'&&<><i className="cr-ripple"/><span className="cr-drop">{img}</span><svg className="cr-dropper" viewBox="0 0 120 300" aria-hidden="true"><path className="cr-bulb" d="M40 92C26 70 24 4 60 4s34 66 20 88z" fill="#5b2415"/><path d="M44 30c2-10 6-16 12-18" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".5"/><rect x="28" y="90" width="64" height="40" rx="7" fill="#d9a25f"/><path d="M36 96v28M46 96v28M56 96v28M66 96v28M76 96v28M84 96v28" stroke="#a5713a" strokeWidth="2"/><path d="M46 130h28v112L64 272v22h-8v-22L46 242z" fill="#fff" opacity=".72"/><path d="M50 184h20v56l-8 26v24h-4v-24l-8-26z" fill="#e8a13c" opacity=".85"/><path d="M51 136v100" stroke="#fff" strokeWidth="4"/></svg></>}
  {kind==='mirada'&&<><svg className="cr-swipe" viewBox="0 0 500 400" preserveAspectRatio="none" aria-hidden="true"><path d="M20 330 480 250M30 260 470 170M50 190 460 90" fill="none" stroke="#b8102f" strokeWidth="92" strokeLinecap="round" strokeLinejoin="round"/></svg><span className="cr-portrait">{img}</span>
   <svg className="cr-lipstick" viewBox="0 0 120 400" aria-hidden="true"><g className="cr-bullet"><path d="M32 250V92C32 46 58 20 88 8v242z" fill="#b8102f"/><path d="M42 246V96c0-32 14-54 32-66v0c-10 14-16 34-16 64v152z" fill="#fff" opacity=".22"/></g><rect x="22" y="196" width="76" height="74" fill="#d8b25c"/><path d="M30 196h10v74H30z" fill="#fff" opacity=".5"/><path d="M8 266h104v130H8z" fill="#2c0811"/><path d="M20 266h12v130H20z" fill="#fff" opacity=".18"/></svg></>}
  {kind==='oro'&&<><span className="cr-base"><i/></span><span className="cr-lid"><span className="cr-mirror">{img}</span><i className="cr-shell"/></span></>}
  {kind==='lumen'&&<><i className="cr-block"/><span className="cr-before">{img}</span><span className="cr-after">{img}</span><i className="cr-beam"/></>}
  {kind==='blower'&&<><span className="cr-look">{img}</span><svg className="cr-air" viewBox="0 0 300 160" aria-hidden="true">{[30,80,130].map((y,i)=><path key={y} style={{'--i':i} as CSSProperties} d={`M6 ${y}q34-26 72 0t72 0 72 0 72 0`} fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round"/>)}</svg>
   <svg className="cr-dryer" viewBox="0 0 320 300" aria-hidden="true"><path d="M150 150h66l-22 138h-62z" fill="#5c0a28"/><path d="M262 54 312 30v132l-50-24z" fill="#2b0512"/><circle cx="148" cy="96" r="88" fill="#7d1138"/><path d="M148 8h96c14 0 22 8 22 20v136c0 12-8 20-22 20h-96z" fill="#7d1138"/><path d="M90 46c14-18 34-26 58-26h90" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" opacity=".45"/><circle cx="142" cy="98" r="50" fill="#ffdc3d"/><g stroke="#7d1138" strokeWidth="7" strokeLinecap="round"><path d="M112 82h60M104 98h76M112 114h60"/></g><rect x="160" y="196" width="18" height="40" rx="9" fill="#ffdc3d"/></svg></>}
  {kind==='rizos'&&<>{curls.map(i=><svg key={i} className="cr-curl" style={{'--i':i,'--d':Math.abs(i)} as CSSProperties} viewBox="0 0 60 160" aria-hidden="true"><path d={curl(6)} fill="none" stroke="#43180b" strokeWidth="12" strokeLinecap="round"/><path d={curl(6)} fill="none" stroke="#b0562a" strokeWidth="3.5" strokeLinecap="round"/></svg>)}<span className="cr-halo">{img}</span></>}
  {kind==='seda'&&<><span className="cr-frame">{img}<i className="cr-silk"/></span><i className="cr-rod"/></>}
  {kind==='geometra'&&<><span className="cr-half" data-side="a">{img}</span><span className="cr-half" data-side="b">{img}</span><span className="cr-track"><svg className="cr-scissors" viewBox="0 0 260 180" aria-hidden="true"><g className="cr-arm"><path d="M100 82 250 64c6 0 6 12 0 14L104 104z" fill="#1f0d0a"/><circle cx="48" cy="132" r="34" fill="none" stroke="#1f0d0a" strokeWidth="16"/><path d="M76 112 112 88" stroke="#1f0d0a" strokeWidth="18"/></g><g className="cr-arm low"><path d="M100 98 250 116c6 0 6-12 0-14L104 76z" fill="#5a2c22"/><circle cx="48" cy="48" r="34" fill="none" stroke="#5a2c22" strokeWidth="16"/><path d="M76 68l36 24" stroke="#5a2c22" strokeWidth="18"/></g><circle cx="116" cy="90" r="8" fill="#fff1ea"/></svg></span></>}
  {kind==='loto'&&<><span className="cr-sun">{img}</span><span className="cr-flower" aria-hidden="true">{[-4,4,-3,3,-2,2,-1,1,0].map(i=><i key={i} style={{'--i':i,'--a':Math.abs(i)} as CSSProperties}/>)}</span></>}
  {kind==='piedras'&&<><span className="cr-room">{img}</span><span className="cr-stones" aria-hidden="true">{[0,1,2,3].map(i=><i key={i} style={{'--i':i} as CSSProperties}/>)}</span></>}
  {kind==='brisa'&&<><i className="cr-ring"/><i className="cr-ring wide"/><span className="cr-lung">{img}</span><span className="cr-words"><b>{es?'Inhala':'Breathe in'}</b><b>{es?'Exhala':'Breathe out'}</b></span></>}
  {kind==='onsen'&&<>{img}<i className="cr-steam"/><i className="cr-door"/><i className="cr-door right"/></>}
  {kind==='pulso'&&<><span className="cr-class">{img}</span><span className="cr-board"><i className="cr-ball"/></span><i className="cr-pivot"/></>}
 </button>
}
