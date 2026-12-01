import type {FormEvent,Ref} from 'react'
import {MapPin,Search} from 'lucide-react'
import {municipalities,type MarketplaceFilters} from './marketplace-model'

type Props={es:boolean;draft:MarketplaceFilters;setDraft:(value:MarketplaceFilters)=>void;submit:(event:FormEvent)=>void;queryInput?:Ref<HTMLInputElement>}
export default function MarketplaceSearch({es,draft,setDraft,submit,queryInput}:Props){
 return <form className="mk-search" role="search" onSubmit={submit}>
     <label className="mk-query-field"><span className="mk-sr-only">{es?'¿Qué estás buscando?':'What are you looking for?'}</span><Search aria-hidden="true" size={20}/><input type="search" ref={queryInput} name="q" maxLength={120} autoComplete="off" placeholder={es?'Buscar negocios, servicios o productos…':'Search businesses, services or products…'} value={draft.q} onChange={e=>setDraft({...draft,q:e.target.value})}/></label>
     <label className="mk-municipality"><span className="mk-sr-only">{es?'Municipio':'Municipality'}</span><MapPin aria-hidden="true" size={18}/><select name="municipio" value={draft.municipio} onChange={e=>setDraft({...draft,municipio:e.target.value})}><option value="">{es?'Todo Puerto Rico':'All Puerto Rico'}</option>{municipalities.map(m=><option key={m}>{m}</option>)}</select></label>
     <button className="mk-search-button" type="submit" aria-label={es?'Buscar':'Search'}><Search size={23} aria-hidden="true"/></button>
    </form>
}
