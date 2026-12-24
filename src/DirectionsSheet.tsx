import {useId,useRef,useState} from 'react'
import {ChevronRight,MapPin,Navigation,X,Map as MapIcon,MessageCircle} from 'lucide-react'
import {navigationDestinations,type MapPoint} from '../shared/navigation-destinations.mjs'
import './directions-sheet.css'

type Destination={id?:string;name:string;address?:string;point?:MapPoint|null;mapsUrl?:string}
type Props={locations?:Destination[];lang:'es'|'en';name:string;address?:string;point?:MapPoint|null;mapsUrl?:string;image?:string;sponsored?:boolean;onNavigate?:(locationId?:string)=>void;className?:string}
const providers={google:{label:'Google Maps',Icon:MapPin},waze:{label:'Waze',Icon:MessageCircle},apple:{label:'Apple Maps',Icon:MapIcon}}
export default function DirectionsSheet({lang,name,address,point,mapsUrl,image,sponsored,onNavigate,className,locations}:Props){
 const es=lang==='es',dialog=useRef<HTMLDialogElement>(null),title=useId()
 const [branch,setBranch]=useState('')
 const available=(locations?.length?locations:[{name,address,point,mapsUrl}]).filter(location=>navigationDestinations(location).length)
 const selected=available.length===1?available[0]:branch!==''?available[Number(branch)]:undefined
 const links=selected?navigationDestinations(selected):[]
 if(!available.length)return null
 return <>
  <button type="button" className={className||'wf-directions-trigger'} onClick={()=>{setBranch("");dialog.current?.showModal()}}><Navigation size={16} aria-hidden="true"/>{es?'Cómo llegar':'Directions'}</button>
  <dialog ref={dialog} className="wf-directions-sheet" aria-labelledby={title} onClick={e=>{if(e.target===e.currentTarget){const rect=e.currentTarget.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)e.currentTarget.close()}}}>
   <div className="wf-sheet-handle" aria-hidden="true"/>
   <div className="wf-sheet-heading"><h2 id={title}>{es?'Cómo llegar':'Directions'}</h2><button type="button" autoFocus onClick={()=>dialog.current?.close()} aria-label={es?'Cerrar':'Close'}><X/></button></div>
   <div className="wf-sheet-destination" data-sponsored={sponsored||undefined}>{image&&<img src={image} alt=""/>}<div>{sponsored&&<span className="wf-sponsored-label">{es?'Patrocinado':'Sponsored'}</span>}<strong>{name}</strong>{selected?.address&&<small><MapPin size={15}/>{selected.address}</small>}</div></div>
   {available.length>1&&<label className="wf-sheet-branch">{es?"Selecciona la sucursal":"Choose a location"}<select value={branch} onChange={event=>setBranch(event.target.value)}><option value="">{es?"Selecciona":"Choose"}</option>{available.map((location,index)=><option key={location.id||index} value={index}>{location.name}{location.address?" · "+location.address:""}</option>)}</select></label>}
   <div className="wf-sheet-providers">{links.map(({provider,url})=>{const {label,Icon}=providers[provider];return <a key={provider} href={url} target="_blank" rel="noopener noreferrer" onClick={()=>{onNavigate?.(selected?.id);dialog.current?.close()}}><span className={'wf-provider-icon wf-provider-'+provider}><Icon size={23} aria-hidden="true"/></span><strong>{label}</strong><ChevronRight size={20} aria-hidden="true"/></a>})}</div>
   {links.length===1&&<p>{es?'Esta ubicación aún no tiene un punto publicado.':'This location does not yet have a published pin.'}</p>}
  </dialog>
 </>
}
