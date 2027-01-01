import {ArrowRight} from 'lucide-react'
import CalleFranja from './calle-boricua/CalleFranja'

/** Below the results: the invitation for owners. */
export function ExploreExtras({es}:{es:boolean}){
 return <section className="mk-extras-crear" aria-labelledby="mk-extras-crear"><h2 id="mk-extras-crear">{es?'¿Tienes un negocio?':'Have a business?'}</h2><p>{es?'Elige una plantilla y personaliza la página de tu negocio con Factory AI.':'Choose a template and customize your business website with Factory AI.'}</p><a href="/crear">{es?'Crear mi página web':'Create my website'}<ArrowRight size={19} aria-hidden="true"/></a></section>
}

/** The feed of followed businesses: its last stop, and what to do when it has nothing to show. */
export function FollowingEnd({es,state,filtered,onClear}:{es:boolean;state:'signed-out'|'unavailable'|'none'|'empty'|'end';filtered:boolean;onClear:()=>void}){
 const account=state==='signed-out'||state==='unavailable',clear=filtered&&(state==='empty'||state==='end')
 const [title,text]=state==='signed-out'?[es?'Sigue a tus negocios favoritos':'Follow your favorite businesses',es?'Entra a tu cuenta y verás aquí sus ofertas y servicios.':'Sign in to see their offers and services here.']
  :state==='unavailable'?[es?'Abre tu cuenta primero':'Open your account first',es?'No pudimos ver a quién sigues. Revisa si tu cuenta necesita algo.':'We could not see who you follow. Check if your account needs something.']
  :state==='none'?[es?'Aún no sigues negocios':'You don’t follow any businesses yet',es?'Toca Seguir en un negocio y sus publicaciones saldrán aquí.':'Tap Follow on a business and its posts will show up here.']
  :clear?state==='empty'?[es?'No hay nada con esos filtros':'Nothing matches those filters',es?'Prueba otra búsqueda o quita los filtros.':'Try another search or clear the filters.']
   :[es?'Eso es todo con estos filtros':'That’s all with these filters',es?'Quítalos para seguir viendo más.':'Clear them to keep browsing.']
  :state==='empty'?[es?'No hay nada por ahora':'Nothing for now',es?'Los negocios que sigues no están publicados en este momento.':'The businesses you follow are not published right now.']
  :[es?'Estás al día':'You’re all caught up',es?'Ya viste todo de los negocios que sigues.':'You’ve seen everything from the businesses you follow.']
 return <section className="mk-feed-end" data-empty={state!=='end'||undefined}><CalleFranja className="cf--alta"/><div><h2>{title}</h2><p role={state==='end'?undefined:'status'}>{text}</p>
  {clear?<button type="button" onClick={onClear}>{es?'Quitar filtros':'Clear filters'}</button>:<a href={account?'/cuenta#siguiendo':'#feed-negocios'}>{state==='signed-out'?(es?'Iniciar sesión':'Sign in'):account?(es?'Ir a mi cuenta':'Go to my account'):state==='none'?(es?'Ver negocios':'See businesses'):(es?'Descubrir más negocios':'Discover more businesses')}</a>}</div></section>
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
