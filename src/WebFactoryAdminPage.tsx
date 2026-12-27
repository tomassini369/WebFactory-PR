import {portalSearchKey} from './portal-search'
import {Mail,LockKeyhole as AuthLock,Eye as AuthEye,EyeOff as AuthEyeOff} from 'lucide-react'
import AccountSecurity from './AccountSecurity'
import AccountPassword from './AccountPassword'
import {startVisiblePolling} from './visible-polling'
import {readRememberedEmail, rememberEmail} from './remembered-email'
import {portalAccessCopy} from './portal-access-copy'
import {confirmLeaveDrafts} from './interaction-state'
import MarketplaceModeration from './MarketplaceModeration'
import ConsumerEligibilityReview from './ConsumerEligibilityReview'
import TemplateImportAdmin from './TemplateImportAdmin'
import ContentClaimsConsole from './ContentClaimsConsole'
import Workspace from './glassy-kit/Workspace'
import ChatgptConnection from './ChatgptConnection'
import PortalProfile from './glassy-dashboard/Profile'
import {DashboardProvider} from './glassy-dashboard/Appearance'
import PortalSceneCopy from './PortalSceneCopy'
import PortalLoadingCard from './PortalLoadingCard'
import {PortalAccessHeader,RememberEmailSwitch} from './MarketplaceHeader'
import {usePortalLanguage} from './portal-language'
import {usePortalSession} from './portal-session'
import PortalLoginProgress from './PortalLoginProgress'
import PortalReturnHome from './PortalReturnHome'
import ClientAuthenticatorReset from './ClientAuthenticatorReset'
import { MfaSettings } from './MfaAccess'
import BackupRecovery from './BackupRecovery'
import BackupScheduleHealth from './BackupScheduleHealth'
import ReviewProcessingHealth from './ReviewProcessingHealth'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { acceptInvite, getUser, handleAuthCallback, logout, onAuthChange, type User } from './portal-auth'
import { login, requestPasswordRecovery } from './portal-auth'
import './webfactory-admin.css'
import './webfactory-control-center.css'
import PlatformRevenue from './PlatformRevenue'
import { PortalPanel, PortalPanelProvider } from './PortalPanel'
import { withAuthRetry } from './auth-retry'
import { AdaptiveLogo, ThemeToggle } from './theme'
import { feedback } from './feedback/feedback'
import { BusinessQrPanel } from './BusinessQrPanel'

type ClientRow={siteId:string;slug:string;businessName:string;ownerEmail:string;status:string;revision:number;catalogItems:number;employees:number;stripeStatus:string;calendarConnected:boolean;planName:string;billingModel:string;billingStatus:string;subscriptionStatus:string;templateMode?:string;templateName?:string;templateCategory?:string;templatePath?:string;updatedAt:string;publicPath:string;qrAccent?:string}
type AdminData={generatedAt:string;administrator:{email:string;name:string};summary:Record<string,number>;capacity:{level:string;safeClientCapacity:number;activeClients:number;estimatedOpenings:number;utilizationPercent:number;model:string};resources:{factory?:FactoryUsage|null;netlify:{plan:string;monthlyCredits:number|null;creditsUsed:number|null;utilizationPercent:number|null;productionDeployCreditCost:number;productionDeploysThisMonth:number|null;estimatedDeployCredits:number|null;apiConnected:boolean;apiError:string;source:string;dashboardUrl:string};storage:{clientAssets:number;trackedObjects:number;bytesKnown:boolean};runtime:{deployId:string;deployContext:string;published:boolean;siteName:string;siteUrl:string}};integrations:{configured:number;total:number;configuration:Array<{name:string;configured:boolean}>};subscriptionBilling:{tierPricesConfigured?:boolean;enabled:boolean;stripeSecretConfigured:boolean;priceConfigured:boolean;webhookConfigured:boolean;missing:string[];ready:boolean};operations:{transactionStatuses:Record<string,number>;stripeWebhookEvents:number;clientWebhookEvents:number;pendingTransactions:Array<{transactionId:string;siteId:string;kind:string;status:string;updatedAt:string}>};clients:ClientRow[]}
type Tab='connections'|'profile'|'appearance'|'overview'|'clients'|'operations'|'resources'
type Language='es'|'en'

const adminCopy={
  es:{loginTitle:portalAccessCopy.admin.es.title,loginText:portalAccessCopy.admin.es.text,password:'Contraseña',enter:portalAccessCopy.admin.es.enter,checking:'Verificando…',forgot:'¿Olvidaste tu contraseña?',sent:'Si existe una cuenta con ese email, recibirás un enlace para restablecer la contraseña.',overview:'Resumen',clients:'Clientes',operations:'Operaciones',resources:'Recursos',logout:'Cerrar sesión',viewSite:'Ver WebFactory ↗',general:'Estado general',clientsTitle:'Clientes y tiendas',operationsTitle:'Salud operacional',resourcesTitle:'Recursos y capacidad',updated:'Actualizado',refresh:'Actualizar datos',refreshing:'Actualizando…',metrics:'Métricas operacionales',published:'Publicados',setup:'Configuración pendiente',activeSubs:'Suscripciones activas',pastDue:'Pagos vencidos'},
  en:{loginTitle:portalAccessCopy.admin.en.title,loginText:portalAccessCopy.admin.en.text,password:'Password',enter:portalAccessCopy.admin.en.enter,checking:'Checking…',forgot:'Forgot password?',sent:'If an account exists with that email, you will receive a password reset link.',overview:'Overview',clients:'Clients',operations:'Operations',resources:'Resources',logout:'Sign out',viewSite:'View WebFactory ↗',general:'General status',clientsTitle:'Clients and stores',operationsTitle:'Operational health',resourcesTitle:'Resources and capacity',updated:'Updated',refresh:'Refresh data',refreshing:'Refreshing…',metrics:'Operational metrics',published:'Published',setup:'Setup pending',activeSubs:'Active subscriptions',pastDue:'Past due'}
}


const api=(signal?:AbortSignal)=>withAuthRetry(async()=>{const response=await fetch('/.netlify/functions/webfactory-admin-overview',{credentials:'include',cache:'no-store',signal});const result=await response.json();if(!response.ok||result.ok===false)throw new Error(result.message||'No se pudo cargar el Control Center.');return result as AdminData})
const createTrialInvite=(email:string)=>withAuthRetry(async()=>{const response=await fetch('/.netlify/functions/create-trial-invite',{method:'POST',credentials:'include',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({email})});const result=await response.json();if(!response.ok||result.ok===false)throw new Error(result.message||'The trial invitation could not be sent.');return result as {email:string;expiresAt:string}})
const createComplimentaryInvite=(email:string)=>withAuthRetry(async()=>{const response=await fetch('/.netlify/functions/create-complimentary-invite',{method:'POST',credentials:'include',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({email})});const result=await response.json();if(!response.ok||result.ok===false)throw new Error(result.message||'The complimentary invitation could not be sent.');return result})
const deleteClientSite=(siteId:string,confirmation:string)=>withAuthRetry(async()=>{const response=await fetch('/.netlify/functions/admin-delete-client-site',{method:'POST',credentials:'include',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId,confirmation})});const result=await response.json();if(!response.ok||result.ok===false)throw new Error(result.message||'The client page could not be deleted.');return result})
const revokeComplimentary=(siteId:string)=>withAuthRetry(async()=>{const response=await fetch('/.netlify/functions/manage-complimentary-access',{method:'POST',credentials:'include',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId,action:'revoke'})});const result=await response.json();if(!response.ok||result.ok===false)throw new Error(result.message||'Complimentary access could not be revoked.');return result})
const date=(value:string)=>value?new Intl.DateTimeFormat('es-PR',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value)):'—'
const statusLabel=(value:string)=>value.replaceAll('_',' ').toLowerCase()

async function downloadBackup(url:string,fallbackName:string){
  const response=await withAuthRetry(()=>fetch(url,{credentials:'include',cache:'no-store'}));
  if(!response.ok){
    let message='Backup download failed.';
    try{const result=await response.json();message=result.message||message}catch{}
    throw new Error(message)
  }
  const blob=await response.blob();
  const disposition=response.headers.get('Content-Disposition')||'';
  const match=disposition.match(/filename="?([^";]+)"?/i);
  const filename=match?.[1]||fallbackName;
  const objectUrl=URL.createObjectURL(blob);
  const anchor=document.createElement('a');
  anchor.href=objectUrl;
  anchor.download=filename;
  anchor.style.display='none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(()=>URL.revokeObjectURL(objectUrl),15000)
}

function AdminLogin({onLogin,lang,setLang}:{onLogin:(user:User)=>Promise<void>;lang:Language;setLang:(v:Language)=>void}){
  const rememberedEmail=readRememberedEmail('admin');const [email,setEmail]=useState(rememberedEmail);const [password,setPassword]=useState('');const [showPassword,setShowPassword]=useState(false);const [rememberMe,setRememberMe]=useState(Boolean(rememberedEmail));const [error,setError]=useState('');const [busy,setBusy]=useState(false);const [sent,setSent]=useState(false);const t=adminCopy[lang]
  const submit=async(event:FormEvent)=>{event.preventDefault();setBusy(true);setError('');try{rememberEmail('admin',email,rememberMe);const current=await login(email,password);await onLogin(current)}catch{setError(lang==='es'?'No se pudo iniciar sesión. Revisa tus datos o inténtalo más tarde.':'Could not sign in. Check your details or try again later.')}finally{setBusy(false)}}
  const recover=async()=>{if(!email)return setError(lang==='es'?'Escribe primero tu email.':'Enter your email first.');setBusy(true);setError('');setSent(false);try{await requestPasswordRecovery(email);setSent(true)}catch{setError(lang==='es'?'No se pudo solicitar el enlace. Revisa tu conexión e inténtalo de nuevo.':'Could not request the link. Check your connection and try again.')}finally{setBusy(false)}}
  return <main className="wfa-login-page wf-unified-access"><PortalAccessHeader lang={lang} setLang={setLang}/><PortalSceneCopy lang={lang}/><section className="wfa-login portal-login-card" translate="no"><AdaptiveLogo alt="WebFactory PR"/><small>CONTROL CENTER</small><h1>{t.loginTitle}</h1><p>{t.loginText}</p><form className="wf-login-form" onSubmit={submit}><label><span className="wf-auth-field-caption"><Mail size={16} aria-hidden="true"/>Email</span><input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" required/></label><label><span className="wf-auth-field-caption"><AuthLock size={16} aria-hidden="true"/>{t.password}</span><span className="portal-password-field"><input type={showPassword?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required/><button type="button" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?(lang==='es'?'Ocultar contraseña':'Hide password'):(lang==='es'?'Ver contraseña':'View password')}>{showPassword?<AuthEyeOff size={19} aria-hidden="true"/>:<AuthEye size={19} aria-hidden="true"/>}</button></span></label><RememberEmailSwitch es={lang==='es'} checked={rememberMe} onChange={setRememberMe} disabled={busy}/><button disabled={busy} aria-busy={busy}>{busy?<PortalLoginProgress label={t.checking}/>:t.enter}</button></form><button className="wfa-text-button" disabled={busy} onClick={recover}>{t.forgot}</button>{sent&&<div className="wfa-alert success" role="status">{t.sent}</div>}{error&&<div className="wfa-alert danger" role="alert">{error}</div>}</section></main>
}

function Meter({value,label}:{value:number;label:string}){return <div className="wfa-meter"><div><span>{label}</span><b>{value}%</b></div><i><em style={{width:`${Math.min(100,Math.max(0,value))}%`}}/></i></div>}
function Stat({label,value,note}:{label:string;value:string|number;note:string}){return <article className="wfa-stat"><span>{label}</span><strong>{value}</strong><small>{note}</small></article>}
function Badge({value}:{value:string}){const clean=value.toLowerCase();const kind=['active','published','live','in_production','completed'].includes(clean)?'good':['failed','critical','suspended','past_due'].includes(clean)?'bad':'pending';return <span className={`wfa-badge ${kind}`}>{statusLabel(value)}</span>}

export default function WebFactoryAdminPage(){
  const initialSession=usePortalSession()
  const [accessReady,setAccessReady]=useState(false)
  const [menuOpen,setMenuOpen]=useState(false);const [lang,setLang]=usePortalLanguage();const [user,setUser]=useState<User|null>(initialSession||null);const [data,setData]=useState<AdminData|null>(null);const [loading,setLoading]=useState(initialSession!==null);const [refreshing,setRefreshing]=useState(false);const [error,setError]=useState('');const [actionMessage,setActionMessage]=useState('');const [tab,setTab]=useState<Tab>(()=>new URLSearchParams(location.search).get('seccion')==='connections'?'connections':'overview');const [query,setQuery]=useState('');const [inviteToken,setInviteToken]=useState('');const [repeatSecret,setRepeatSecret]=useState('');const [newPassword,setNewPassword]=useState('');const [acceptingInvite,setAcceptingInvite]=useState(false);const [provisioning,setProvisioning]=useState(false);const [revoking,setRevoking]=useState('');const [deleting,setDeleting]=useState('');const [qrClient,setQrClient]=useState<ClientRow|null>(null);const [newClient,setNewClient]=useState({ownerEmail:'',accessType:'trial'})
  const navigate=(next:Tab)=>{if(next!==tab&&!confirmLeaveDrafts())return false;setTab(next);setMenuOpen(false);document.querySelector('.gd-admin-work')?.scrollTo({top:0,behavior:'instant'})}
  const lastOverviewLoad=useRef(0)
  const load=async(silent=false,signal?:AbortSignal)=>{
    lastOverviewLoad.current=Date.now()
    if(!silent)setRefreshing(true)
    setError('')
    try{
      const overview=await api(signal)
      if(!signal?.aborted)setData(overview)
    }catch(e){
      if(!signal?.aborted)setError(e instanceof Error?e.message:'No se pudo cargar el Control Center.')
    }finally{
      if(!signal?.aborted){setRefreshing(false);setAccessReady(true)}
    }
  }
  useEffect(()=>{document.title='WebFactory Control Center';let active=true;const unsubscribe=onAuthChange((_event,current)=>{if(!active)return;setUser(current);if(!current){setAccessReady(false);setData(null);setError('');setActionMessage('')}else if(_event==='login_remote'){void load().catch(()=>setError('Unable to refresh administrative access.'))}});(async()=>{try{const callback=await handleAuthCallback();if(!active)return;if(callback?.type==='invite'&&callback.token){setInviteToken(callback.token);return}const current=initialSession!==undefined?initialSession:await getUser();if(!active)return;setUser(current);if(current)await load()}catch(e){if(active)setError(e instanceof Error?e.message:'No se pudo abrir el Control Center.')}finally{if(active)setLoading(false)}})();return()=>{active=false;unsubscribe()}},[])
  useEffect(()=>{
    if(!user?.id)return
    const interval=5*60*1000
    const polling=startVisiblePolling(async signal=>{
      if(Date.now()-lastOverviewLoad.current>=interval)await load(true,signal)
    },interval,{immediate:false})
    return polling.stop
  },[user?.id])
  const clients=useMemo(()=>{const term=portalSearchKey(query);return !term?(data?.clients||[]):(data?.clients||[]).filter(client=>[client.businessName,client.ownerEmail,client.slug,client.siteId].some(value=>portalSearchKey(value ?? "").includes(term)))},[data,query])
  const signOut=async()=>{try{await logout();setUser(null);setData(null);setError('')}catch{setError(lang==='es'?'No se pudo confirmar el cierre de sesión. Inténtalo de nuevo.':'Sign out could not be confirmed. Please try again.')}}
  const createAccess=async(event:FormEvent)=>{event.preventDefault();setProvisioning(true);setError('');setActionMessage('');try{if(newClient.accessType==='complimentary'){await createComplimentaryInvite(newClient.ownerEmail);setActionMessage(lang==='es'?'Invitación gratuita enviada. El invitado completará su negocio directamente en el Builder.':'Complimentary invitation sent. The invitee will complete the business directly in the Builder.')}else{const result=await createTrialInvite(newClient.ownerEmail);setActionMessage(lang==='es'?`Invitación de prueba enviada a ${result.email}. El destinatario completará su website en el Builder; el trial comienza al activarlo desde el portal.`:`Trial invitation sent to ${result.email}. The invitee will complete the website in Builder; the trial starts when activated from the portal.`)}setNewClient({...newClient,ownerEmail:''});feedback.success()}catch(e){setError(e instanceof Error?e.message:(lang==='es'?'No se pudo crear el acceso.':'The access could not be created.'));feedback.error()}finally{setProvisioning(false)}}
  const deletePage=async(client:ClientRow)=>{const confirmation=window.prompt(lang==='es'?`Eliminar permanentemente ${client.businessName}. Escribe DELETE PAGE para confirmar.`:`Permanently delete ${client.businessName}. Type DELETE PAGE to confirm.`);if(confirmation!=='DELETE PAGE')return;setDeleting(client.siteId);setError('');setActionMessage('');try{await deleteClientSite(client.siteId,confirmation);setActionMessage(lang==='es'?`Página ${client.businessName} eliminada permanentemente.`:`${client.businessName} was permanently deleted.`);await load(true);feedback.success()}catch(e){setError(e instanceof Error?e.message:(lang==='es'?'No se pudo eliminar la página.':'The page could not be deleted.'));feedback.error()}finally{setDeleting('')}}
  const revokeAccess=async(client:ClientRow)=>{const confirmed=window.confirm(lang==='es'?`¿Revocar el acceso gratuito de ${client.businessName}? El website se ocultará hasta que seleccione una suscripción pagada.`:`Revoke complimentary access for ${client.businessName}? The website will be hidden until a paid subscription is selected.`);if(!confirmed)return;setRevoking(client.siteId);setError('');setActionMessage('');try{await revokeComplimentary(client.siteId);setActionMessage(lang==='es'?'Acceso gratuito revocado. La cuenta y sus datos se conservaron; ahora requiere una suscripción pagada.':'Complimentary access revoked. The account and its data were preserved; a paid subscription is now required.');await load(true)}catch(e){setError(e instanceof Error?e.message:(lang==='es'?'No se pudo revocar el acceso.':'The access could not be revoked.'))}finally{setRevoking('')}}
  const acceptAdminInvite=async()=>{if(newPassword!==repeatSecret)return setError(lang==='es'?'Las contraseñas no coinciden.':'Passwords do not match.');if(Array.from(newPassword).length<8)return setError(lang==='es'?'Usa una contraseña de al menos 8 caracteres.':'Use a password of at least 8 characters.');setAcceptingInvite(true);setError('');try{const invited=await acceptInvite(inviteToken,newPassword);if(!invited.email)throw new Error(lang==='es'?'La invitación no contiene un email válido.':'The invitation does not contain a valid email.');const current=invited;setInviteToken('');setNewPassword('');setUser(current);await load()}catch(e){setError(e instanceof Error?e.message:(lang==='es'?'No se pudo activar el acceso administrativo.':'Administrative access could not be activated.'))}finally{setAcceptingInvite(false)}}
  if(loading)return <PortalLoadingCard lang={lang} setLang={setLang}/>
  if(inviteToken)return <main className="wfa-login-page wf-unified-access"><PortalAccessHeader lang={lang} setLang={setLang}/><PortalSceneCopy lang={lang}/><section className="wfa-login portal-login-card" translate="no"><AdaptiveLogo alt="WebFactory PR"/><small>{lang==='es'?'ACTIVACIÓN SEGURA':'SECURE ACTIVATION'}</small><h1>{lang==='es'?'Establece tu contraseña.':'Set your password.'}</h1><p>{lang==='es'?'Crea la contraseña privada para acceder al Centro Administrativo de WebFactory.':'Create the private password for the WebFactory Administrative Center.'}</p><AccountPassword es={lang==='es'} name="newPassword" label={lang==='es'?'Nueva contraseña':'New password'} fresh hint value={newPassword} onChange={setNewPassword}/><AccountPassword es={lang==='es'} name="repeatPassword" label={lang==='es'?'Confirmar contraseña':'Confirm password'} fresh value={repeatSecret} onChange={setRepeatSecret}/><button onClick={acceptAdminInvite} disabled={acceptingInvite}>{acceptingInvite?(lang==='es'?'Activando…':'Activating…'):(lang==='es'?'Activar acceso administrativo':'Activate administrative access')}</button>{error&&<div className="wfa-alert danger" role="alert">{error}</div>}</section></main>
  if(!user)return <AdminLogin lang={lang} setLang={setLang} onLogin={async current=>{setUser(current);await load()}}/>
  if(!data&&(!accessReady||refreshing))return <PortalLoadingCard lang={lang} setLang={setLang}/>
  if(!data)return <main className="wfa-login-page"><PortalSceneCopy lang={lang}/><section className="wfa-login portal-login-card" translate="no"><PortalReturnHome lang={lang}/><AdaptiveLogo alt="WebFactory PR"/><h1>{lang==='es'?'Acceso no disponible':'Access unavailable'}</h1><p>{lang==='es'?'Cuenta conectada:':'Signed-in account:'} <strong>{user.email}</strong></p><div className="wfa-alert danger">{error||(lang==='es'?'No pudimos cargar la información administrativa.':'We could not load the administrative information.')}</div><button onClick={()=>load()}>{lang==='es'?'Intentar nuevamente':'Try again'}</button><button className="wfa-text-button" onClick={signOut}>{lang==='es'?'Cerrar sesión':'Sign out'}</button></section></main>

  const s=data.summary;const t=adminCopy[lang];const capacityLabel={healthy:lang==='es'?'Saludable':'Healthy',watch:lang==='es'?'Observación':'Watch',warning:lang==='es'?'Precaución':'Warning',critical:lang==='es'?'Crítico':'Critical'}[data.capacity.level]||data.capacity.level
  return <DashboardProvider lang={lang} key={user.id} userId={user.id} name={data.administrator.name}><PortalPanelProvider lang={lang}><main className={`gd-admin-dashboard gd-dashboard ${menuOpen?'wfa-menu-open':''}`}>
    <Workspace noticeScope={JSON.stringify([user.id])} error={error} notice={actionMessage} overview={{
       role:lang==='es'?'Administrador':'Administrator',timezone:'America/Puerto_Rico',
       tiles:[
         {id:'clients',amount:s.publishedSites||0,total:s.clients||0,caption:t.published},
         {id:'resources',amount:data.integrations.configured,total:data.integrations.total,caption:lang==='es'?'Configuradas':'Configured'},
         {id:'operations',amount:data.operations.pendingTransactions.length,total:Math.max(data.operations.pendingTransactions.length,Object.values(data.operations.transactionStatuses).reduce((a,b)=>a+b,0)),caption:lang==='es'?'Pendientes':'Pending'}
       ],
       activity:data.clients.map(c=>({id:c.siteId,module:'clients',title:c.businessName||c.slug,description:c.planName||c.status,date:c.updatedAt}))
     }} lang={lang} activeItem={tab} name={data.administrator.name} email={data.administrator.email} isExpanded={menuOpen} onExpandedChange={setMenuOpen} navigationId="wfa-admin-navigation" mobileToggleClass="wfa-menu-toggle" primaryItemIds={["overview","clients","operations","resources"]}
      groups={[
        {title:lang==='es'?'Administración':'Administration',items:[
          {id:'overview',label:t.overview,icon:0},
          {id:'clients',label:t.clients,icon:3},
          {id:'operations',label:t.operations,icon:4}
        ]},
        {title:lang==='es'?'Plataforma':'Platform',items:[
          {id:'resources',label:t.resources,icon:6},
          {id:'connections',label:lang==='es'?'Conexiones':'Connections',icon:2}
        ]},
        {title:lang==='es'?'Mi cuenta':'My account',items:[
          {id:'profile',label:lang==='es'?'Mi perfil':'My profile'},
          {id:'appearance',label:lang==='es'?'Personalización':'Personalization'}
        ]},
      ]}
      loadNotifications={async signal=>{
        const fresh=await api(signal);
        if(signal.aborted)return [];
        setData(fresh);
        return fresh.clients.map(client=>({id:client.siteId,module:'clients',title:client.businessName||client.slug,
          description:lang==='es'?'Negocio actualizado':'Business updated',date:client.updatedAt}));
      }}
      onNavigate={(value,recordId)=>{if(navigate(value as Tab)===false)return false;if(recordId)setQuery(recordId)}} onLogout={signOut} logoutLabel={t.logout}
      links={[{id:'website-link',label:t.viewSite,href:'/',external:true}]}
      controls={<><div className="portal-language"><button className={lang==='en'?'active':''} onClick={()=>setLang('en')}>EN</button><button className={lang==='es'?'active':''} onClick={()=>setLang('es')}>ES</button><ThemeToggle segmented lang={lang}/></div></>}>
    <section id="wfa-admin-navigation-content" tabIndex={-1} className="gd-admin-work gd-content"><header className="wfa-top"><div><small>WEBFACTORY · PLATFORM CONTROL CENTER</small><h1>{['profile','appearance'].includes(tab)?(lang==='es'?'Mi perfil':'My profile'):tab==='connections'?(lang==='es'?'Conexiones':'Connections'):tab==='overview'?t.general:tab==='clients'?t.clientsTitle:tab==='operations'?t.operationsTitle:t.resourcesTitle}</h1><p>{lang==='es'?'Tu plataforma, bajo control.':'Your platform, under control.'}</p><span className="wfa-updated">{t.updated} {date(data.generatedAt)}</span></div><button onClick={()=>load()} disabled={refreshing}>{refreshing?t.refreshing:t.refresh}</button></header>{error&&<div className="wfa-alert danger" role="alert">{error}</div>}{actionMessage&&<div className="wfa-alert success">{actionMessage}</div>}
      {['profile','appearance'].includes(tab)&&<PortalProfile key={tab} lang={lang} email={user.email||''} business="WebFactory PR" role="admin" initialSection={tab==='appearance'?'preferences':'details'} security={<><AccountSecurity es={lang==='es'} email={user.email||''} returnTo="/webfactory-admin/"/><MfaSettings lang={lang}/></>}/>}
      {tab==='overview'&&<><div className="wf-operational-reports"><PortalPanel className="v5-board"><header><h2>{t.general}</h2></header><section className="wfa-stats"><Stat label={lang==='es'?'Clientes':'Clients'} value={s.clients} note={`${s.publishedSites} ${lang==='es'?'publicados':'published'}`}/><Stat label={lang==='es'?'Registros de comercio':'Commerce records'} value={s.commerceRecords||0} note={lang==='es'?'Órdenes, bookings y pagos actuales':'Current orders, bookings and payments'}/><Stat label={lang==='es'?'Stripe conectado':'Stripe connected'} value={`${s.connectedStripe}/${s.clients}`} note={lang==='es'?'Cuentas listas':'Accounts ready'}/><Stat label={lang==='es'?'Bloqueos':'Blockers'} value={s.blockers} note={lang==='es'?'Requieren revisión':'Need review'}/></section><section className="wfa-quick-actions" aria-label={lang==='es'?'Accesos rápidos':'Quick actions'}>{([['clients',lang==='es'?'Gestionar clientes':'Manage clients',lang==='es'?'Tiendas e invitaciones':'Stores and invitations'],['operations',lang==='es'?'Revisar operaciones':'Review operations',lang==='es'?'Pagos y transacciones':'Payments and transactions'],['resources',lang==='es'?'Ver recursos':'View resources',lang==='es'?'Integraciones y backups':'Integrations and backups']] as Array<[Tab,string,string]>).map(([id,label,note])=><button type="button" key={id} onClick={()=>navigate(id)}><AdminIcon tab={id}/><span><strong>{label}</strong><small>{note}</small></span><span aria-hidden="true">↗</span></button>)}</section></PortalPanel><PortalPanel className="wfa-card wfa-chart-card v5-info"><header><div><small>{t.metrics.toUpperCase()}</small><h2>{lang==='es'?'Distribución actual':'Current distribution'}</h2></div></header><MetricBars rows={[[t.published,s.publishedSites||0],[t.setup,s.setupPending||0],[t.activeSubs,s.activeSubscriptions||0],[t.pastDue,s.pastDueSubscriptions||0]]}/></PortalPanel><PortalPanel className="wfa-card capacity v5-calendar"><header><div><small>{lang==='es'?'CAPACIDAD DE INCORPORACIÓN':'ONBOARDING CAPACITY'}</small><h2>{capacityLabel}</h2></div><span className={`wfa-health ${data.capacity.level}`}/></header><Meter value={data.capacity.utilizationPercent} label={lang==='es'?'Clientes registrados vs. límite seguro':'Registered clients vs. safe capacity'}/><div className="wfa-capacity-numbers"><div><strong>{data.capacity.estimatedOpenings}</strong><span>{lang==='es'?'espacios estimados':'estimated openings'}</span></div><div><strong>{data.capacity.safeClientCapacity}</strong><span>{lang==='es'?'límite operativo inicial':'initial operating limit'}</span></div></div><p>{data.capacity.model}</p></PortalPanel><PortalPanel className="wfa-card v5-inbox"><header><div><small>{lang==='es'?'INTEGRACIONES':'INTEGRATIONS'}</small><h2>{data.integrations.configured} {lang==='es'?'de':'of'} {data.integrations.total}</h2></div></header><div className="wfa-checks">{data.integrations.configuration.map(item=><div key={item.name}><i className={item.configured?'ready':''}/><span>{item.name}</span><b>{item.configured?(lang==='es'?'Lista':'Ready'):(lang==='es'?'Pendiente':'Pending')}</b></div>)}</div></PortalPanel></div><PlatformRevenue lang={lang} refreshKey={data.generatedAt}/><BusinessQrPanel businessName="WebFactory PR" lang={lang}/><PortalPanel className="wfa-card"><header><div><small>{lang==='es'?'CLIENTES RECIENTES':'RECENT CLIENTS'}</small><h2>{lang==='es'?'Actividad de tiendas':'Store activity'}</h2></div><button onClick={()=>navigate('clients')}>{lang==='es'?'Ver todos':'View all'}</button></header><ClientTable clients={data.clients.slice(0,6)} lang={lang} onShowQr={setQrClient} onDelete={deletePage} deleting={deleting}/></PortalPanel></>}
      {tab==='clients'&&<>
        <PortalPanel className="wfa-card wfa-provision">
          <header><div><small>{lang==='es'?'INVITACIÓN PRIVADA':'PRIVATE INVITATION'}</small><h2>{newClient.accessType==='complimentary'?(lang==='es'?'Otorgar acceso exclusivo gratuito':'Grant exclusive complimentary access'):(lang==='es'?'Invitar a una prueba gratuita':'Invite to a free trial')}</h2></div></header>
          <p>{newClient.accessType==='complimentary'?(lang==='es'?'Envía solo el email. La persona recibirá un enlace privado al Builder, creará su propio negocio y obtendrá todos los servicios de WebFactory sin cargos mientras el acceso complimentary permanezca activo.':'Enter only the email. The invitee receives a private Builder link, creates the business, and receives all WebFactory services at no charge while complimentary access remains active.'):(lang==='es'?'Envía un enlace privado al email designado. La persona completará los datos del negocio y su website en el Builder; la prueba comienza cuando active el trial desde su portal.':'Send a private link to the designated email. The invitee completes the business and website details in Builder; the trial starts when they activate the trial from their portal.')}</p>
          <form onSubmit={createAccess}>
            <label>{lang==='es'?'Tipo de acceso':'Access type'}<select value={newClient.accessType} onChange={e=>setNewClient({...newClient,accessType:e.target.value})}><option value="trial">{lang==='es'?'Prueba gratuita':'Free trial'}</option><option value="complimentary">{lang==='es'?'Acceso exclusivo · Gratis sin vencimiento':'Exclusive access · Complimentary, no expiration'}</option></select></label>
            <label>{lang==='es'?'Email de la persona invitada':'Invitee email'}<input type="email" value={newClient.ownerEmail} onChange={e=>setNewClient({...newClient,ownerEmail:e.target.value})} required/></label>
            <button disabled={provisioning}>{provisioning?(lang==='es'?'Enviando…':'Sending…'):newClient.accessType==='complimentary'?(lang==='es'?'Enviar invitación gratuita':'Send complimentary invitation'):(lang==='es'?'Enviar invitación de prueba':'Send trial invitation')}</button>
          </form>
        </PortalPanel>
        <PortalPanel className="wfa-card wf-directory"><header><div><small>{lang==='es'?'DIRECTORIO MULTI-CLIENTE':'MULTI-CLIENT DIRECTORY'}</small><h2>{clients.length} {lang==='es'?(clients.length===1?'tienda':'tiendas'):(clients.length===1?'store':'stores')}</h2></div><input type="search" aria-label={lang==='es'?'Buscar clientes':'Search clients'} className="wfa-search" placeholder={lang==='es'?'Buscar negocio, email o enlace':'Search business, email, or link'} value={query} onChange={e=>setQuery(e.target.value)}/></header><ClientTable clients={clients} lang={lang} onShowQr={setQrClient} onRevoke={revokeAccess} revoking={revoking} onDelete={deletePage} deleting={deleting}/></PortalPanel>
      </>}
      {tab==='operations'&&<><section className="wfa-stats"><Stat label={lang==='es'?'Eventos Stripe':'Stripe events'} value={data.operations.stripeWebhookEvents} note={lang==='es'?'Billing de suscripciones':'Subscription billing'}/><Stat label={lang==='es'?'Eventos de clientes':'Client events'} value={data.operations.clientWebhookEvents} note="Stripe Connect"/><Stat label={lang==='es'?'Transacciones pendientes':'Pending transactions'} value={data.operations.pendingTransactions.length} note="Commerce runtime"/></section><div className="wfa-grid"><StatusCard title={lang==='es'?'Estados de transacciones':'Transaction statuses'} values={data.operations.transactionStatuses} lang={lang}/></div><PortalPanel className="wfa-card"><header><div><small>{lang==='es'?'ATENCIÓN OPERACIONAL':'OPERATIONAL ATTENTION'}</small><h2>{lang==='es'?'Procesos que necesitan revisión':'Processes that need review'}</h2></div></header>{data.operations.pendingTransactions.length===0?<div className="wfa-empty good">{lang==='es'?'No encontramos transacciones pendientes.':'No pending transactions found.'}</div>:<div className="wfa-issues">{data.operations.pendingTransactions.map(item=><article key={item.transactionId}><div><strong>{item.kind}</strong><span>{item.transactionId}</span></div><Badge value={item.status}/><time>{date(item.updatedAt)}</time></article>)}</div>}</PortalPanel></>}
      {tab==='connections'&&<ChatgptConnection key={user.id} lang={lang}/>}
      {tab==='resources'&&<><TemplateImportAdmin key={user.id} lang={lang}/><MarketplaceModeration lang={lang}/><ContentClaimsConsole lang={lang}/><ConsumerEligibilityReview lang={lang}/><ClientAuthenticatorReset lang={lang} sites={data.clients}/><ReviewProcessingHealth lang={lang}/><ReviewProcessingHealth lang={lang} kind="bookings"/><BackupScheduleHealth lang={lang} sites={data.clients}/><BackupRecovery lang={lang} enabled={data.resources.runtime.deployContext==='deploy-preview'&&!data.resources.runtime.published}/><ResourcesTab data={data} lang={lang}/></>}
      {qrClient&&<div className="business-qr-modal" role="dialog" aria-modal="true" aria-label={lang==='es'?'Código QR del negocio':'Business QR code'} onClick={event=>{if(event.target===event.currentTarget)setQrClient(null)}}><BusinessQrPanel siteId={qrClient.siteId} slug={qrClient.slug} businessName={qrClient.businessName} lang={lang} revision={qrClient.revision} accent={qrClient.qrAccent||'#3C86F6'} onClose={()=>setQrClient(null)}/></div>}
    </section>
    </Workspace>
  </main></PortalPanelProvider></DashboardProvider>
}

function ClientTable({clients,lang,onShowQr,onRevoke,revoking,onDelete,deleting}:{clients:ClientRow[];lang:Language;onShowQr?:(client:ClientRow)=>void;onRevoke?:(client:ClientRow)=>void;revoking?:string;onDelete?:(client:ClientRow)=>void;deleting?:string}){
  const [expanded,setExpanded]=useState<string|null>(null)
  const columns=lang==='es'
    ? ['Negocio','Estado','Plantilla','Plan','Integraciones','Contenido','Actualizado','Acciones']
    : ['Business','Status','Template','Plan','Integrations','Content','Updated','Actions']
  return <div className="wfa-table-wrap" role="region" tabIndex={0} aria-label={lang==='es'?'Directorio de clientes':'Client directory'}>
    <table role="table"><thead role="rowgroup"><tr role="row">{columns.map(label=><th role="columnheader" scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody role="rowgroup">{clients.map(client=>{const complimentary=client.billingModel==='complimentary';const planLabel=complimentary?(lang==='es'?'Acceso gratuito':'Complimentary access'):(lang==='es'?'Suscripción':'Subscription');return <tr role="row" key={client.siteId} tabIndex={-1} data-notice-id={client.siteId} data-expanded={expanded===client.siteId}>
      <td role="cell"><span className="wf-cell-label" aria-hidden="true">{columns[0]}</span><strong>{client.businessName}</strong><span>{client.ownerEmail||client.slug}</span></td>
      <td role="cell"><span className="wf-cell-label" aria-hidden="true">{columns[1]}</span><Badge value={client.status}/></td>
      <td role="cell"><span className="wf-cell-label" aria-hidden="true">{columns[2]}</span><strong>{client.templateMode==='template_base'?(client.templateName||'Template'):'Custom'}</strong><span>{client.templateCategory||''}</span>{client.templatePath&&<a href={client.templatePath} target="_blank">{lang==='es'?'Ver Template':'View Template'} ↗</a>}</td>
      <td role="cell"><span className="wf-cell-label" aria-hidden="true">{columns[3]}</span><strong>{planLabel}</strong>{!complimentary&&<span>{statusLabel(client.billingModel==='subscription'?client.subscriptionStatus:client.billingStatus)}</span>}
        <button className="wf-client-toggle" type="button" aria-expanded={expanded===client.siteId} onClick={()=>setExpanded(expanded===client.siteId?null:client.siteId)}>
          {expanded===client.siteId?(lang==='es'?'Ocultar detalles':'Hide details'):(lang==='es'?'Detalles y acciones':'Details and actions')}
        </button></td>
      <td role="cell"><span className="wf-cell-label" aria-hidden="true">{columns[4]}</span><span>Stripe: {client.stripeStatus?statusLabel(client.stripeStatus):'—'}</span><span>Calendar: {client.calendarConnected?(lang==='es'?'conectado':'connected'):(lang==='es'?'pendiente':'pending')}</span></td>
      <td role="cell"><span className="wf-cell-label" aria-hidden="true">{columns[5]}</span><span>{client.catalogItems} {lang==='es'?(client.catalogItems===1?'artículo':'artículos'):(client.catalogItems===1?'item':'items')}</span><span>{client.employees} {lang==='es'?(client.employees===1?'empleado':'empleados'):(client.employees===1?'employee':'employees')}</span></td>
      <td role="cell"><span className="wf-cell-label" aria-hidden="true">{columns[6]}</span>{date(client.updatedAt)}</td>
      <td role="cell"><span className="wf-cell-label" aria-hidden="true">{columns[7]}</span><div className="wfa-row-actions">{onShowQr&&<button type="button" onClick={()=>onShowQr(client)}>QR</button>}{client.publicPath&&<a href={client.publicPath} target="_blank">{lang==='es'?'Abrir':'Open'} ↗</a>}<button type="button" onClick={()=>downloadBackup(`/.netlify/functions/export-client-site-backup?siteId=${encodeURIComponent(client.siteId)}`,`webfactory-${client.siteId}-backup.json`).catch(error=>window.alert(error instanceof Error?error.message:'Backup download failed.'))}>{lang==='es'?'Backup':'Backup'} ↓</button>{complimentary&&onRevoke&&<button className="danger" disabled={revoking===client.siteId||deleting===client.siteId} onClick={()=>onRevoke(client)}>{revoking===client.siteId?(lang==='es'?'Revocando…':'Revoking…'):(lang==='es'?'Revocar acceso':'Revoke access')}</button>}{onDelete&&<button className="danger" disabled={deleting===client.siteId||revoking===client.siteId} onClick={()=>onDelete(client)}>{deleting===client.siteId?(lang==='es'?'Eliminando…':'Deleting…'):(lang==='es'?'Eliminar página':'Delete Page')}</button>}</div></td></tr>})}</tbody></table>{clients.length===0&&<div role="status" className="wfa-empty">{lang==='es'?'No hay tiendas que coincidan con la búsqueda.':'No stores match your search.'}</div>}</div>}
function StatusCard({title,values,lang}:{title:string;values:Record<string,number>;lang:Language}){const rows=Object.entries(values).sort((a,b)=>b[1]-a[1]);return <PortalPanel className="wfa-card"><header><div><small>{lang==='es'?'RESUMEN':'SUMMARY'}</small><h2>{title}</h2></div></header><div className="wfa-status-list">{rows.length?rows.map(([status,count])=><div key={status}><Badge value={status}/><strong>{count}</strong></div>):<div className="wfa-empty">{lang==='es'?'Sin registros todavía.':'No records yet.'}</div>}</div></PortalPanel>}

type ProviderUsage={requests:number;failed:number;pending:number;averageMs:number|null;credits:number|null;estimated:number;max:number|null;invalid:boolean}
type FactoryUsage={month:string;starts:number;sites:number;claude:ProviderUsage;openai:ProviderUsage}
function FactoryUsagePanel({usage,lang,url}:{usage?:FactoryUsage|null;lang:Language;url:string}){
  const t=(es:string,en:string)=>lang==='es'?es:en
  const number=new Intl.NumberFormat(lang==='es'?'es-PR':'en-US',{maximumFractionDigits:3})
  return <PortalPanel className="wfa-card wfa-factory-usage">
    <header><div><small>{t('CONSUMO MENSUAL','MONTHLY USAGE')} {usage&&usage.month+' UTC'}</small><h2>Factory AI</h2></div></header>
    {!usage?<p role="status">{t('No se pudo consultar el consumo.','Usage is unavailable.')}</p>:<>
      <dl>
        <div><dt>{t('Conversaciones iniciadas','Conversations started')}</dt><dd>{number.format(usage.starts)}</dd></div>
        <div><dt>{t('Páginas creadas en Builder','Sites created in Builder')}</dt><dd>{number.format(usage.sites)}</dd></div>
      </dl>
      {(['claude','openai'] as const).map(key=>{
        const p=usage[key]
        const alert=p.invalid?t('Revisa la configuración del límite.','Check the limit configuration.'):
          p.max===null?'':p.requests>=p.max?t('Límite mensual alcanzado.','Monthly limit reached.'):
          p.requests>=p.max*.8?t('Queda un 20 % o menos del cupo mensual.','20% or less of the monthly allowance remains.'):''
        return <section key={key}>
          <h3>{key==='claude'?'Claude':t('OpenAI · Imágenes','OpenAI · Images')}</h3>
          {alert&&<p role="status"><strong>{alert}</strong></p>}
          <dl>
            <div><dt>{t('Solicitudes','Requests')}</dt><dd>{number.format(p.requests)}{p.max!==null?' / '+number.format(p.max):''}</dd></div>
            <div><dt>{t('Fallidas','Failed')}</dt><dd>{number.format(p.failed)}</dd></div>
            {p.pending>0&&<div><dt>{t('Sin resultado registrado','Unconfirmed results')}</dt><dd>{number.format(p.pending)}</dd></div>}
            <div><dt>{t('Duración media','Average duration')}</dt><dd>{p.averageMs===null?'—':number.format(p.averageMs/1000)+' s'}</dd></div>
            <div><dt>{t('Créditos estimados','Estimated credits')}</dt><dd>{p.credits===null?'—':number.format(p.credits)}</dd></div>
          </dl>
          {p.estimated<p.requests&&<p className="wfa-note">{t('Solicitudes con estimado','Requests with estimates')} · {p.estimated} / {p.requests}</p>}
        </section>
      })}
      <p className="wfa-note">{t('Los estimados solo incluyen solicitudes con datos de consumo. Consulta el saldo oficial antes de recargar.','Estimates include only requests with usage data. Check the official balance before adding credits.')}</p>
    </>}
    <a href={url} target="_blank" rel="noreferrer">{t('Ver saldo y recargas en Netlify','Check balance and top-ups in Netlify')} ↗</a>
  </PortalPanel>
}

function ResourcesTab({data,lang}:{data:AdminData;lang:Language}){
  const es=lang==='es';const s=data.summary;const n=data.resources.netlify
  const [emailTestBusy,setEmailTestBusy]=useState(false);const [emailTestMessage,setEmailTestMessage]=useState('')
  const [resendBusy,setResendBusy]=useState(false);const [resendMessage,setResendMessage]=useState('');const [resendOk,setResendOk]=useState(false)
  const verifyResend=async()=>{setResendBusy(true);setResendMessage('');setResendOk(false);try{const result=await withAuthRetry(async()=>{const response=await fetch('/.netlify/functions/verify-resend',{method:'POST',credentials:'include',cache:'no-store'});const json=await response.json();if(!response.ok||!json.ok)throw new Error(json.message||'Verification failed.');return json});setResendOk(result.authenticated);setResendMessage((result.authenticated?(es?'Resend autenticado.':'Resend authenticated.'):(es?'Resend no autenticó.':'Resend did not authenticate.'))+` SMTP: ${result.smtpAuthenticated?'OK':result.smtpStatus??result.issue} · ${es?'Proveedor activo':'Active provider'}: ${result.activeProvider} · ${result.checkedAt}`)}catch(e){setResendMessage(e instanceof Error?e.message:String(e))}finally{setResendBusy(false)}}
  const testEmail=async()=>{setEmailTestBusy(true);setEmailTestMessage('');try{const result=await withAuthRetry(async()=>{const response=await fetch('/.netlify/functions/test-transactional-email',{method:'POST',credentials:'include',cache:'no-store'});const json=await response.json();if(!response.ok||json.ok===false)throw new Error(json.message||'Email test failed.');return json});setEmailTestMessage((es?'Email de prueba enviado · ':'Test email sent · ')+result.provider)}catch(e){setEmailTestMessage(e instanceof Error?e.message:String(e))}finally{setEmailTestBusy(false)}}
  const state=(ready:boolean)=>ready?(es?'Configurado':'Configured'):(es?'Pendiente':'Pending')
  return <><div className="wfa-grid"><PortalPanel className="wfa-card"><header><div><small>NETLIFY</small><h2>{n.plan}</h2></div><a href={n.dashboardUrl} target="_blank" rel="noreferrer">{es?'Abrir uso oficial':'Open official usage'} ↗</a></header>
    {n.utilizationPercent===null?<div className="wfa-empty">{es?'El API registra plan y despliegues. Netlify no expone el medidor oficial de créditos a este panel; usa el enlace para confirmar el saldo exacto.':'The API tracks plan and deploys. Netlify does not expose its official credit meter to this panel; use the link to confirm the exact balance.'}</div>:<Meter value={n.utilizationPercent} label={`${n.creditsUsed} ${es?'de':'of'} ${n.monthlyCredits} ${es?'créditos oficiales':'official credits'}`}/>}<dl>
      <div><dt>{es?'API de Netlify':'Netlify API'}</dt><dd>{n.apiConnected?(es?'Conectada':'Connected'):(es?'Falta token privado':'Private token required')}</dd></div>
      <div><dt>{es?'Deploys de producción este mes':'Production deploys this month'}</dt><dd>{n.productionDeploysThisMonth??(es?'No disponible':'Unavailable')}</dd></div>
      <div><dt>{es?'Créditos estimados por deploys':'Estimated deploy credits'}</dt><dd>{n.estimatedDeployCredits??'—'} {n.estimatedDeployCredits!==null?(es?'estimados':'estimated'):''}</dd></div>
      <div><dt>{es?'Costo de referencia por deploy':'Reference cost per deploy'}</dt><dd>{n.productionDeployCreditCost} {es?'créditos':'credits'}</dd></div>
      <div><dt>{es?'Contexto actual':'Current context'}</dt><dd>{data.resources.runtime.deployContext}</dd></div><div><dt>{es?'Publicado':'Published'}</dt><dd>{data.resources.runtime.published?(es?'Sí':'Yes'):'No'}</dd></div><div><dt>Deploy ID</dt><dd>{data.resources.runtime.deployId||(es?'No disponible':'Unavailable')}</dd></div></dl><p className="wfa-note">{n.source}</p></PortalPanel>
    <FactoryUsagePanel usage={data.resources.factory} lang={lang} url={n.dashboardUrl}/>
    <PortalPanel className="wfa-card"><header><div><small>{es?'ALMACENAMIENTO RASTREADO':'TRACKED STORAGE'}</small><h2>{data.resources.storage.trackedObjects} {es?'objetos':'objects'}</h2></div></header><dl><div><dt>{es?'Assets de clientes':'Client assets'}</dt><dd>{data.resources.storage.clientAssets}</dd></div><div><dt>{es?'Tamaño exacto':'Exact size'}</dt><dd>{data.resources.storage.bytesKnown?(es?'Disponible':'Available'):(es?'No expuesto por el listado actual':'Not exposed by the current listing')}</dd></div></dl><button type="button" className="wfa-backup-all" onClick={()=>downloadBackup('/.netlify/functions/export-all-tenants-backup','webfactory-production-tenants-backup.json').catch(error=>window.alert(error instanceof Error?error.message:(es?'No se pudo descargar el backup.':'Backup download failed.')))}>{es?'Descargar registros de todos los negocios':'Download records for all businesses'} ↓</button><p className="wfa-note">{es?'Genera un archivo JSON con configuración, registros y manifiesto de archivos. No incluye archivos binarios ni credenciales de integraciones.':'Generates a JSON file with configuration, records and an asset manifest. Binary files and integration credentials are excluded.'}</p></PortalPanel></div>
    <div className="wfa-grid"><PortalPanel className="wfa-card"><header><div><small>STRIPE BILLING</small><h2>{data.subscriptionBilling.enabled?(es?'Habilitado':'Enabled'):(es?'Desactivado':'Disabled')}</h2></div><Badge value={data.subscriptionBilling.ready?'active':'setup_pending'}/></header><dl><div><dt>{es?'Clave Stripe':'Stripe key'}</dt><dd>{state(data.subscriptionBilling.stripeSecretConfigured)}</dd></div><div><dt>{es?'Seis precios de membresía':'Six membership prices'}</dt><dd>{state(Boolean(data.subscriptionBilling.tierPricesConfigured))}</dd></div><div><dt>{es?'Webhook firmado':'Signed webhook'}</dt><dd>{state(data.subscriptionBilling.webhookConfigured)}</dd></div><div><dt>{es?'Suscripciones activas':'Active subscriptions'}</dt><dd>{s.activeSubscriptions}</dd></div><div><dt>{es?'Pagos vencidos':'Past-due payments'}</dt><dd>{s.pastDueSubscriptions}</dd></div></dl><p className="wfa-note">{data.subscriptionBilling.ready?(es?'Billing está listo para operar.':'Billing is ready to operate.'):(es?`Billing permanece bloqueado hasta completar ${data.subscriptionBilling.missing.length} requisito(s).`:`Billing remains blocked until ${data.subscriptionBilling.missing.length} requirement(s) are complete.`)}</p></PortalPanel>
    <PortalPanel className="wfa-card"><header><div><small>{es?'EMAIL TRANSACCIONAL':'TRANSACTIONAL EMAIL'}</small><h2>{es?'Prueba de entrega':'Delivery test'}</h2></div></header><p className="wfa-note">{es?'Envía un correo de prueba al administrador usando el proveedor actualmente configurado, sin mostrar credenciales.':'Send a test message to the administrator using the currently configured provider without exposing credentials.'}</p><button onClick={testEmail} disabled={emailTestBusy}>{emailTestBusy?(es?'Enviando…':'Sending…'):(es?'Enviar email de prueba':'Send test email')}</button>{emailTestMessage&&<div className="wfa-alert success">{emailTestMessage}</div>}<p className="wfa-note">{es?'Comprueba Resend sin enviar correos ni cambiar el proveedor. Autenticar no confirma todavía la entrega o el dominio.':'Check Resend without sending messages or changing the provider. Authentication does not yet confirm delivery or domain verification.'}</p><button onClick={verifyResend} disabled={resendBusy}>{resendBusy?(es?'Comprobando…':'Checking…'):(es?'Verificar Resend':'Verify Resend')}</button>{resendMessage&&<div role="status" className={`wfa-alert ${resendOk?'success':'error'}`}>{resendMessage}</div>}</PortalPanel>
    <PortalPanel className="wfa-card"><header><div><small>{es?'POLÍTICA DE CAPACIDAD':'CAPACITY POLICY'}</small><h2>{data.capacity.estimatedOpenings} {es?'espacios estimados':'estimated openings'}</h2></div><Badge value={data.capacity.level}/></header><Meter value={data.capacity.utilizationPercent} label={`${data.capacity.activeClients} ${es?'de':'of'} ${data.capacity.safeClientCapacity} ${es?'clientes':'clients'}`}/><p className="wfa-note">{es?'Este límite es un margen operacional configurable, no un límite técnico de Netlify.':'This limit is a configurable operating margin, not a Netlify technical limit.'}</p></PortalPanel></div></>
}

function MetricBars({rows}:{rows:Array<[string,number]>}){const max=Math.max(1,...rows.map(([,v])=>Number(v)||0));return <div className="metric-bars">{rows.map(([label,value])=><div className="metric-row" key={label}><span>{label}</span><i><em style={{width:`${Math.round((Number(value)||0)/max*100)}%`}}/></i><b>{value}</b></div>)}</div>}

function AdminIcon({tab}:{tab:Tab}){
  const paths:Partial<Record<Tab,string>>={overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',clients:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M16 3a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',operations:'M3 12h4l3-8 4 16 3-8h4',resources:'M12 3l9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5'};
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[tab]}/></svg>
}
