import {useId,useRef,useState} from 'react'
import {ChevronRight,MapPin,Navigation,X} from 'lucide-react'
import {navigationDestinations,type MapPoint} from '../shared/navigation-destinations.mjs'
import googleMapsIcon from './assets/navigation/google-maps.webp'
import wazeIcon from './assets/navigation/waze.png'
import appleMapsIcon from './assets/navigation/apple-maps.png'
import './directions-sheet.css'

type Destination={id?:string;name:string;address?:string;point?:MapPoint|null;mapsUrl?:string}
type Props={locations?:Destination[];lang:'es'|'en';name:string;address?:string;point?:MapPoint|null;mapsUrl?:string;image?:string;sponsored?:boolean;onNavigate?:(locationId?:string)=>void;className?:string}
const providers={google:{label:'Google Maps',icon:googleMapsIcon,width:256,height:256},waze:{label:'Waze',icon:wazeIcon,width:810,height:810},apple:{label:'Apple Maps',icon:appleMapsIcon,width:421,height:237}}
export default function DirectionsSheet({lang,name,address,point,mapsUrl,image,sponsored,onNavigate,className,locations}:Props){
 const es=lang==='es',dialog=useRef<HTMLDialogElement>(null),heading=useRef<HTMLHeadingElement>(null),title=useId()
 const [branch,setBranch]=useState('')
 const available=(locations?.length?locations:[{name,address,point,mapsUrl}]).filter(location=>navigationDestinations(location).length)
 const selected=available.length===1?available[0]:branch!==''?available[Number(branch)]:undefined
 const links=selected?navigationDestinations(selected):[]
 if(!available.length)return null
 return <>
  <button type="button" className={className||'wf-directions-trigger'} onClick={()=>{setBranch("");dialog.current?.showModal();heading.current?.focus({preventScroll:true})}}><Navigation size={16} aria-hidden="true"/>{es?'Cómo llegar':'Directions'}</button>
  <dialog ref={dialog} className="wf-directions-sheet" aria-labelledby={title} onClick={e=>{if(e.target===e.currentTarget){const rect=e.currentTarget.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)e.currentTarget.close()}}}>
   <div className="wf-sheet-handle" aria-hidden="true"/>
   <div className="wf-sheet-heading"><h2 id={title} ref={heading} tabIndex={-1}>{es?'Cómo llegar':'Directions'}</h2><button type="button" onClick={()=>dialog.current?.close()} aria-label={es?'Cerrar':'Close'}><X/></button></div>
   <div className="wf-sheet-destination" data-sponsored={sponsored||undefined}>{image&&<img src={image} alt=""/>}<div>{sponsored&&<span className="wf-sponsored-label">{es?'Patrocinado':'Sponsored'}</span>}<strong>{name}</strong>{selected?.name&&selected.name!==name&&<small>{selected.name}</small>}{selected?.address&&<small><MapPin size={15}/>{selected.address}</small>}</div></div>
   {available.length>1&&<label className="wf-sheet-branch">{es?"Selecciona la sucursal":"Choose a location"}<select value={branch} onChange={event=>setBranch(event.target.value)}><option value="">{es?"Selecciona":"Choose"}</option>{available.map((location,index)=><option key={location.id||index} value={index}>{location.name}{location.address?" · "+location.address:""}</option>)}</select></label>}
   <div className="wf-sheet-providers">{(Object.keys(providers) as (keyof typeof providers)[]).map(provider=>{const {label,icon,width,height}=providers[provider],link=links.find(item=>item.provider===provider)
    const content=<><span className={'wf-provider-icon wf-provider-'+provider}><img src={icon} alt="" width={width} height={height} loading="lazy" decoding="async"/></span><strong>{label}</strong><ChevronRight size={20} aria-hidden="true"/></>
    return link?<a key={provider} href={link.url} target="_blank" rel="noopener noreferrer" onClick={()=>{onNavigate?.(selected?.id);dialog.current?.close()}}>{content}</a>:<span key={provider} className="wf-provider-unavailable" aria-disabled="true">{content}</span>
   })}</div>
   {selected&&links.length===1&&<p>{es?'Waze y Apple Maps se habilitan cuando el negocio publica un punto exacto.':'Waze and Apple Maps become available when the business publishes an exact pin.'}</p>}
  </dialog>
 </>
}
