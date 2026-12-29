/*
 * Calle viva 3D (portada del Marketplace): imagen fija primero, video en bucle encima y las dos
 * pantallas con texto y enlaces reales. El buscador no depende de nada de esto.
 */
import {useEffect,useRef,useState,type PointerEvent as Press} from 'react'
import {useWebFactoryTheme} from '../theme'
import altoDia from './media/dia.webp'
import altoNoche from './media/noche.webp'
import altoParadaDia from './media/parada-dia.webp'
import altoParadaNoche from './media/parada-noche.webp'
import altoDiaVideo from './media/dia.mp4'
import altoNocheVideo from './media/noche.mp4'
import anchoDia from './media/ancho-dia.webp'
import anchoNoche from './media/ancho-noche.webp'
import anchoParadaDia from './media/ancho-parada-dia.webp'
import anchoParadaNoche from './media/ancho-parada-noche.webp'
import anchoDiaVideo from './media/ancho-dia.mp4'
import anchoNocheVideo from './media/ancho-noche.mp4'
import './calle-viva.css'

type Punto=[number,number]
type Pantalla={w:number;h:number;puntos:Punto[]}
type Luz='dia'|'noche'
type Medios=Record<Luz,{fondo:string;parada:string;video:string}>
type Forma={W:number;H:number;medios:Medios;valla:Pantalla;parada:Pantalla}
/** Esquinas exactas de cada pantalla dentro de la imagen 3D (celular y horizontal). */
const ALTO:Forma={W:393,H:1014,
 medios:{dia:{fondo:altoDia,parada:altoParadaDia,video:altoDiaVideo},noche:{fondo:altoNoche,parada:altoParadaNoche,video:altoNocheVideo}},
 valla:{w:320,h:148,puntos:[[68.03,416.26],[389.12,393.82],[389.12,544.08],[68.03,558.01]]},
 parada:{w:166,h:240,puntos:[[20.5,712.78],[186.39,711.08],[186.39,953.57],[20.5,950.03]]}}
const ANCHO:Forma={W:1440,H:780,
 medios:{dia:{fondo:anchoDia,parada:anchoParadaDia,video:anchoDiaVideo},noche:{fondo:anchoNoche,parada:anchoParadaNoche,video:anchoNocheVideo}},
 valla:{w:450,h:200,puntos:[[958.51,76.03],[1419.8,50.63],[1419.8,255.42],[958.51,270.19]]},
 parada:{w:178,h:270,puntos:[[1193.14,451.26],[1370.7,453],[1370.7,720.18],[1193.14,723.78]]}}
const GRANDE='(min-width:700px)'

/** matrix3d que lleva un rectángulo w×h a las cuatro esquinas de la pantalla 3D. */
function perspectiva(w:number,h:number,d:Punto[]){
 const A:number[][]=[],B:number[]=[]
 ;([[0,0],[w,0],[w,h],[0,h]] as Punto[]).forEach(([x,y],i)=>{const [u,v]=d[i];A.push([x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]);B.push(u,v)})
 for(let i=0;i<8;i++){
  let m=i;for(let k=i;k<8;k++)if(Math.abs(A[k][i])>Math.abs(A[m][i]))m=k
  ;[A[i],A[m]]=[A[m],A[i]];[B[i],B[m]]=[B[m],B[i]]
  for(let k=0;k<8;k++)if(k!==i){const f=A[k][i]/A[i][i];for(let j=i;j<8;j++)A[k][j]-=f*A[i][j];B[k]-=f*B[i]}
 }
 const [a,b,c,e,f,g,p,q]=B.map((v,i)=>v/A[i][i])
 return `matrix3d(${a},${e},0,${p},${b},${f},0,${q},0,0,1,0,${c},${g},0,1)`
}
const en=(p:Pantalla)=>({width:p.w,height:p.h,transform:perspectiva(p.w,p.h,p.puntos)})

/** El texto del teléfono puede venir agrandado: reduce la letra hasta que todo, botón incluido, quepa en la pantalla. */
function encajar(el:HTMLElement){
 const boton=el.querySelector('a')!,pie=parseFloat(getComputedStyle(el).paddingBottom)||0
 const sobra=()=>boton.offsetTop+boton.offsetHeight>el.clientHeight-pie+1||boton.scrollWidth>boton.clientWidth||boton.scrollHeight>boton.clientHeight
 let f=1;el.style.setProperty('--f','1')
 while(f>.5&&sobra()){f-=.03;el.style.setProperty('--f',f.toFixed(2))}
}

/** Igual para el buscador: que se lean enteros la ayuda y los dos menús. */
function encajarBuscador(){
 const form=document.querySelector<HTMLElement>('.mk-street-page:not(.mk-exploration) .mk-discovery-form');if(!form)return
 const ancho=(campo:HTMLElement,texto:string)=>{
  const c=getComputedStyle(campo),n=document.createElement('span');n.textContent=texto
  n.style.cssText=`position:absolute;visibility:hidden;white-space:nowrap;font:${c.font};letter-spacing:${c.letterSpacing}`
  form.append(n);const w=n.getBoundingClientRect().width;n.remove();return w/(campo.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight)-2)
 }
 form.style.setProperty('--s','1');form.style.setProperty('--q','1')
 const lleno=Math.max(...[...form.querySelectorAll<HTMLSelectElement>('.mk-search-integrated select')].map(x=>ancho(x,x.options[0].text)))
 const q=form.querySelector<HTMLInputElement>('input[type=search]')
 form.style.setProperty('--s',String(Math.max(.7,Math.min(1,1/lleno))));if(q)form.style.setProperty('--q',String(Math.max(.7,Math.min(1,1/ancho(q,q.placeholder)))))
}

/** Destello donde toca el dedo. */
const toque=(event:Press<HTMLElement>)=>{
 const el=event.currentTarget
 el.style.setProperty('--tx',event.nativeEvent.offsetX+'px');el.style.setProperty('--ty',event.nativeEvent.offsetY+'px')
 el.classList.remove('cv-toque');void el.offsetWidth;el.classList.add('cv-toque')
}

const LUCES=['dia','noche'] as const // la noche va encima

export default function CalleViva({es}:{es:boolean}){
 const [grande,setGrande]=useState(()=>window.matchMedia(GRANDE).matches)
 useEffect(()=>{const q=window.matchMedia(GRANDE),cambio=()=>setGrande(q.matches);q.addEventListener('change',cambio);return()=>q.removeEventListener('change',cambio)},[])
 return <Escena key={String(grande)} es={es} forma={grande?ANCHO:ALTO}/>
}

function Escena({es,forma}:{es:boolean;forma:Forma}){
 const {W,H,medios}=forma,horizontal=forma===ANCHO
 const caja=useRef<HTMLDivElement>(null)
 const {theme}=useWebFactoryTheme(),luz=theme==='dark'?'noche':'dia',antes=useRef(luz)
 const [otra,setOtra]=useState(false) // la segunda luz se prepara cuando la primera ya corre
 useEffect(()=>{
  const el=caja.current;if(!el)return
  const pantallas=[...el.querySelectorAll<HTMLElement>('.cv-pantalla')]
  const medir=()=>{
   const w=el.clientWidth,h=el.clientHeight,k=horizontal?Math.max(w/W,h/H):w/W
   el.style.setProperty('--k',String(k));el.style.setProperty('--x',w-W*k+'px');el.style.setProperty('--y',h-H*k+'px')
   pantallas.forEach(encajar);encajarBuscador()}
  // La escena no se observa a sí misma: su alto depende del encabezado, que lo cambia desde su propio aviso
  // (al volver de explorar), y Safari reporta esa cadena como error. Se siguen las causas: ventana y medidas de la página.
  let raf=0;const pronto=()=>{raf||=requestAnimationFrame(()=>{raf=0;medir()})}
  const ro=new ResizeObserver(pronto);pantallas.forEach(p=>p.querySelectorAll('h2,p,a').forEach(n=>ro.observe(n)))
  const pagina=el.closest('.mk-root'),mo=new MutationObserver(pronto);if(pagina)mo.observe(pagina,{attributes:true,attributeFilter:['style']})
  window.addEventListener('resize',pronto)
  void document.fonts?.ready.then(medir);medir()
  return()=>{ro.disconnect();mo.disconnect();window.removeEventListener('resize',pronto);cancelAnimationFrame(raf)}
 },[es,horizontal,W,H])
 // en computadora, lo que está cerca se mueve un poco con el ratón
 useEffect(()=>{
  const el=caja.current;if(!el||!horizontal||!window.matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)').matches)return
  let raf=0,x=0;const mueve=(e:globalThis.PointerEvent)=>{x=e.clientX/window.innerWidth-.5;raf||=requestAnimationFrame(()=>{raf=0;el.style.setProperty('--mx',x.toFixed(3))})}
  window.addEventListener('pointermove',mueve,{passive:true});return()=>{window.removeEventListener('pointermove',mueve);cancelAnimationFrame(raf)}
 },[horizontal])
 useEffect(()=>{
  const el=caja.current;if(!el)return
  const video=(l:string)=>el.querySelector<HTMLVideoElement>(`video[data-luz=${l}]`),v=video(luz);if(!v)return
  const cambia=antes.current!==luz,vieja=cambia?video(antes.current):null;antes.current=luz
  const quieto=window.matchMedia('(prefers-reduced-motion: reduce)')
  const ahorro=Boolean((navigator as Navigator&{connection?:{saveData?:boolean}}).connection?.saveData)
  let visible=false,buscando=false,raf=0,reloj=0,compas=0,espera=false
  const mover=()=>{raf=0;if(quieto.matches){el.style.setProperty('--p','1');return}
   const r=el.getBoundingClientRect(),alto=window.innerHeight-66,fin=r.bottom-alto
   el.style.setProperty('--p',Math.max(0,Math.min(1,1-fin/(r.height*.5))).toFixed(4))}
  const alBajar=()=>{raf||=requestAnimationFrame(mover)}
  const marcha=()=>{
   if(!visible||buscando||document.hidden||quieto.matches||ahorro){v.pause();return}
   if(espera)return
   if(!v.src)v.src=v.dataset.src!
   v.play().catch(()=>{/* ahorro de batería: se queda la imagen fija */})
  }
  const listo=()=>{v.classList.add('cv-corre');setOtra(true)}
  if(cambia){
   // los carros y la gente van por el mismo punto en los dos videos: solo cambia la luz
   if(vieja&&!vieja.paused&&v.readyState>0){
    espera=true;vieja.pause()
    const juntos=()=>{if(!espera)return;espera=false;void vieja.play().catch(()=>{});marcha()
     // acelera o frena la luz que se va hasta que los carros coincidan
     compas=window.setInterval(()=>{let d=v.currentTime-vieja.currentTime;if(Math.abs(d)>4)d-=Math.sign(d)*8;vieja.playbackRate=Math.max(.4,Math.min(2.5,1+d*6))},60)}
    v.addEventListener('seeked',juntos,{once:true});window.setTimeout(juntos,500);v.currentTime=vieja.currentTime
   }
   el.classList.remove('cv-cambio');void el.offsetWidth;el.classList.add('cv-cambio')
   reloj=window.setTimeout(()=>{clearInterval(compas);if(vieja){vieja.pause();vieja.playbackRate=1}el.classList.remove('cv-cambio')},quieto.matches?0:2800)
  }
  const buscador=(event:FocusEvent)=>{
   const dentro=event.type==='focusin'&&Boolean((event.target as Element).matches?.('.mk-discovery-form :is(input,select)'))
   if(dentro===buscando)return
   buscando=dentro;el.classList.toggle('cv-pausa',dentro);marcha()
  }
  const ver=new IntersectionObserver(([e])=>{visible=e.isIntersecting;marcha()})
  const encender=new IntersectionObserver(rows=>rows.forEach(e=>{if(e.isIntersecting){e.target.classList.add('cv-on');encender.unobserve(e.target)}}),{threshold:.45})
  ver.observe(el);el.querySelectorAll('.cv-pantalla').forEach(p=>encender.observe(p));mover()
  if(!v.paused)listo()
  v.addEventListener('playing',listo);document.addEventListener('focusin',buscador);document.addEventListener('focusout',buscador)
  document.addEventListener('visibilitychange',marcha);quieto.addEventListener('change',marcha);window.addEventListener('scroll',alBajar,{passive:true});window.addEventListener('resize',alBajar)
  return()=>{espera=false;clearTimeout(reloj);clearInterval(compas);if(vieja){vieja.pause();vieja.playbackRate=1}ver.disconnect();encender.disconnect();cancelAnimationFrame(raf)
   v.removeEventListener('playing',listo);document.removeEventListener('focusin',buscador);document.removeEventListener('focusout',buscador)
   document.removeEventListener('visibilitychange',marcha);quieto.removeEventListener('change',marcha);window.removeEventListener('scroll',alBajar);window.removeEventListener('resize',alBajar)}
 },[luz])
 // deja lista la otra luz para que el cambio no espere por la red
 useEffect(()=>{
  if(!otra)return
  const ahorro=(navigator as Navigator&{connection?:{saveData?:boolean}}).connection?.saveData
  const t=window.setTimeout(()=>{const v=caja.current?.querySelector<HTMLVideoElement>('video:not([src])');if(v&&!ahorro){v.preload='auto';v.src=v.dataset.src!;v.load()}},2500)
  return()=>clearTimeout(t)
 },[otra])
 const hay=(l:string)=>l===luz||otra
 const ondas=<span className="cv-ondas" aria-hidden="true"><i/><i/></span>
 return <div className={`cv ${horizontal?'cv--ancho':'cv--alto'}`} ref={caja} data-luz={luz}>
  <div className="cv-escena" style={{width:W,height:H}}>
   <div className="cv-fondo" aria-hidden="true">{LUCES.map(l=><div key={l} className={'cv-luz cv-'+l}>
    {hay(l)&&<img src={medios[l].fondo} alt="" width={W} height={H} decoding="async" fetchPriority={l===luz?'high':'low'}/>}<video data-luz={l} data-src={medios[l].video} muted loop playsInline preload="none" tabIndex={-1} width={W} height={H}/></div>)}
    <span className="cv-ocaso"/></div>
   <section className="cv-pantalla cv-valla" style={en(forma.valla)} aria-labelledby="mk-business-title">{ondas}
    <h2 id="mk-business-title">{es?'¿Tienes un negocio?':'Have a business?'}</h2>
    <p>{es?'Elige una plantilla y personaliza la página de tu negocio con Factory AI.':'Choose a template and customize your business website with Factory AI.'}</p>
    <a href="/crear" onPointerDown={toque}>{es?'Crear mi página web':'Create my website'}<b aria-hidden="true">→</b></a>
   </section>
   <div className="cv-cerca">{LUCES.map(l=>hay(l)&&<img key={l} className={'cv-luz cv-'+l} src={medios[l].parada} alt="" width={W} height={H} decoding="async"/>)}
    <section className="cv-pantalla cv-parada" style={en(forma.parada)} aria-labelledby="mk-advertisers">{ondas}
     <h2 id="mk-advertisers">{es?'Publicidad para marcas externas':'Advertising for external brands'}</h2>
     <p>{es?'Regístrate en el Marketplace para crear anuncios patrocinados desde tu perfil.':'Register on the Marketplace to create sponsored ads from your profile.'}</p>
     <a href="/cuenta?modo=crear#publicidad" onPointerDown={toque}>{es?'Crear un anuncio patrocinado':'Create a sponsored ad'}</a>
    </section></div>
   <span className="cv-velo" aria-hidden="true"/>
  </div>
 </div>
}
