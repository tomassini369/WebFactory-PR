import {Car,HeartPulse,PawPrint,Scissors,ShoppingBag,Sparkles,Utensils,Wrench} from 'lucide-react'
import type {CSSProperties} from 'react'
import {marketplaceCategories} from './marketplace-model'
import './category-street.css'

const look={barberias:[Scissors,'#d8374a'],belleza:[Sparkles,'#e0679a'],comida:[Utensils,'#f0a51e'],tiendas:[ShoppingBag,'#1f9d8b'],bienestar:[HeartPulse,'#2f6fdc'],servicios:[Wrench,'#ee7637'],talleres:[Car,'#1b4fa8'],mascotas:[PawPrint,'#168a72']} as const
const short={es:{belleza:'Belleza',bienestar:'Bienestar'},en:{barberias:'Barbers',belleza:'Beauty',bienestar:'Wellness'}} as const

/** Every category as a storefront of the street. Pressing the chosen one again shows them all. */
export default function CategoryStreet({es,selected,onCategory}:{es:boolean;selected:string;onCategory:(id:string)=>void}){
 const lang=es?'es':'en'
 return <div className="mk-vitrinas" role="group" aria-label={es?'Categoría':'Category'}>{marketplaceCategories.map((c,i)=>{const [Icon,color]=look[c.id],on=selected===c.id
  return <button key={c.id} type="button" data-category={c.id} aria-pressed={on} style={{'--toldo':color,'--i':i} as CSSProperties} onClick={()=>onCategory(on?'':c.id)}><Icon size={23} aria-hidden="true"/>{(short[lang] as Record<string,string>)[c.id]||c[lang]}</button>})}</div>
}
