import {createContext,useContext} from 'react'
import './restaurant-motion.css'
import plate from './assets/restaurant-preview/plate.webp'
import stick from './assets/restaurant-preview/stick.webp'
import pizza from './assets/restaurant-preview/pizza.webp'
import sushi from './assets/restaurant-preview/sushi.webp'
import burger from './assets/restaurant-preview/burger.webp'

// Visual layers adapted from Restaurant Landing Page, Section1. Only the
// isolated optimized images are referenced. No scripts from the ZIP are run.
const originals={plate,stick,pizza,sushi,burger}
export const slots=['plate','stick','pizza','sushi','burger'] as const
type Slot=typeof slots[number]
export type Layers=Partial<Record<Slot,string>>
export const MotionContext=createContext<Layers|null>(null)
export const names={plate:['Bandeja','Tray'],stick:['Palillos','Chopsticks'],pizza:['Plato izquierdo','Left dish'],sushi:['Plato central','Center dish'],burger:['Plato derecho','Right dish']}
export function MotionControls({es,photos,layers,update,disabled}:{
 es:boolean;photos:Array<{url:string;file:File}>;layers:Layers|null;update:(next:Layers|null)=>void;disabled:boolean
}){
 return <div className="factory-attachments wf-motion-controls">
  <button type="button" disabled={disabled} aria-pressed={!!layers} onClick={()=>update(layers?null:{})}>
   {layers?(es?'Volver a la portada normal':'Restore standard cover'):(es?'Probar portada animada de restaurante':'Try animated restaurant cover')}
  </button>
  {layers&&<>
   <small>{es?'Se guardará al crear tu página. Elige fotos de tus platos, una bandeja y utensilios. Los espacios sin foto usan la muestra.':'Saved when you create your site. Choose photos of your dishes, a tray and utensils. Empty slots show sample images.'}</small>
   {slots.map(slot=><label key={slot}>{names[slot][es?0:1]}
    <select value={layers[slot]||''} disabled={disabled} onChange={e=>update({...layers,[slot]:e.target.value})}>
     <option value="">{es?'Muestra':'Sample'}</option>
     {photos.map((a,i)=><option key={a.url} value={a.url}>{i+1}. {a.file.name}</option>)}
    </select>
   </label>)}
  </>}
 </div>
}
export function useRestaurantMotion(){return useContext(MotionContext)}
export function RestaurantMotion({layers}:{layers:Layers}){
 const src=(slot:Slot)=>layers[slot]||originals[slot]
 return <div className="wf-food-scene" aria-hidden="true">
  <img className="wf-food-stick" src={src('stick')} alt=""/>
  <div className="wf-food-plate">
   <img className="wf-food-tray" src={src('plate')} alt=""/>
   <div className="wf-food-row">{(['pizza','sushi','burger'] as const).map(slot=>
    <img className={'wf-food-'+slot} key={slot+src(slot)} src={src(slot)} alt=""/>
   )}</div>
  </div>
 </div>
}
