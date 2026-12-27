import MarketplaceActionLabel from './MarketplaceActionLabel'
import {businessLink} from './consumer-navigation'
import {Bookmark,ImageOff} from 'lucide-react'
import {businessName,catalogItemUrl,type DirectoryBusiness} from './marketplace-api'
import {useState} from 'react'
export default function MarketplaceBusinessCard({business,lang,matches=[]}:{matches?:DirectoryBusiness["services"];business:DirectoryBusiness;lang:'es'|'en'}){
 const es=lang==='es',name=businessName(business,lang),[failed,setFailed]=useState(false)
 const image=business.heroUrl||business.services.find(i=>i.imageUrl)?.imageUrl||business.logoUrl
 return <article className="mk-business-card">
  <div className="mk-business-image">{image&&!failed?<img src={image} alt="" loading="lazy" width={560} height={350} onError={()=>setFailed(true)}/>:<div className="mk-image-empty"><ImageOff size={28}/><span>{es?'Sin fotografía publicada':'No published photo'}</span></div>}</div>
  <a className="mk-save-business" href={'/cuenta?accion=guardar&negocio='+encodeURIComponent(business.slug)} aria-label={(es?'Guardar ':'Save ')+name}><Bookmark size={17}/><small>{es?'Guardar':'Save'}</small></a>
  <div className="mk-business-info"><h3><a href={businessLink('/negocios/'+business.slug)}>{name}</a></h3><p>{business.categoryLabel}{business.municipalities.length>0&&(es?' · Ubicado en ':' · Located in ')+business.municipalities.join(', ')}</p>{!!business.serviceMunicipalities?.length&&<p>{es?'Atiende en ':'Serves '}{business.internationalService?(es?'todo el mundo':'worldwide'):business.serviceMunicipalities.length===78?'Puerto Rico':business.serviceMunicipalities.join(', ')}</p>}<a className="mk-view-business" href={businessLink('/negocios/'+business.slug)}><MarketplaceActionLabel text={es?'Ver servicios':'View services'}/></a></div>
 {matches.length > 0 && <ul className="mk-item-results">{matches.map(item =>
    <li key={item.id}><a href={businessLink(catalogItemUrl(business.slug,item.id))}>
      <strong>{(es ? item.nameEs : item.nameEn) || item.name}</strong>
      {item.price !== null && <span>{new Intl.NumberFormat(es?'es-PR':'en-US',{style:'currency',currency:'USD'}).format(item.price)}</span>}
      <MarketplaceActionLabel text={item.requiresAppointment ? (es?'Reservar':'Book') : item.type==='product'?(es?'Comprar':'Buy'):(es?'Ver servicio':'View service')}/>
    </a></li>
  )}</ul>}
 </article>
}
