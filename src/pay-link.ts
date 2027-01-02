import {requestJson} from '../shared/http-client.mjs'
/** The code of a sale, only when the QR belongs to this platform. Anything else scanned is never opened. */
export function payToken(text:string,here:string=location.origin){
 try{
  const url=new URL(text.trim()),host=(value:string)=>new URL(value).host.replace(/^www\./,'')
  const token=url.hash.slice(1)
  return url.protocol===new URL(here).protocol&&!url.username&&host(url.href)===host(here)&&/^\/pagar\/?$/.test(url.pathname)&&/^[A-Za-z0-9_-]{32}$/.test(token)?token:''
 }catch{return ''}
}
export const payRequest=(payload:Record<string,unknown>,signal?:AbortSignal)=>requestJson('/.netlify/functions/pay-link',{method:'POST',signal,cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)},{requireOk:true})

// Someone who signs in half way comes back to the sale. It stays in this tab and dies with the code.
const key='wf-pay-return'
export function keepSale(token:string){try{sessionStorage.setItem(key,JSON.stringify({token,until:Date.now()+20*60000}))}catch{/* They can scan again. */}}
export function takeSale(){
 try{const saved=JSON.parse(sessionStorage.getItem(key)||'null');sessionStorage.removeItem(key);return saved&&saved.until>Date.now()&&/^[A-Za-z0-9_-]{32}$/.test(saved.token)?'/pagar#'+saved.token:''}catch{return ''}
}
