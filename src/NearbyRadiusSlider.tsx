import {ALL_PUERTO_RICO,nearbyRadii} from '../shared/marketplace-nearby.mjs'
export function NearbyRadiusSlider({radius,onChange,lang,compact=false}:{radius:number;onChange:(radius:number)=>void;lang:'es'|'en';compact?:boolean}){
 const es=lang==='es',index=Math.max(0,nearbyRadii.indexOf(radius)),label=radius===ALL_PUERTO_RICO?(es?'Todo Puerto Rico':'All Puerto Rico'):radius+' mi'
 return <label className={'wf-radius-slider'+(compact?' wf-radius-compact':'')}>
  <span className="wf-radius-caption"><span>1 mi</span><output>{label}</output><span>{es?'Toda la isla':'Entire island'}</span></span>
  <input className="wf-map-radius" type="range" min={0} max={nearbyRadii.length-1} step={1} value={index} aria-label={es?'Radio de búsqueda en millas':'Search radius in miles'} aria-valuetext={label} onChange={e=>onChange(nearbyRadii[Number(e.target.value)])}/>
 </label>
}
