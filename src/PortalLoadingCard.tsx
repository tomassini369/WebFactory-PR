import {Mail,Eye} from 'lucide-react'
import {skeletonHandoff} from './skeleton-handoff'
import './access-skeleton.css'
import PortalSceneCopy from './PortalSceneCopy'
import {PortalAccessHeader} from './MarketplaceHeader'
import {AdaptiveLogo} from './theme'
import {portalAccessCopy} from './portal-access-copy'
export default function PortalLoadingCard({lang='en',setLang}:{lang?:'en'|'es';setLang?:(v:'en'|'es')=>void}) {
 const es=lang==='es',admin=/^\/webfactory-admin\/?$/.test(location.pathname),copy=portalAccessCopy[admin?'admin':'business'][lang]
 return <main ref={skeletonHandoff} data-skeleton="page" translate="no" className={`${admin?'wfa-login-page':'ca-page'} portal-loading-page wf-unified-access`} aria-busy="true"><PortalAccessHeader lang={lang} setLang={setLang} signedIn={null}/><PortalSceneCopy lang={lang}/><section className={`${admin?'wfa-login':'ca-login'} portal-loading-card wf-access-skeleton`}>
  <AdaptiveLogo alt="WebFactory PR"/>
  <small>{copy.private}</small><h1>{copy.title}</h1><p>{copy.text}</p>
  <form className="portal-loading-fields wf-login-form" inert aria-hidden="true" onSubmit={event=>event.preventDefault()}><label><span className="wf-auth-field-caption"><Mail size={16} aria-hidden="true"/>Email</span><input data-loading-email type="text" autoComplete="off" readOnly tabIndex={-1}/></label><label>{es?'Contraseña':'Password'}<span className="portal-password-field"><input type="text" autoComplete="off" readOnly tabIndex={-1}/><button type="button" disabled><Eye size={19} aria-hidden="true"/></button></span></label><label className="portal-remember"><span className="wf-switch"><input type="checkbox" readOnly tabIndex={-1}/><span className="wf-slider" aria-hidden="true"/></span><span>{es?'Recordarme':'Remember me'}</span></label><button className="portal-loading-submit" type="button" disabled aria-busy="true"></button></form><span className="portal-loading-recovery" aria-hidden="true">{es?'¿Olvidaste tu contraseña?':'Forgot password?'}</span>
  <span className="portal-loading-status" role="status" aria-live="polite">{es?'Preparando WebFactory…':'Preparing WebFactory…'}</span>
 </section></main>
}
