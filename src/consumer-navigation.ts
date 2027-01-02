export const profileViews=['mi-perfil','mensajes','resenas','inicio','explorar','explorar-ofertas','explorar-negocios','me-gusta','favoritos','siguiendo','perfil','publicidad','actividad','citas','pedidos','puntos'] as const
const profileSections = new Set<string>(profileViews)

export function consumerSection(page:URL){
 const section=page.pathname.replace(/\/$/,'')==='/cuenta'
  ? page.hash.slice(1).split('/')[0]||'inicio'
  : page.searchParams.get('desdePerfil')
 return section && profileSections.has(section) ? section : null
}

export function businessLink(href:string,page=new URL(window.location.href),promotion?:string){
 const section=consumerSection(page)
 if(!URL.canParse(href,page))return href
 const target=new URL(href,page)
 if(target.origin!==page.origin || !/^\/(negocios|sites)\/[^/]+\/?$/.test(target.pathname))return href
 if(['q','municipio','categoria','item','min','max','date'].some(key=>page.searchParams.has(key))&&['/','/cuenta'].includes(page.pathname))target.searchParams.set('wfSource','search')
 if(promotion)target.searchParams.set('wfPromo',promotion)
 if(section)target.searchParams.set('desdePerfil',section)
 else target.searchParams.set('desde','marketplace')
 return target.pathname+target.search+target.hash
}
