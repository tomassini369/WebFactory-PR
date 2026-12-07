export const profileViews=['mensajes','resenas','inicio','me-gusta','favoritos','siguiendo','perfil','publicidad'] as const
const profileSections = new Set<string>(profileViews)

export function consumerSection(page:URL){
 const section=page.pathname.replace(/\/$/,'')==='/cuenta'
  ? page.hash.slice(1)||'inicio'
  : page.searchParams.get('desdePerfil')
 return section && profileSections.has(section) ? section : null
}

export function businessLink(href:string,page=new URL(window.location.href)){
 const section=consumerSection(page)
 if(!URL.canParse(href,page))return href
 const target=new URL(href,page)
 if(target.origin!==page.origin || !/^\/(negocios|sites)\/[^/]+\/?$/.test(target.pathname))return href
 if(section)target.searchParams.set('desdePerfil',section)
 else target.searchParams.set('desde','marketplace')
 return target.pathname+target.search+target.hash
}
