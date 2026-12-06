import type {FormEvent,Ref} from 'react'
import {MapPin,Search} from 'lucide-react'
import {marketplaceCategories,municipalities,type MarketplaceFilters} from './marketplace-model'

type Props={es:boolean;draft:MarketplaceFilters;setDraft:(value:MarketplaceFilters)=>void;applyFilters:(value:MarketplaceFilters)=>void;submit:(event:FormEvent)=>void;queryInput?:Ref<HTMLInputElement>}
export default function MarketplaceSearch({es,draft,setDraft,applyFilters,submit,queryInput}:Props){
 return <form className="mk-discovery-form" role="search" onSubmit={submit}>
    <div className="mk-search">
     <label className="mk-search-category">
       <span className="mk-sr-only">{es?'Categoría':'Category'}</span>
       <select id="mk-categories-title" name="categoria" value={draft.categoria}
         onChange={event=>applyFilters({...draft,categoria:event.target.value})}>
         <option value="">{es?'Categorías':'Categories'}</option>
         {marketplaceCategories.map(category=><option key={category.id} value={category.id}>{category[es?'es':'en']}</option>)}
       </select>
     </label>
     <label className="mk-query-field"><span className="mk-sr-only">{es?'¿Qué estás buscando?':'What are you looking for?'}</span><input type="search" ref={queryInput} name="q" maxLength={120} autoComplete="off" placeholder={es?'Palabra clave':'Keyword'} value={draft.q} onChange={e=>setDraft({...draft,q:e.target.value})}/></label>
     <button className="mk-search-button" type="submit" aria-label={es?'Buscar':'Search'}><Search size={23} aria-hidden="true"/></button>
    </div>
     <label className="mk-municipality"><span className="mk-sr-only">{es?'Municipio':'Municipality'}</span><MapPin aria-hidden="true" size={18}/><select name="municipio" value={draft.municipio} onChange={e=>applyFilters({...draft,municipio:e.target.value})}><option value="">{es?'Todo Puerto Rico':'All Puerto Rico'}</option>{municipalities.map(m=><option key={m}>{m}</option>)}</select></label>
    </form>
}
