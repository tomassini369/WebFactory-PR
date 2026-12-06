import {businessHost} from '../../shared/business-address.mjs'
export default function businessAddressEdge(request){
  const url=new URL(request.url),label=businessHost(url.hostname)
  if(!label)return
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}})
  if(url.pathname!=='/')return new Response('Business address not found',{status:404})
  const target=new URL('/visitar/'+label,'https://webfactorypr.com')
  target.search=url.search
  return Response.redirect(target,302)
}
export const config={path:'/*'}
