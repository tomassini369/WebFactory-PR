import type {MouseEvent,Ref} from 'react'
import {Compass,Home,Store,Tag,UserRound} from 'lucide-react'
import './marketplace-bottom-nav.css'

type Place='home'|'explore'|'offers'|'businesses'|'account'
/** The phone bar. `base` is "/" when the page is not the Marketplace itself. */
export default function MarketplaceBottomNav({es,signedIn,current,base='',onHome,navRef}:{es:boolean;signedIn:boolean;current?:Place;base?:string;onHome?:(event:MouseEvent<HTMLAnchorElement>)=>void;navRef?:Ref<HTMLElement>}){
 const at=(place:Place)=>current===place?'page' as const:undefined
 return <nav ref={navRef} className="mk-bottom-nav" data-items={signedIn?5:4} aria-label={es?'Navegación móvil':'Mobile navigation'}>
  <a href={base||'#marketplace-content'} onClick={onHome} aria-current={at('home')}><Home size={21} aria-hidden="true"/>{es?'Inicio':'Home'}</a>
  <a href={base+'#explorar'} aria-current={at('explore')}><Compass size={21} aria-hidden="true"/>{es?'Explorar':'Explore'}</a>
  <a href={base+'#feed-ofertas'} aria-current={at('offers')}><Tag size={21} aria-hidden="true"/>{es?'Ofertas':'Offers'}</a>
  <a href={base+'#feed-negocios'} aria-current={at('businesses')}><Store size={21} aria-hidden="true"/>{es?'Negocios':'Businesses'}</a>
  {signedIn&&<a href="/cuenta#mi-perfil" aria-current={at('account')}><UserRound size={21} aria-hidden="true"/>{es?'Cuenta':'Account'}</a>}
 </nav>
}
