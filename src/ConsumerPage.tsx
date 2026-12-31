import {Mail} from 'lucide-react'
import {AccountPanel,CollectionEmpty,CollectionTabs,ExpandSearch,matchesText} from './ConsumerControls'
import {LockKeyhole} from 'lucide-react'
import CatalogLikes from './CatalogLikes'
import AccountSecurity from './AccountSecurity'
import AccountPassword from './AccountPassword'
import MarketplaceChat from './MarketplaceChat'
import ExperienceReviews from './ExperienceReviews'
import {businessLink} from './consumer-navigation'
import {ConsumerFeed,useConsumerView} from './ConsumerSocial'
import {AccountFrame,AccountHome,AccountTools,ActivityView,AlertsDialog,EditAccount,PointsView,useCustomerActivity,usePendingReviews,usePoints,useUnreadMessages} from './ConsumerAccount'
import MarketplaceBottomNav from './MarketplaceBottomNav'
import PromotionStream from './PromotionStream'
import {prepareConsumerPhoto} from './ConsumerPhotoField'
import MarketplaceAdvertising from './MarketplaceAdvertising'
import PortalLoginProgress from './PortalLoginProgress'
import ConsumerAccessLoading,{ProfileSkeleton} from './ConsumerAccessLoading'
import {CONSUMER_POLICY_VERSION} from '../netlify/lib/consumer-policy.mjs'
import {useEffect,useRef,useState,type FormEvent} from 'react'
import {getSettings} from '@netlify/identity'
import {ArrowLeft,Bookmark,LogOut,Store,UserRound} from 'lucide-react'
import {MfaGate} from './MfaAccess'
import {usePortalSession} from './portal-session'
import {takeSale} from './pay-link'
import {login,logout,requestPasswordRecovery} from './portal-auth'
import {readRememberedEmail,rememberEmail} from './remembered-email'
import MarketplaceHeader,{MarketplaceSignOut,RememberEmailSwitch} from './MarketplaceHeader'
import {BusinessRow} from './BusinessActions'
import {matchingBusinessItems,matchesBusiness,marketplaceRequest,type ConsumerProfile,type DirectoryBusiness} from './marketplace-api'
import MarketplaceSearch,{useMarketplaceAvailability,type ServiceModeFilter} from './MarketplaceSearch'
import CalleBoricuaBackdrop from './calle-boricua/CalleBoricuaBackdrop'
import {hasPriceRange,directorySearchQuery,priceRangeLabel,emptyMarketplaceFilters,normalizeMarketplaceFilters,municipalities,readMarketplaceFilters,marketplaceQuery,type MarketplaceFilters} from './marketplace-model'
import './marketplace.css'
import './consumer-auth.css'
import ExploreResults,{ExploreViewSwitch} from './ExploreResults'
import MarketplaceSkeleton from './MarketplaceSkeleton'
import {useNearbyDiscovery} from './use-nearby-discovery'
import {rankNearby} from '../shared/marketplace-nearby.mjs'
import {matchesCatalog,matchesDiscovery} from './marketplace-model'
import type {PromotionPostData} from './PromotionPost'
type Props={lang:'es'|'en';setLang:(lang:'es'|'en')=>void}
function openRegisteredProfile(){
 // A fragment-only navigation leaves the confirmation screen mounted.
 history.replaceState(null,'','/cuenta#mi-perfil')
 window.location.reload()
}
function Account({lang,setLang,emailToken}:Props & {emailToken:string}){
 const [savedSearch,setSavedSearch]=useState('')
 const [phone,setPhone]=useState(''),[repeatEmail,setRepeatEmail]=useState(''),[repeatPassword,setRepeatPassword]=useState('')
 const es=lang==='es',user=usePortalSession(),params=new URLSearchParams(window.location.search)
 const [openingProfile,setOpeningProfile]=useState(false)
 const [mismatch,setMismatch]=useState<'repeatEmail'|'repeatPassword'|null>(null)
 const [completing,setCompleting]=useState(false)
 const [signup,setSignup]=useState(params.get('modo')==='crear'),[name,setName]=useState(''),[email,setEmail]=useState(()=>params.get('modo')==='crear'?'':readRememberedEmail('marketplace')),[password,setPassword]=useState(''),[accepted,setAccepted]=useState(false),[adult,setAdult]=useState(false)
 const [rememberMe,setRememberMe]=useState(()=>Boolean(readRememberedEmail('marketplace')))
 const [storedProfile,setProfile]=useState<ConsumerProfile|null>(null),[directory,setDirectory]=useState<DirectoryBusiness[]>([]),[town,setTown]=useState(''),[message,setMessage]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(Boolean(user)),[reload,setReload]=useState(0)
 useEffect(()=>{
  const restore=(event:PageTransitionEvent)=>{if(event.persisted)setReload(value=>value+1)}
  window.addEventListener('pageshow',restore)
  return ()=>window.removeEventListener('pageshow',restore)
 },[])
 const [resolvedUser,setResolvedUser]=useState('')
 const profile=resolvedUser===user?.id?storedProfile:null
 const profileReady=Boolean(profile&&!profile.needsAcceptance&&!profile.restricted)
 // Whoever signed in to pay a sale goes back to it.
 useEffect(()=>{if(!profileReady)return;const sale=takeSale();if(sale)location.replace(sale)},[profileReady])
 const checkingProfile=Boolean(user&&(loading||resolvedUser!==user.id))
 const view=useConsumerView()
 const [alerts,setAlerts]=useState(false),home=profileReady&&view==='mi-perfil'
 const unread=useUnreadMessages(profileReady,view),activity=useCustomerActivity(home||profileReady&&['actividad','citas','pedidos'].includes(view)),points=usePoints(home||profileReady&&view==='puntos'),pendingReviews=usePendingReviews(home)
 useEffect(()=>{if(location.hash==='#'+view&&!view.startsWith('explorar'))window.scrollTo(0,0)},[view])
 const nearby=useNearbyDiscovery(user?.id)
 const [exploreMode,setExploreMode]=useState<'list'|'map'>('list'),[serviceMode,setServiceMode]=useState<ServiceModeFilter>('all')
 useEffect(()=>{if(nearby.search)setServiceMode('all')},[nearby.search])
 const [discoveryPosts,setDiscoveryPosts]=useState<PromotionPostData[]>([]),[promotionState,setPromotionState]=useState<'loading'|'ready'|'error'>('loading'),[promotionAttempt,setPromotionAttempt]=useState(0)
 const [discoveryHash,setDiscoveryHash]=useState(()=>location.hash)
 useEffect(()=>{const change=()=>setDiscoveryHash(location.hash);window.addEventListener('hashchange',change);window.addEventListener('popstate',change);return()=>{window.removeEventListener('hashchange',change);window.removeEventListener('popstate',change)}},[])
 let selectedDiscovery='';try{selectedDiscovery=decodeURIComponent(discoveryHash.split('/')[1]||'')}catch{}
 const [filters,setFilters]=useState(()=>readMarketplaceFilters(location.search)),[draft,setDraft]=useState(filters)
 const exploring=view==='explorar'||view==='explorar-ofertas'||view==='explorar-negocios'
 const queryInput=useRef<HTMLInputElement>(null)
 useEffect(()=>{const restore=()=>{const next=readMarketplaceFilters(location.search);if(next.municipio)nearby.clear();setFilters(next);setDraft(next)};window.addEventListener('popstate',restore);return()=>window.removeEventListener('popstate',restore)},[])
 function applyDiscovery(value:MarketplaceFilters,focus=true){
  const next=normalizeMarketplaceFilters(value);setDraft(next);setFilters(next)
  const url=new URL(location.href)
  for(const key of ['q','municipio','categoria','item','date','min','max'])url.searchParams.delete(key)
  new URLSearchParams(marketplaceQuery(next)).forEach((v,k)=>url.searchParams.set(k,v))
  url.hash=exploring?view:'explorar'
  if(exploring)history.replaceState(history.state,'',url)
  else history.pushState(history.state,'',url)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
  if(!exploring||focus)requestAnimationFrame(()=>{window.scrollTo({top:0,behavior:'instant'});document.getElementById('mk-profile-explore-title')?.focus({preventScroll:true})})
 }
 const directoryQuery=(view==='inicio'||exploring)?directorySearchQuery(filters):''
 const availability=useMarketplaceAvailability(filters,directory,es)
 const searching=Boolean(marketplaceQuery(filters)||nearby.search)
 const discoveryEntries=rankNearby(directory.filter(b=>matchesBusiness(filters,b)),nearby.search,b=>b.locations)
 const sponsoredPosts=discoveryPosts.filter(p=>p.sponsored&&(!p.ends||p.ends>Date.now())&&matchesCatalog(filters,p.slug,p.catalogItem)&&matchesDiscovery(filters,{...p,text:[p.brand,p.title,p.body,p.keywords].join(' ')}))

 const [followingQuery,setFollowingQuery]=useState('')
 const matchingBusinesses=(slugs:string[],query:string)=>slugs.map(slug=>({slug,b:directory.find(business=>business.slug===slug)}))
  .filter(({slug,b})=>matchesText(query,slug,b?.name,b?.nameEs,b?.nameEn))
 const followed=matchingBusinesses(profile?.following||[],followingQuery)
 const savedBusinesses=matchingBusinesses(profile?.favorites||[],savedSearch)
 const [directoryLoading,setDirectoryLoading]=useState(true),[directoryTruncated,setDirectoryTruncated]=useState(false)
 const accountAction=params.get("accion")
 const target=directory.find(b=>b.slug===params.get('negocio'))
 const [directoryError,setDirectoryError]=useState(false),[directoryRetry,setDirectoryRetry]=useState(0)
 const [registrationEnabled,setRegistrationEnabled]=useState<boolean|null>(null)
 useEffect(()=>{let active=true;void getSettings().then(s=>{if(active)setRegistrationEnabled(!s.disableSignup)}).catch(()=>{if(active)setRegistrationEnabled(false)});return()=>{active=false}},[])
 useEffect(()=>{setProfile(null);setResolvedUser('');setDirectory([]);setName('');setTown('');setPhone('');setError('');if(!user)return;let active=true;setLoading(true)
 void marketplaceRequest('profile').then(p=>{if(!p.profile||typeof p.profile.needsAcceptance!=='boolean'||typeof p.profile.restricted!=='boolean')throw new Error('Invalid profile');if(active){setProfile(p.profile)}}).catch(e=>{if(active)setError((e as {status?:number})?.status===403?(es?'Confirma tu correo antes de activar tu cuenta.':'Confirm your email before activating your account.'):(es?'No pudimos validar tu cuenta. Intenta de nuevo.':'We could not validate your account. Try again.'))}).finally(()=>{if(active){setResolvedUser(user.id);setLoading(false)}})
 return()=>{active=false}
 },[user?.id,reload])
 useEffect(()=>{if(!user)return;const controller=new AbortController();setDirectoryLoading(true);setDirectoryError(false);void marketplaceRequest(directoryQuery?'directory?'+directoryQuery:'directory',undefined,controller.signal).then(result=>{if(!controller.signal.aborted){setDirectory(result.entries);setDirectoryTruncated(result.truncated)}}).catch(()=>{if(!controller.signal.aborted)setDirectoryError(true)}).finally(()=>{if(!controller.signal.aborted)setDirectoryLoading(false)});return()=>controller.abort()},[user?.id,directoryRetry,reload,directoryQuery])

 async function run(action:()=>Promise<void>){setBusy(true);setError('');setMessage('');try{await action()}catch(e){setError((e as {status?:number})?.status===409?(es?'Tu perfil cambió. Recarga antes de guardar.':'Your profile changed. Reload before saving.'):(es?'No se pudo completar. Verifica los datos o intenta de nuevo.':'Could not complete. Check your details or try again.'))}finally{setBusy(false)}}
 async function saveProfile({photo,...changes}:{name?:string;phone?:string;municipality?:string;photo?:File|null}){
  if(!profile||busy)return false
  setBusy(true);setError('');setMessage('')
  try{
   const picture=photo===undefined?{}:{photo:photo?await prepareConsumerPhoto(photo):''}
   const r=await marketplaceRequest(photo?'profile?photo=1':'profile',{action:'profile',name:profile.name,phone:profile.phone||'',municipality:profile.municipality,revision:profile.revision,...changes,...picture})
   setProfile(r.profile);return true
  }catch(e){
   const changed=(e as {status?:number})?.status===409
   // Someone saved from another device: bring their version, so the next attempt is not refused again.
   if(changed)await marketplaceRequest('profile').then(r=>setProfile(r.profile)).catch(()=>{})
   setError(changed?(es?'Tu cuenta cambió en otro dispositivo. Ya la actualizamos; revisa y guarda otra vez.':'Your account changed on another device. We updated it; check and save again.'):(es?'No se pudo guardar. Verifica los datos o intenta de nuevo.':'Could not save. Check your details or try again.'))
   return false
  }finally{setBusy(false)}
 }
 function signOut(){void run(async()=>{await logout();setDirectory([]);setProfile(null)})}
 function clearMismatch(event:FormEvent<HTMLFormElement>){
  if(!mismatch||!(event.target instanceof HTMLInputElement))return
  const original=mismatch==='repeatEmail'?'email':'password'
  if(event.target.name===mismatch||event.target.name===original){
   setMismatch(null)
   setError('')
  }
 }
 async function submit(event:FormEvent){
  event.preventDefault()
  if(busy)return
  setMismatch(null)
  await run(async()=>{
  if(signup&&registrationEnabled!==true)throw new Error('Registration unavailable')
  if(signup){
   if(!name.trim()||name.trim().length>100)return setError(es?'Verifica tu nombre completo.':'Check your full name.')
   const digits=phone.replace(/\D/g,''),local=digits.length===11&&digits[0]==='1'?digits.slice(1):digits
   if(!/^\+?[0-9 ().-]+$/.test(phone)||!/^[2-9]\d{2}[2-9]\d{6}$/.test(local))return setError(es?'Escribe un teléfono válido de 10 dígitos.':'Enter a valid 10-digit phone number.')
   if(email.trim().toLowerCase()!==repeatEmail.trim().toLowerCase()){
    setMismatch('repeatEmail')
    return setError(es?'Los correos no coinciden.':'Email addresses do not match.')
   }
   if(password!==repeatPassword){
    setMismatch('repeatPassword')
    return setError(es?'Las contraseñas no coinciden.':'Passwords do not match.')
   }
   const result=await marketplaceRequest('register',{name:name.trim(),phone,municipality:town,territory:'PR',email,password,language:lang,...(completing?{action:'complete'}:{}),acceptedTerms:accepted,adult,policyVersion:CONSUMER_POLICY_VERSION})
   if(result.confirmationRequired===false){
    // Replace the required fields in the same commit that clears them.
    setOpeningProfile(true)
    setPassword('');setRepeatPassword('');setAccepted(false);setAdult(false)
    try{
     await login(email,password,'marketplace')
     // The mounted MFA gate receives the authenticated session from login().
     // Keep the profile placeholder mounted while the profile request resolves.
     history.replaceState(history.state,'','/cuenta#mi-perfil')
     window.dispatchEvent(new HashChangeEvent('hashchange'))
     window.scrollTo({top:0,behavior:'instant'})
     setSignup(false);setCompleting(false);setRepeatEmail('')
    }catch{
     switchMode()
     setMessage(es?'Registro completado. Inicia sesión para continuar.':'Registration complete. Please sign in to continue.')
    }finally{setOpeningProfile(false)}
    return
   }
   switchMode()
   setMessage(es?'Revisa tu correo si estás registrando una cuenta nueva. Si ya tienes cuenta, inicia sesión o recupera tu contraseña.':'Check your email if you are registering a new account. If you already have an account, sign in or reset your password.')
  }
  else{
   try{await login(email,password,emailToken?undefined:'marketplace');rememberEmail('marketplace',email,rememberMe)}
   catch(error){
    const {status,code}=error as {status?:number,code?:string}
    if(code==='MARKETPLACE_REGISTRATION_REQUIRED'){
     switchMode()
     setCompleting(true)
     setMessage(es?'Usa tu cuenta actual de WebFactory para completar tu perfil.':'Use your existing WebFactory account to complete your profile.')
    }else if(status===401){
     setPassword('')
     setError(es?'No pudimos iniciar sesión. Verifica tu correo y contraseña o usa «¿Olvidaste tu contraseña?».':'Sign-in failed. Check your email and password or use “Forgot your password?”.')
    }else throw error
   }
  }
 })}
 async function favorite(slug:string,saved:boolean){if(!profile)return;await run(async()=>{const r=await marketplaceRequest('profile',{action:'favorite',slug,saved,revision:profile.revision});setProfile(r.profile)})}
 async function follow(slug:string,saved:boolean){if(!profile)return;await run(async()=>{const r=await marketplaceRequest('profile',{action:'follow',slug,saved,revision:profile.revision});setProfile(r.profile)})}
 function switchMode(){setMismatch(null);const url=new URL(window.location.href);if(signup)url.searchParams.delete('modo');else url.searchParams.set('modo','crear');setSignup(!signup);setPhone('');setRepeatPassword('');setRepeatEmail('');setCompleting(false);setName('');setTown('');setAccepted(false);setAdult(false);setPassword('');setMessage('');setError('');history.replaceState(history.state,'',url.pathname+url.search+url.hash)}
 if(openingProfile||checkingProfile)return <ProfileSkeleton lang={lang} setLang={setLang}/>
 if(user?.email&&emailToken)return <main className="mk-root"><section className="mk-account-grid"><AccountSecurity email={user.email} es={es} token={emailToken}/></section></main>
 if(user&&profileReady&&resolvedUser===user.id&&view==='mensajes'){
   return <main className="mk-root mk-consumer-signed-in mk-account-page mc-messages">
     <header className="mc-messages-head">
       <a href="/cuenta#mi-perfil" aria-label={es?'Volver a mi cuenta':'Back to my account'}><ArrowLeft size={22}/></a>
       <h1>{es?'Mensajes':'Messages'}</h1>
     </header>
     <MarketplaceChat businesses={directory} key={user.id+'-'+(params.get('negocio')||'')} slug={params.get('negocio')||undefined} lang={lang}/>
     <MarketplaceBottomNav es={es} signedIn current="account" base="/"/>
   </main>
 }
 const profileHome=Boolean(user&&profileReady&&view==='inicio')
 const accountView=Boolean(user&&profileReady&&!exploring&&!profileHome)
 const titles:Record<string,[string,string]>={'mi-perfil':['Mi cuenta','My account'],actividad:['Citas y pedidos','Bookings and orders'],citas:['Citas y pedidos','Bookings and orders'],pedidos:['Citas y pedidos','Bookings and orders'],puntos:['Mis puntos','My points'],resenas:['Mis reseñas','My reviews'],favoritos:['Guardados','Saved'],'me-gusta':['Me gusta','Likes'],siguiendo:['Siguiendo','Following'],perfil:['Editar cuenta','Edit account'],publicidad:['Publicidad','Advertising']}
 const privacyPanel=profile&&<AccountPanel key={profile.restricted?"restricted":"privacy"} locked={busy} title={es?'Privacidad del perfil':'Profile privacy'} icon={LockKeyhole}><section className="mk-profile-privacy">{error&&<p role="alert">{error}</p>}<h2>{es?'Privacidad del perfil':'Profile privacy'}</h2><p>{es?'Eliminar el perfil borra tu nombre de perfil, teléfono, municipio, favoritos y seguimiento del Marketplace. No elimina tu cuenta compartida de acceso, negocios, reservas o registros de pagos.':'Deleting the profile erases your Marketplace profile name, phone, municipality, favorites and following. It does not delete your shared login account, businesses, bookings or payment records.'}</p>{['delete_profile','minor_review'].map(action=><button key={action} className={profileReady?"mk-profile-row":"mk-account-button"} disabled={busy} onClick={()=>{if(!confirm(action==='delete_profile'?(es?'¿Eliminar tu perfil del Marketplace? Tu cuenta de acceso se conservará.':'Delete your Marketplace profile? Your login account will be kept.'):(es?'¿Reportar este perfil como menor de edad?':'Report this profile as underage?')))return;void run(async()=>{const r=await marketplaceRequest('profile',{action,revision:profile.revision,confirmation:action==='minor_review'?'REVIEW MINOR':'DELETE PROFILE'});setProfile(r.profile);setName('');setTown('');setPhone('');setMessage(es?'Solicitud registrada. Los datos del perfil fueron retirados.':'Request recorded. Profile data was removed.')})}}>{action==='delete_profile'?(es?'Eliminar perfil del Marketplace':'Delete Marketplace profile'):(es?'Reportar perfil de menor':'Report underage profile')}</button>)}</section></AccountPanel>
 const discoverySearch=<MarketplaceSearch entries={directory} es={es} draft={draft} setDraft={setDraft} applyFilters={value=>applyDiscovery(value,false)} submit={e=>{e.preventDefault();applyDiscovery(draft)}} queryInput={queryInput} compact={exploring} explore={exploring} nearby={nearby} serviceMode={view==='explorar'?serviceMode:undefined} onServiceMode={view==='explorar'?mode=>{if(mode!=='all')nearby.clear();setServiceMode(mode)}:undefined}/>
 const discoveryTabs=<nav className="mk-explore-tabs" aria-label={es?'Explorar Marketplace':'Explore Marketplace'}>{[
  {key:'explorar',label:es?'Explorar':'Explore'},
  {key:'explorar-ofertas',label:es?'Ofertas':'Offers'},
  {key:'explorar-negocios',label:es?'Negocios':'Businesses'}
 ].map(tab=><a key={tab.key} href={'#'+tab.key} aria-current={view===tab.key?'page':undefined}>{tab.label}</a>)}</nav>
 return <div className={user?(profileReady&&exploring?'mk-root mk-consumer-signed-in mk-exploration mk-profile-exploration'+(view==='explorar'?' mk-explore-viewport':' mk-wide-feed'):profileHome?'mk-root mk-consumer-signed-in mk-profile-street-page':profileReady?'mk-root mk-consumer-signed-in mk-account-page':'mk-root'):'mk-root mk-consumer-access'} data-explore-view={profileReady&&view==='explorar'?exploreMode:undefined}>{profileHome&&<CalleBoricuaBackdrop/>}<MarketplaceHeader discovery={user&&profileReady&&exploring?{search:discoverySearch,backHref:'#inicio',tabs:<>{discoveryTabs}{view==='explorar'&&<ExploreViewSwitch mode={exploreMode} onMode={setExploreMode} lang={lang}/>}</>,branded:true}:undefined} account={accountView?{title:titles[view][es?0:1],back:view!=='mi-perfil',tools:<AccountTools es={es} unread={unread} onAlerts={()=>setAlerts(true)}/>}:undefined} auth={!user} signedIn={Boolean(user)} onSignOut={signOut} busy={busy} lang={lang} setLang={setLang}/><main className={"mk-shell mk-account-wrap"+(profileReady&&exploring&&view!=="explorar"?" mk-feed-home":"")}>
 {!user?<section className={signup?"mk-auth-card mk-registration-card":"mk-auth-card"}><h1>{signup?(completing?(es?'Completar perfil':'Complete profile'):(es?'Crear cuenta':'Create account')):(es?'Tu cuenta del Marketplace':'Your Marketplace account')}</h1><p>{es?'Guarda negocios y explora Puerto Rico.':'Save businesses and explore Puerto Rico.'}</p>
 {signup&&registrationEnabled===false&&<p role="alert" className="mk-account-message">{es?'El registro de cuentas no está disponible actualmente. Puedes seguir explorando sin cuenta.':'Account registration is currently unavailable. You can continue exploring without an account.'}</p>}
 <form key={signup?"register":"login"} className="mk-auth-form wf-login-form" onChange={clearMismatch} onSubmit={event=>void submit(event)}>
 {signup&&<label>{es?'Nombre completo':'Full name'}<input name="name" disabled={busy} value={name} maxLength={100} autoComplete="name" onChange={e=>setName(e.target.value)} required/></label>}
 <label><span className="wf-auth-field-caption"><Mail size={16} aria-hidden="true"/>{es?'Correo electrónico':'Email'}</span><input name="email" disabled={busy} type="email" value={email} maxLength={320} autoComplete="email" onChange={e=>setEmail(e.target.value)} required/></label>
 {signup&&<label>{es?'Confirmar correo electrónico':'Confirm email'}<input name="repeatEmail" disabled={busy} aria-invalid={mismatch==="repeatEmail"||undefined} type="email" value={repeatEmail} maxLength={320} autoComplete="off" onChange={e=>setRepeatEmail(e.target.value)} required/></label>}
 {signup&&<><label>{es?'Teléfono':'Phone'}<input name="phone" type="tel" autoComplete="tel" inputMode="tel" maxLength={30} value={phone} disabled={busy} onChange={e=>setPhone(e.target.value)} required/></label><div className="mk-account-names"><label>{es?'Municipio':'Municipality'}<select name="municipality" autoComplete="address-level2" value={town} disabled={busy} onChange={e=>setTown(e.target.value)} required><option value="" disabled>{es?'Seleccionar':'Select'}</option>{municipalities.map(m=><option key={m}>{m}</option>)}</select></label><label>{es?'Territorio':'Territory'}<input name="territory" value="Puerto Rico" readOnly autoComplete="off"/></label></div></>}
 <AccountPassword key={String(signup)} es={es} name="password" disabled={busy} label={es?'Contraseña':'Password'} value={password} onChange={setPassword} fresh={signup&&!completing} hint={signup&&!completing}/>
 {!signup&&<RememberEmailSwitch es={es} checked={rememberMe} onChange={setRememberMe} disabled={busy}/>}
 {signup&&<AccountPassword es={es} name="repeatPassword" disabled={busy} invalid={mismatch==="repeatPassword"} label={es?'Confirmar contraseña':'Confirm password'} value={repeatPassword} onChange={setRepeatPassword} fresh={!completing}/>}
 {signup&&<label className="mk-terms"><input type="checkbox" checked={adult} disabled={busy} required onChange={e=>setAdult(e.target.checked)}/><span>{es?'Tengo 18 años o más. Puedes explorar sin cuenta si eres menor.':'I am 18 or older. Younger visitors may browse without an account.'}</span></label>}{signup&&<label className="mk-terms"><input type="checkbox" checked={accepted} disabled={busy} required onChange={e=>setAccepted(e.target.checked)}/><span>{es?'Acepto los ':'I accept the '}<a href="/terms" target="_blank" rel="noreferrer">{es?'Términos':'Terms'}</a>{es?' y la ':' and the '}<a href="/privacy" target="_blank" rel="noreferrer">{es?'Privacidad':'Privacy Policy'}</a>.</span></label>}<button aria-busy={busy} disabled={busy||(signup&&registrationEnabled!==true)}>{busy?<PortalLoginProgress label={signup?(es?'Procesando…':'Processing…'):(es?'Verificando…':'Checking…')}/>:signup?(completing?(es?'Completar perfil':'Complete profile'):(es?'Crear cuenta':'Create account')):(es?'Iniciar sesión':'Sign in')}</button></form>
 <div className="mk-auth-links"><button type="button" disabled={busy} onClick={switchMode}>{signup?(es?'Ya tengo cuenta. Iniciar sesión':'I have an account. Sign in'):(es?'Crear cuenta':'Create account')}</button>{!signup&&<a href="/cuenta?modo=recuperar">{es?'¿Olvidaste tu contraseña?':'Forgot your password?'}</a>}<a href="/client-admin"><Store size={17}/>&nbsp;{es?'Acceso para dueños y empleados':'Owner and employee access'}</a><a href="/">{es?'Continuar explorando sin cuenta':'Continue exploring without an account'}</a></div>
 </section>:<div data-view={view} className={profileReady?"cs-shell mc-shell":"mk-account-grid"}><AccountFrame show={accountView} home={home} view={view} lang={lang} profile={profile} unread={unread}>{profileReady&&profile?(home?<AccountHome lang={lang} pendingReviews={pendingReviews} points={points.points} {...activity}/>:null):<aside className="mk-account-aside"><UserRound size={30}/><h1>{profileReady?(es?'Cuenta':'Account'):(es?'Acceso pendiente':'Access pending')}</h1><p>{user.email}</p>{profileReady&&<><a href="#perfil"><UserRound size={18}/>{es?'Mi perfil':'My profile'}</a><a href="#favoritos"><Bookmark size={18}/>{es?'Mis favoritos':'My favorites'}</a><a href="#siguiendo"><Store size={18}/>{es?'Negocios que sigo':'Businesses I follow'}</a></>}<a href="/">{es?'Explorar Marketplace':'Explore Marketplace'}</a><button className="mk-account-button" disabled={busy} onClick={signOut}><LogOut size={18}/>{es?'Cerrar sesión':'Sign out'}</button></aside>}<section className={profileReady?"cs-pane":"mk-account-content"}>
 {!profile&&<p>{es?'Tu acceso de WebFactory está autenticado, pero el perfil del Marketplace aún no se ha validado.':'Your WebFactory login is authenticated, but your Marketplace profile has not been validated yet.'}</p>}{profile?.restricted&&<p role="alert">{es?'Este perfil está restringido por revisión de elegibilidad. Contacta info@webfactorypr.com para revisión o eliminación. No envíes documentos de identidad.':'This profile is restricted for eligibility review. Contact info@webfactorypr.com for review or deletion. Do not send identity documents.'}</p>}{profile?.needsAcceptance&&!profile.restricted&&<form className="mk-auth-form" onSubmit={e=>{e.preventDefault();void run(async()=>{const r=await marketplaceRequest('profile',{action:'accept_policy',revision:profile.revision,adult,acceptedTerms:accepted,policyVersion:CONSUMER_POLICY_VERSION});setProfile(r.profile);setAdult(false);setAccepted(false)})}}><h2>{es?'Completa tu cuenta':'Complete your account'}</h2><p>{es?'Tu acceso de WebFactory no crea automáticamente un perfil del Marketplace. Confirma tu elegibilidad y acepta los términos para activarlo.':'Your WebFactory login does not automatically create a Marketplace profile. Confirm eligibility and accept the terms to activate it.'}</p><label className="mk-terms"><input type="checkbox" required checked={adult} onChange={e=>setAdult(e.target.checked)}/>{es?'Tengo 18 años o más.':'I am 18 or older.'}</label><label className="mk-terms"><input type="checkbox" required checked={accepted} onChange={e=>setAccepted(e.target.checked)}/><span>{es?'Acepto los ':'I accept the '}<a href="/terms">{es?'Términos':'Terms'}</a>{es?' y la ':' and '}<a href="/privacy">{es?'Privacidad':'Privacy Policy'}</a>.</span></label><button disabled={busy}>{es?'Continuar':'Continue'}</button><a href="/">{es?'Explorar sin perfil':'Browse without a profile'}</a></form>}{loading?<p role="status">{es?'Cargando tu perfil…':'Loading your profile…'}</p>:profile&&!profile.needsAcceptance&&!profile.restricted&&<>{target&&view==='inicio'&&<section className="mk-linked-business">
  <BusinessRow business={target} slug={target.slug} lang={lang} profile={profile} busy={busy} onFollow={follow} onSave={favorite} action={accountAction==='seguir'?'follow':accountAction==='guardar'?'favorite':undefined}/>
  <a href={businessLink('/sites/'+target.slug)}>{es?'Visitar negocio':'Visit business'}</a>
 </section>}
 {view==="inicio"&&<section className="mk-profile-discovery-start"><h2>Marketplace</h2>{discoverySearch}</section>}
 {exploring&&<><h1 id="mk-profile-explore-title" className="mk-sr-only" tabIndex={-1}>{es?'Explorar Marketplace':'Explore Marketplace'}</h1>
 {searching&&<div className="mk-applied"><div>{priceRangeLabel(filters,es)&&<span>{priceRangeLabel(filters,es)}</span>}</div><button type="button" onClick={()=>{nearby.clear();applyDiscovery(emptyMarketplaceFilters,false);requestAnimationFrame(()=>queryInput.current?.focus())}}>{es?'Limpiar filtros':'Clear filters'}</button></div>}
 {view!=='explorar-negocios'&&<section hidden={view==='explorar'}><h2>{es?'Ofertas':'Offers'}</h2>{availability.available?<PromotionStream es={es} key={promotionAttempt} layout={view==='explorar-ofertas'?'offers':'data'} selected={view==='explorar-ofertas'?selectedDiscovery:undefined} filters={filters} nearby={nearby.search} directory={directory} accountProfile={profile} onProfile={setProfile} onPosts={setDiscoveryPosts} onAvailability={setPromotionState}/>:availability.notice}</section>}
 {view==='explorar'&&<section className="wf-explore-route" aria-label={es?'Explorar negocios y ofertas':'Explore businesses and offers'}>{directoryLoading?<MarketplaceSkeleton label={es?'Cargando negocios…':'Loading businesses…'}/>:directoryError?<div role="alert"><p>{es?'No se pudo cargar el directorio.':'The directory could not load.'}</p><button type="button" onClick={()=>setDirectoryRetry(a=>a+1)}>{es?'Reintentar':'Retry'}</button></div>:availability.available?<><ExploreResults entries={discoveryEntries} posts={sponsoredPosts} lang={lang} filters={filters} mode={exploreMode} serviceMode={serviceMode} nearby={nearby.search} nearbyControl={{...nearby,request:()=>{applyDiscovery({...filters,municipio:''},false);nearby.request()}}} account directory={directory}/>{promotionState==='loading'&&<p role="status">{es?'Cargando patrocinados…':'Loading sponsored listings…'}</p>}{promotionState==='error'&&<p role="status">{es?'No se pudieron actualizar los patrocinados.':'Could not refresh sponsored listings.'} <button type="button" onClick={()=>{setPromotionState('loading');setPromotionAttempt(n=>n+1)}}>{es?'Reintentar':'Retry'}</button></p>}</>:availability.notice}{directoryTruncated&&<p role="note">{es?'Se muestra una selección limitada del directorio.':'A limited directory selection is shown.'}</p>}</section>}
 {view==='explorar-negocios'&&availability.available&&!directoryError&&<ConsumerFeed all selected={selectedDiscovery} showPrice={hasPriceRange(filters)} searching={searching} lang={lang} profile={profile} directory={searching?discoveryEntries.map(b=>({...b,services:matchingBusinessItems(filters,b)})):directory} busy={busy} loading={directoryLoading} onFollow={follow} onSave={favorite}/>}</>}
 {view==="siguiendo"&&<section id="siguiendo"><ExpandSearch es={es} label={es?'Buscar negocios seguidos':'Search followed businesses'} value={followingQuery} change={setFollowingQuery}/>{!followed.length&&<p role="status">{followingQuery?(es?'Sin coincidencias.':'No matches.'):(es?'Aún no sigues negocios.':'You are not following any businesses yet.')}</p>}{followed.map(({slug,b})=><BusinessRow key={slug} business={b} slug={slug} lang={lang} profile={profile} busy={busy} onFollow={follow} onSave={favorite} action="follow"/>)}</section>}{view==="me-gusta" &&<section id="me-gusta">
 <CollectionTabs es={es} title={es?"Me gusta":"Likes"} first={es?'Productos y servicios':'Products & services'} counts={[profile.likedItems?.length||0,profile.likedPromotions?.length||0]}>
 <CatalogLikes key={user.id} es={es} profile={profile} busy={busy} onProfile={setProfile} remove={ref=>void run(async()=>{const r=await marketplaceRequest('profile',{action:'like_item',...ref,saved:false,revision:profile.revision});setProfile(r.profile)})}/><PromotionStream es={es} collection="likedPromotions" accountProfile={profile} onProfile={setProfile}/></CollectionTabs></section>}{view==="favoritos"&&<section id="favoritos" className="mk-account-favorites"><CollectionTabs es={es} title={es?'Guardados':'Saved'} first={es?'Negocios':'Businesses'} counts={[profile.favorites.length,profile.savedPromotions?.length||0]}>
 <div>{profile.favorites.length===0?<CollectionEmpty icon={Bookmark} es={es} title={es?'Sin negocios guardados':'No saved businesses'}>{es?'Usa el icono de guardar en un negocio para añadirlo aquí.':'Use the save icon on a business to add it here.'}</CollectionEmpty>:<>
 <ExpandSearch es={es} label={es?'Buscar guardados':'Search saved businesses'} value={savedSearch} change={setSavedSearch}/>
 {!savedBusinesses.length&&<p role="status">{es?'Sin resultados':'No matches'}</p>}
 {savedBusinesses.map(({slug,b})=><BusinessRow key={slug} business={b} slug={slug} lang={lang} profile={profile} busy={busy} onFollow={follow} onSave={favorite} action="favorite"/>)}</>}</div>
 <PromotionStream es={es} collection="savedPromotions" accountProfile={profile} onProfile={setProfile}/>
 </CollectionTabs></section>}</>}

 {profileReady&&view==='resenas'&&profile&&<ExperienceReviews key={user?.id} es={es} alias={profile.name}/>}
 {profileReady&&view==="publicidad"&&<section id="mc-campaigns"><MarketplaceAdvertising key={user?.id} external account={user.id} lang={lang}/></section>}
 {['actividad','citas','pedidos'].includes(view)&&profileReady&&<ActivityView lang={lang} view={view} {...activity}/>}
 {view==='puntos'&&profileReady&&<PointsView lang={lang} {...points}/>}
 {view==='perfil'&&profileReady&&profile&&<EditAccount lang={lang} setLang={setLang} profile={profile} busy={busy} error={error} save={saveProfile} onAlerts={()=>setAlerts(true)} security={user.email&&<AccountSecurity panel email={user.email} es={es} token={emailToken}/>} privacy={privacyPanel} signOut={<MarketplaceSignOut lang={lang} busy={busy} onSignOut={signOut}/>}/>}
 {profile?.restricted&&privacyPanel}{(!profileReady||(view!=="perfil"&&error))&&<button className={profileReady&&view==="perfil"?"mk-profile-row":"mk-create-link"} disabled={busy} onClick={()=>setReload(reload+1)}>{es?'Recargar perfil':'Reload profile'}</button>}</section></AccountFrame></div>}
 {directoryError&&view!=='publicidad'&&view!=='explorar'&&<div className="mk-account-message" role="alert"><p>{es?'No pudimos cargar los negocios. Tus favoritos se conservan.':'We could not load businesses. Your favorites are preserved.'}</p><button type="button" onClick={()=>setDirectoryRetry(value=>value+1)}>{es?'Reintentar directorio':'Retry directory'}</button></div>}{message&&<p className="mk-account-message" role="status">{message}</p>}{error&&<p className="mk-account-message" role="alert">{error}</p>}
 </main>{alerts&&<AlertsDialog lang={lang} onClose={()=>setAlerts(false)}/>}{user&&profileReady&&<MarketplaceBottomNav es={es} signedIn base="/" current={accountView?'account':view==='explorar'?'explore':view==='explorar-ofertas'?'offers':view==='explorar-negocios'?'businesses':undefined}/>}</div>
}
function ForgotPassword({lang,setLang}:Props){
 const es=lang==='es'
 const [email,setEmail]=useState(''),[state,setState]=useState('idle')
 async function send(event:FormEvent){
  event.preventDefault();setState('busy')
  try{await requestPasswordRecovery(email.trim());setState('sent')}catch(error){setState((error as {status?:number}).status===429?'limited':'error')}
 }
 return <div className="mk-root mk-consumer-access"><MarketplaceHeader auth lang={lang} setLang={setLang}/>
  <main className="mk-shell mk-account-wrap"><section className="mk-auth-card">
   <h1>{es?'¿Olvidaste tu contraseña?':'Forgot your password?'}</h1>
   <p>{es?'Escribe tu correo para recibir el enlace de recuperación.':'Enter your email to receive a password reset link.'}</p>
   {state==='sent'?<p role="status">{es?'Si existe una cuenta con ese correo, recibirás un enlace para restablecer tu contraseña.':'If an account exists for that email, you will receive a password reset link.'}</p>:
    <form className="mk-auth-form wf-login-form" onSubmit={send}>
     <label><span className="wf-auth-field-caption"><Mail size={16} aria-hidden="true"/>{es?'Correo electrónico':'Email'}</span><input name="email" type="email" value={email} placeholder={es?'Escribe tu correo':'Enter your email'} autoComplete="email" maxLength={320} required onChange={e=>setEmail(e.target.value)}/></label>
     {state==='limited'&&<p role="alert">{es?'Espera unos minutos antes de volver a solicitar el enlace.':'Wait a few minutes before requesting another link.'}</p>}
     {state==='error'&&<p role="alert">{es?'No pudimos procesar la solicitud. Intenta de nuevo más tarde.':'We could not process your request. Please try again later.'}</p>}
     <button disabled={state==='busy'}>{state==='busy'?'…':es?'Enviar correo':'Send email'}</button>
    </form>}
   <div className="mk-auth-links"><a href="/cuenta">{es?'Volver a iniciar sesión':'Back to sign in'}</a><a href="/cuenta?modo=crear">{es?'¿No tienes cuenta? Regístrate':'Don’t have an account? Sign up now'}</a></div>
  </section></main></div>
}
export default function ConsumerPage(props:Props){
 const [emailToken]=useState(()=>new URLSearchParams(window.location.hash.slice(1)).get('email_change_token')||'')
 useEffect(()=>{if(emailToken)history.replaceState(null,'','/cuenta#perfil')},[emailToken])
 const [token]=useState(()=>new URLSearchParams(window.location.hash.slice(1)).get('confirmation_token')||''),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(false)
 useEffect(()=>{if(token)history.replaceState(history.state,'','/cuenta')},[token])
 if(!token&&!emailToken&&new URLSearchParams(location.search).get('modo')==='recuperar')return <ForgotPassword {...props}/>
 if(token&&!confirmed)return <div className="mk-root mk-consumer-access"><MarketplaceHeader auth {...props}/><main className="mk-shell mk-account-wrap"><section className="mk-auth-card"><h1>{props.lang==='es'?'Confirma tu correo':'Confirm your email'}</h1><p>{props.lang==='es'?'Activa tu cuenta para continuar a WebFactory PR.':'Activate your account to continue to WebFactory PR.'}</p><button className="mk-account-button" disabled={busy} onClick={()=>{setBusy(true);setError(false);void marketplaceRequest('register',{action:'confirm',token}).then(result=>{if(result.destination==='business')window.location.replace('/client-admin');else if(result.signedIn)openRegisteredProfile();else setConfirmed(true)}).catch(()=>setError(true)).finally(()=>setBusy(false))}}>{props.lang==='es'?'Confirmar cuenta':'Confirm account'}</button>{error&&<p role="alert">{props.lang==='es'?'El enlace no se pudo verificar. Intenta iniciar sesión o solicita otro enlace.':'The link could not be verified. Try signing in or request another link.'}</p>}<a className="mk-create-link" href="/cuenta">{props.lang==='es'?'Iniciar sesión':'Sign in'}</a></section></main></div>
 return <MfaGate loadingView={<ConsumerAccessLoading {...props}/>}><Account {...props} emailToken={emailToken}/></MfaGate>
}
