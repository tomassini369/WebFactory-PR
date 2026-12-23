import {Mail} from 'lucide-react'
import {skeletonHandoff} from './skeleton-handoff'
import {profileViews} from './consumer-navigation'
import './access-skeleton.css'
import AccountPassword from './AccountPassword'
import MarketplaceHeader,{RememberEmailSwitch} from './MarketplaceHeader'
import './marketplace.css'
import './consumer-auth.css'

type Props={lang:'es'|'en';setLang:(lang:'es'|'en')=>void}
export function ProfileSkeleton({lang,setLang}:Props){
 return <div ref={skeletonHandoff} data-skeleton="page" className="mk-root wf-access-pending">
  <MarketplaceHeader auth signedIn={null} lang={lang} setLang={setLang}/>
  <main className="mk-shell mk-account-wrap" aria-busy="true">
   <div className="wf-profile-skeleton" aria-hidden="true">
    <span className="wf-cover-placeholder"/>
    <div className="wf-profile-layout">
     <div>
      <span className="wf-avatar-placeholder"/><span className="wf-name-placeholder"/><span/>
      <div className="wf-count-placeholders"><span/><span/></div>
      <span className="wf-edit-placeholder"/>
     </div>
     <div className="wf-settings-placeholder"><span/><span/><span/></div>
    </div>
   </div>
  </main>
  <p className="mk-sr-only" role="status">{lang==='es'?'Cargando perfil…':'Loading profile…'}</p>
 </div>
}

export default function ConsumerAccessLoading({lang,setLang}:Props) {
 const es=lang==='es',signup=new URLSearchParams(location.search).get('modo')==='crear'
 if(!signup&&profileViews.some(view=>location.hash==='#'+view))return <ProfileSkeleton lang={lang} setLang={setLang}/>
 return <div ref={skeletonHandoff} data-skeleton="page" className="mk-root mk-consumer-access wf-access-pending" aria-busy="true"><MarketplaceHeader auth signedIn={null} lang={lang} setLang={setLang}/><main className="mk-shell mk-account-wrap"><section className={`mk-auth-card consumer-access-loading wf-access-skeleton${signup?' mk-registration-card':''}`}>
  <h1>{signup?(es?'Crear cuenta':'Create account'):(es?'Tu cuenta del Marketplace':'Your Marketplace account')}</h1><p>{es?'Guarda negocios y explora Puerto Rico.':'Save businesses and explore Puerto Rico.'}</p>
  <form className="mk-auth-form wf-login-form" inert aria-hidden="true" onSubmit={event=>event.preventDefault()}>{signup&&<label>{es?'Nombre completo':'Full name'}<input className="consumer-loading-field" type="text" readOnly autoComplete="off" tabIndex={-1}/></label>}<label><span className="wf-auth-field-caption"><Mail size={16} aria-hidden="true"/>{es?'Correo electrónico':'Email'}</span><input className="consumer-loading-field" type="text" readOnly autoComplete="off" tabIndex={-1}/></label>{signup&&<label>{es?'Confirmar correo electrónico':'Confirm email'}<input className="consumer-loading-field" type="text" readOnly autoComplete="off" tabIndex={-1}/></label>}
  {signup&&<><label>{es?'Teléfono':'Phone'}<input className="consumer-loading-field" type="tel" readOnly tabIndex={-1}/></label><div className="mk-account-names"><label>{es?'Municipio':'Municipality'}<select className="consumer-loading-field" disabled tabIndex={-1}><option/></select></label><label>{es?'Territorio':'Territory'}<input className="consumer-loading-field" value="Puerto Rico" readOnly tabIndex={-1}/></label></div></>}
  <AccountPassword loading es={es} name="password" label={es?'Contraseña':'Password'} value="" onChange={()=>{}} fresh={signup} hint={signup}/>
  {!signup&&<RememberEmailSwitch es={es} checked={false} onChange={()=>{}} disabled/>}
  {signup&&<AccountPassword loading es={es} name="repeatPassword" label={es?'Confirmar contraseña':'Confirm password'} value="" onChange={()=>{}} fresh/>}
  {signup&&<><label className="mk-terms"><input type="checkbox" disabled tabIndex={-1}/><span>{es?'Tengo 18 años o más. Puedes explorar sin cuenta si eres menor.':'I am 18 or older. Younger visitors may browse without an account.'}</span></label><label className="mk-terms"><input type="checkbox" disabled tabIndex={-1}/><span>{es?'Acepto los ':'I accept the '}<a>{es?'Términos':'Terms'}</a>{es?' y la ':' and the '}<a>{es?'Privacidad':'Privacy Policy'}</a>.</span></label></>}
  <button className="consumer-loading-submit" type="button" disabled aria-busy="true"></button></form>
  <div className="mk-auth-links consumer-loading-links" aria-hidden="true"><span>{signup?(es?'Ya tengo cuenta. Iniciar sesión':'I have an account. Sign in'):(es?'Crear cuenta':'Create account')}</span>{!signup&&<span>{es?'¿Olvidaste tu contraseña?':'Forgot your password?'}</span>}<span>{es?'Acceso para dueños y empleados':'Owner and employee access'}</span><span>{es?'Continuar explorando sin cuenta':'Continue exploring without an account'}</span></div>
 </section><p className="mk-sr-only" role="status">{es?'Preparando WebFactory…':'Preparing WebFactory…'}</p></main></div>
}
