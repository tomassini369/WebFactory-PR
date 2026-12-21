import {confirmAction} from './confirmation'
// Share the public destination only. Never carry the caller's session or search parameters.
export function businessShareUrl(slug:string,reviewId?:string){
 const url=new URL('/negocios/'+encodeURIComponent(slug),location.origin)
 if(reviewId){
  url.searchParams.set('review',reviewId)
  url.hash='resenas'
 }
 return url
}

export async function shareMarketplaceLink(url:URL,title:string,es:boolean,notify:(text:string)=>void){
 notify('')
 try{
  if(navigator.share){
   await navigator.share({title,url:url.href})
   return true
  }
 }catch(error){
  if((error as {name?:string} | null)?.name==='AbortError')return false
 }
 try{
  await navigator.clipboard.writeText(url.href)
  confirmAction('link',es)
  return true
 }catch{
  notify((es?'Copia este enlace: ':'Copy this link: ')+url.href)
  return false
 }
}
