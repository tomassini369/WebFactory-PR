import {ArrowRight,Car,HeartPulse,PawPrint,Scissors,ShoppingBag,Sparkles,Utensils,Wrench} from 'lucide-react'
import CalleFranja from './calle-boricua/CalleFranja'
import {marketplaceCategories} from './marketplace-model'

const look={barberias:[Scissors,'#d8374a'],belleza:[Sparkles,'#e0679a'],comida:[Utensils,'#f0a51e'],tiendas:[ShoppingBag,'#1f9d8b'],bienestar:[HeartPulse,'#2f6fdc'],servicios:[Wrench,'#ee7637'],talleres:[Car,'#1b4fa8'],mascotas:[PawPrint,'#168a72']} as const
const short={es:{belleza:'Belleza',bienestar:'Bienestar'},en:{belleza:'Beauty',bienestar:'Wellness'}} as const

/** Below the results: every category as a storefront of the street, and the invitation for owners. */
export function ExploreExtras({es,selected,onCategory}:{es:boolean;selected:string;onCategory:(id:string)=>void}){
 const lang=es?'es':'en'
 return <div className="mk-extras">
  <section aria-labelledby="mk-vitrinas"><h2 id="mk-vitrinas">{es?'Busca por categoría':'Browse by category'}</h2>
   <div className="mk-vitrinas">{marketplaceCategories.map(c=>{const [Icon,color]=look[c.id],on=selected===c.id
    return <button key={c.id} type="button" aria-pressed={on} style={{'--toldo':color} as React.CSSProperties} onClick={()=>onCategory(on?'':c.id)}><Icon size={23} aria-hidden="true"/>{(short[lang] as Record<string,string>)[c.id]||c[lang]}</button>})}</div></section>
  <section className="mk-extras-crear" aria-labelledby="mk-extras-crear"><h2 id="mk-extras-crear">{es?'¿Tienes un negocio?':'Have a business?'}</h2><p>{es?'Elige una plantilla y personaliza la página de tu negocio con Factory AI.':'Choose a template and customize your business website with Factory AI.'}</p><a href="/crear">{es?'Crear mi página web':'Create my website'}<ArrowRight size={19} aria-hidden="true"/></a></section>
 </div>
}

/** Last stop of each feed, also shown alone when nothing matches. */
export function FeedEnd({es,offers,empty,filtered,onClear}:{es:boolean;offers:boolean;empty:boolean;filtered:boolean;onClear:()=>void}){
 const [title,text]=filtered
  ?empty?[es?'No hay nada con esos filtros':'Nothing matches those filters',es?'Prueba otra búsqueda o quita los filtros.':'Try another search or clear the filters.']
   :[es?'Eso es todo con estos filtros':'That’s all with these filters',es?'Quítalos para seguir viendo más.':'Clear them to keep browsing.']
  :empty?[offers?(es?'Aún no hay ofertas activas':'No active offers yet'):(es?'Aún no hay negocios publicados':'No published businesses yet'),es?'Vuelve pronto.':'Check back soon.']
   :[offers?(es?'Ya viste todas las ofertas':'You’ve seen every offer'):(es?'Ya viste todos los negocios':'You’ve seen every business'),offers?(es?'Conoce los negocios de aquí.':'Meet the local businesses.'):(es?'Mira las ofertas de hoy.':'See today’s offers.')]
 return <section className="mk-feed-end" data-empty={empty||undefined}><CalleFranja className="cf--alta"/><div><h2>{title}</h2><p role={empty?'status':undefined}>{text}</p>
  {filtered?<button type="button" onClick={onClear}>{es?'Quitar filtros':'Clear filters'}</button>:<a href={offers?'#feed-negocios':'#feed-ofertas'}>{offers?(es?'Ver negocios':'See businesses'):(es?'Ver ofertas':'See offers')}</a>}</div></section>
}
