// WebFactory public entry points. Tenant metadata remains server-owned.
export function publicPageMetadata(pathname:string,lang:'es'|'en'){
 const builder=/^\/builder\/?$/.test(pathname)
 const creating=builder||/^\/crear\/?$/.test(pathname)
 if(pathname!=='/'&&!creating)return null
 const es=lang==='es'
 const title=builder?'WebFactory PR | WebFactory Builder':creating?(es?'WebFactory PR | Plataforma de comercio y reservas':'WebFactory PR | Commerce and booking platform'):es?'WebFactory PR | Descubre negocios en Puerto Rico':'WebFactory PR | Discover local Puerto Rico'
 const description=creating?(es?'Personaliza una plantilla para tu negocio. Si quieres, revisa y aplica una propuesta de Factory AI con diseño, contenido bilingüe, catálogo y equipo.':'Customize a template for your business website. If you like, review and apply a Factory AI proposal for your design, bilingual content, catalog and team.'):(es?'Descubre negocios, servicios y productos publicados en Puerto Rico con el Marketplace de WebFactory PR.':'Discover published Puerto Rico businesses, services and products in the WebFactory PR Marketplace.')
 const url='https://webfactorypr.com'+(builder?'/builder':creating?'/crear':'/')
 return {title,description,url,locale:es?'es_PR':'en_US'}
}
export function updatePublicPageMetadata(pathname:string,lang:'es'|'en'){
 const metadata=publicPageMetadata(pathname,lang)
 if(!metadata)return
 const {title,description,url,locale}=metadata
 document.title=title
 const values:Record<string,string>={'meta[name="description"]':description,'meta[property="og:title"]':title,'meta[property="og:description"]':description,'meta[property="og:url"]':url,'meta[property="og:locale"]':locale,'meta[name="twitter:title"]':title,'meta[name="twitter:description"]':description}
 for(const [selector,value]of Object.entries(values))document.querySelector(selector)?.setAttribute('content',value)
 document.querySelector('link[rel="canonical"]')?.setAttribute('href',url)
}
