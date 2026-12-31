import {useEffect,useLayoutEffect,useState,type ReactNode} from 'react'
import {ClientMissing,ClientScreen} from './ClientScreen'
import {usePortalLanguage} from './portal-language'

/** An address that does not exist, or the site of a business that is not available. */
export default function NotFoundPage({site=false,failed=false,back}:{site?:boolean;failed?:boolean;back?:ReactNode}){
 const [lang,setLang]=usePortalLanguage(),es=lang==='es',t=(a:string,b:string)=>es?a:b
 const [look]=useState(()=>window.wfAppearance?.resolve('/')||'light')
 const title=failed?t('No pudimos abrir esta página','We could not open this page'):site?t('Este negocio no está disponible','This business is not available'):t('No encontramos esta página','We could not find this page')
 useEffect(()=>{document.title=title+' · WebFactory PR'},[title])
 // A business site has its own day and night. Without one, follow the Marketplace.
 useLayoutEffect(()=>{
  if(!site)return
  const root=document.documentElement,before=root.dataset.wfTheme
  root.dataset.wfTheme=look
  return()=>{if(before)root.dataset.wfTheme=before}
 },[site,look])
 return <ClientScreen lang={lang} setLang={setLang} logo mark={site?look:'auto'} theme={!site}>{back}
  <ClientMissing title={title} text={failed?t('Revisa tu conexión e intenta de nuevo.','Check your connection and try again.'):site?t('Su página cambió, está en pausa o ya no existe.','Its page changed, is paused or no longer exists.'):t('El enlace cambió o ya no existe.','The link changed or no longer exists.')}>
   {failed?<button type="button" className="mac-orange" onClick={()=>location.reload()}>{t('Reintentar','Retry')}</button>:<a className="mac-orange" href="/#explorar">{t('Explorar negocios','Explore businesses')}</a>}
   <a className="mac-blue" href="/">{t('Ir al inicio','Go to the start')}</a>
  </ClientMissing></ClientScreen>
}
