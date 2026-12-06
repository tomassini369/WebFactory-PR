import {getClientSite,getClientSiteBySlug} from '../lib/client-store.mjs'
import {publicTenant} from '../lib/tenant-seo.mjs'
import {netlifyPreview} from '../../shared/business-address.mjs'

export function createAddressResolver(bySlug=getClientSiteBySlug,byId=getClientSite){
  return async(request,context)=>{
    const headers={'Cache-Control':'no-store','X-Robots-Tag':'noindex'}
    if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{...headers,Allow:'GET, HEAD'}})
    const url=new URL(request.url),label=context.params.label
    if(typeof label!=='string'||label.length>63||!/^([a-z0-9]+(?:-[a-z0-9]+)*|wf--[a-z0-9][a-z0-9-]*)$/.test(label))return new Response(null,{status:404,headers})
    try{
      const site=label.startsWith('wf--')?await byId(label.slice(4)):await bySlug(label)
      if(!publicTenant(site)||site.deletedAt)return new Response('Business not found',{status:404,headers})
      const origin=context.deploy?.context==='production'?'https://webfactorypr.com':url.origin
      if(context.deploy?.context==='deploy-preview'&&!netlifyPreview(url.hostname)&&!/^([0-9a-f]{24})--webfactorypr\.netlify\.app$/.test(url.hostname))return new Response(null,{status:404,headers})
      const destination=new URL('/sites/'+site.slug,origin)
      destination.search=url.search
      return new Response(null,{status:302,headers:{...headers,Location:destination.href}})
    }catch{return new Response('Business temporarily unavailable',{status:503,headers})}
  }
}
export default createAddressResolver()
export const config={path:'/visitar/:label'}
