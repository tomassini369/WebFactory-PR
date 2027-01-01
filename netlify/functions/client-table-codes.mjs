import {errorResponse,requireSiteCapability} from '../lib/client-auth.mjs'
import {cleanText} from '../lib/platform-utils.mjs'
import {renderTableCodes} from '../lib/table-qr-pdf.mjs'
import {tableCount} from '../../shared/tables.mjs'

export function createTableCodesHandler({authorize=requireSiteCapability,render=renderTableCodes}={}){return async req=>{
 try{
  if(req.method!=='GET')return new Response('Method not allowed',{status:405})
  const url=new URL(req.url),{site}=await authorize(cleanText(url.searchParams.get('siteId'),120),'settings')
  const count=tableCount(site),lang=url.searchParams.get('lang')==='en'?'en':'es'
  if(!count)throw Object.assign(new Error('Turn on table service first. / Activa primero el servicio en mesas.'),{status:409})
  const locations=(site.business?.locations||[]).filter(row=>row.active!==false),id=cleanText(url.searchParams.get('locationId'),120)
  const location=locations.find(row=>row.id===id)||(!id&&locations.length===1?locations[0]:undefined)
  if(locations.length&&!location)throw Object.assign(new Error('Choose a location. / Escoge una sucursal.'),{status:400})
  const name=(lang==='es'?site.business?.nameEs:site.business?.nameEn)||site.business?.name||site.slug
  return new Response(await render({origin:url.origin,slug:site.slug,name,location,count,lang}),{headers:{
   'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="${site.slug}-${lang==='es'?'mesas':'tables'}.pdf"`,
   'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
 }catch(error){return errorResponse(error)}
}}
export default createTableCodesHandler()
export const config={rateLimit:{windowLimit:20,windowSize:60,aggregateBy:['ip']}}
