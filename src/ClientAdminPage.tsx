import {tableCount} from '../shared/tables.mjs'
import {VariantEditor} from './VariantEditor'
import {ModifierEditor} from './ModifierEditor'
import {catalogProducts,patchProduct,productCount,productKey} from '../shared/variants.mjs'
import {NameField,NumberField} from './DefaultFields'
import type {KitchenEdit,KitchenRouting} from '../shared/kitchen-stations.mjs'
import LiquidFileInput from './LiquidFileInput'
import {Mail,LockKeyhole as AuthLock,Eye as AuthEye,EyeOff as AuthEyeOff} from 'lucide-react'
import {confirmAction} from './confirmation'
import {usePageTarget,type PageTarget} from './usePageTarget'
import {PageContent} from './PageContent'
import {uploadPortalPhoto} from './portal-photo'
import {pendingNotice} from '../shared/commerce-notices.mjs'
import BusinessAnalytics from './BusinessAnalytics'
import {bookingsToday,lowStock,needsReview} from '../shared/portal-today.mjs'
import {REVIEW,recordLabel} from './RecordFilters'
import AccountSecurity from './AccountSecurity'
import AccountPassword from './AccountPassword'
import {marketplaceRequest} from './marketplace-api'
import MarketplaceAudience from './MarketplaceAudience'
import MarketplaceChat from './MarketplaceChat'
import ExperienceReviews from './ExperienceReviews'
import CashRegister from './CashRegister'
import {PromotionEditor} from './OrganicPromotions'
import CouponsPanel from './CouponsPanel'
import PointsPanel from './PointsPanel'
import RefundDialog from './RefundDialog'
import {cardRefundLeft} from '../shared/refunds.mjs'
import MembershipPlans from './MembershipPlans'
import {isMembershipId,membershipConsentVersion,membershipPlans,membershipTrialDays,type MembershipId,type MembershipInterval} from '../shared/membership-plans.mjs'
import {SiteMusicEditor,SiteSocialEditor} from './SiteMediaEditor'
import {siteCanPublishMusic} from '../shared/site-music.mjs'
import {GroupedHours} from './GroupedHours'
import {BUSINESS_WEEK,businessHoursRows,completeBusinessHours} from '../shared/business-hours.mjs'
import {startVisiblePolling} from './visible-polling'
import {readRememberedEmail, rememberEmail} from './remembered-email'
import {portalAccessCopy} from './portal-access-copy'
import BookingIndexStatus from './BookingIndexStatus'
import BookingAttendance from './BookingAttendance'
import MarketplaceAdvertising from './MarketplaceAdvertising'
import SubscriptionReconciliation from './SubscriptionReconciliation'
import ContentClaimsConsole from './ContentClaimsConsole'
import KioskCashConfirmation from './KioskCashConfirmation'
import {lazy,Suspense} from 'react'
import {useWorkspaceApi,WorkspaceActivityProvider} from './training/workspace-services'
import {unlockVoice} from './training/voice'
import {usePractice} from './training/practice-context'
import {availableCourses,courseForTab,type TrainingScope} from './training/curriculum'
import PracticeSensitivePanel from './training/PracticeSensitivePanel'
import KioskSettings from './KioskSettings'
import {publicSiteSlugMessage} from '../netlify/lib/client-site-slug.mjs'
import PosOperationsSettings from './PosOperationsSettings'
import {posCapabilities,posOperations,type PosOperations} from '../netlify/lib/pos-capabilities.mjs'
import './glassy-dashboard/reference-shell.css'
import Workspace from './glassy-kit/Workspace'
import PortalProfile from './glassy-dashboard/Profile'
import PersonalizationHub from './PersonalizationHub'
import {DashboardProvider} from './glassy-dashboard/Appearance'
import PortalSceneCopy from './PortalSceneCopy'
import PortalLoadingCard from './PortalLoadingCard'
import {PortalAccessHeader,RememberEmailSwitch} from './MarketplaceHeader'
import PlatformHeader from './PlatformHeader'
import {usePortalLanguage} from './portal-language'
import {usePortalSession} from './portal-session'
import PortalLoginProgress from './PortalLoginProgress'
import PortalReturnHome from './PortalReturnHome'
import { confirmLeaveDrafts, useUnsavedChanges, hasMultipleDrafts } from './interaction-state'
import { BusinessAccountingPanel } from './BusinessAccountingPanel'
import { MfaSettings } from './MfaAccess'
import './business-policies.css'
import { BookingCalendar } from './BookingCalendar'
import BookingPolicySettings from './BookingPolicySettings'
import {BookingWaitlistManager,WaitlistOpenings,openingTime,type Opening} from './BookingWaitlist'
import BookingSeriesPanel from './BookingSeriesPanel'
import ChatgptConnection from './ChatgptConnection'
import { AthConnection } from './AthConnection'
import { StripeConnection } from './StripeConnection'
import {useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { acceptInvite, getUser, handleAuthCallback, logout, onAuthChange, updateUser, type User } from './portal-auth'
import { login, requestPasswordRecovery } from './portal-auth'
import './client-admin.css'
import './commercial-access.css'
import './portal-production.css'
import { PortalPanel, PortalPanelProvider } from './PortalPanel'
import { AdaptiveLogo } from './theme'
import {HeaderPreferences} from './PublicHeaderMenu'
import { feedback } from './feedback/feedback'
import { withAuthRetry } from './auth-retry'
import MoneyFlow from './MoneyFlow'
import RestockPanel from './RestockPanel'
import ReturningCustomers from './ReturningCustomers'
import QuotesPanel from './QuotesPanel'
import { AccountLifecyclePanel, AccountingDownloads, CustomersPanel, InventoryAdjustmentPanel, InventoryMovementsPanel, InventoryStatusPanel, IntegrationManagementPanel, MarketingPanel, MemberRolesPanel, PaymentLinksPanel, PayoutsPanel, PosPanel, ReceiptsPanel, ReviewAutomationPanel, SettingsPanel, TransactionPanel, WebsitePanel, KitchenPanel } from './ClientAdminV3Panels'
import BusinessControlCenter from './BusinessControlCenter'
import TeamEditor from './ProfessionalEditor'
import EmployeeWorkspace from './EmployeeWorkspace'
import { BusinessQrPanel } from './BusinessQrPanel'
import { contrastTextColor } from './color-contrast'
import { posBrandPair } from './pos-domain'
import { PortalTraining } from './PortalTraining'
const TrainingSession=lazy(()=>import('./training/TrainingSession'))
const PracticeBuilder=lazy(()=>import('./WebFactoryBuilder'))

type CatalogItem={id:string;modifiers?:import('../shared/modifiers.mjs').ModifierGroup[];variant?:import('../shared/variants.mjs').Variant;sku?:string;type:'product'|'service';name:string;nameEn?:string;nameEs?:string;description:string;descriptionEn?:string;descriptionEs?:string;price:number;active:boolean;inventory:number|null;trackInventory?:boolean;lowStockThreshold?:number;allowBackorder?:boolean;requiresAppointment:boolean;duration:number;bufferMinutes:number;imageAssetKey?:string;taxable?:boolean;taxRateOverride?:number|null}
type Employee={id:string;name:string;role:string;roleEn?:string;roleEs?:string;active:boolean;serviceIds:string[];locationIds?:string[];calendarId:string;dailyLimit:number;schedule:Record<string,DayHours>;timeOff:Array<{start:string;end:string;note:string}>}
type DayHours={enabled:boolean;open:string;close:string}
type ClientSite={kitchenRouting?:KitchenRouting;themeHistory?:{revision:number;at:string;theme:{templateSlug:string;templateName:string;style:string;primary:string;secondary:string;composition?:import('../shared/template-composition.mjs').NativeTemplateComposition}}[];music?:unknown;siteId:string;slug:string;status:string;revision:number;business:Record<string,any>;design:{mode?:'template_base'|'custom';templateSlug?:string;templateCategory?:string;templateName?:string;templateRoute?:string;preserveTemplateStructure?:boolean;style:string;primary:string;secondary:string};catalog:CatalogItem[];employees:Employee[];members?:Array<{email:string;role:string}>;hours:Record<string,DayHours>;paymentRules:any;googleCalendar:any;businessEmail?:{provider:string;connected:boolean;connectedEmail:string;connectedAt?:string;disconnectedAt?:string};taxConfig?:any;reviewSettings?:any;settings:{locale:string;timezone:string;currency:string;waitlistEnabled?:boolean;teamBookingEnabled?:boolean;teamBookingCalendarId?:string;tables?:{enabled:boolean;count:number}};servicePlan?:{tier?:string;trialPolicyVersion?:string;code:string;name:string;billingModel:'subscription'|'complimentary';billingStatus:string;subscriptionStatus:string;migrationEligible:boolean;activatedAt:string;trialStartedAt?:string;trialEndsAt?:string;currentPeriodEnd:string;cancelAtPeriodEnd:boolean}}
type Transaction={updatedAt?:string;balanceAttempt?:{attempt:string};balanceReconciliation?:{state:string;reason?:string};transactionId:string;kind:'order'|'booking';paymentProvider?:string;customer:{name:string;email:string;phone:string};items:Array<{name:string;quantity:number;unitAmount:number}>;amountTotal:number;refundedAmount?:number;paymentStatus:string;status:string;createdAt:string;paidAt?:string;start?:string;queueNumber?:string;kitchenStatus?:string;locationName?:string;locationId?:string}


type BillingInfo={readiness:{enabled:boolean;webhookConfigured:boolean;ready:boolean};entitlement:{public:boolean;reason:string;trialEndsAt?:string};servicePlan:ClientSite['servicePlan']}
type Tab='audience'|'messages'|'profile'|'appearance'|'overview'|'training'|'website'|'redesign'|'locations'|'share'|'kitchen'|'orders'|'bookings'|'customers'|'catalog'|'team'|'payments'|'pos'|'marketing'|'reviews'|'analytics'|'integrations'|'security'|'settings'|'billing'
type Language='es'|'en'

const portalCopy={
  es:{...portalAccessCopy.business.es,password:'Contraseña',enter:portalAccessCopy.business.es.enter,checking:'Verificando…',forgot:'¿Olvidaste tu contraseña?',sent:'Si existe una cuenta con ese email, recibirás un enlace para restablecer la contraseña.',overview:'Resumen',training:'Aprender y practicar',website:'Website',redesign:'Builder',locations:'Sucursales',kitchen:'Cocina',share:'QR y compartir',orders:'Órdenes',bookings:'Reservaciones',customers:'Clientes',billing:'Plan WebFactory',catalog:'Catálogo',team:'Empleados',payments:'Pagos',pos:'POS',marketing:'Marketing',analytics:'Analítica',integrations:'Integraciones',settings:'Configuración',view:'Ver website ↗',logout:'Cerrar sesión',admin:'BUSINESS PLATFORM',metrics:'Métricas del negocio',products:'Productos/servicios',employees:'Empleados'},
  en:{...portalAccessCopy.business.en,password:'Password',enter:portalAccessCopy.business.en.enter,checking:'Checking…',forgot:'Forgot password?',sent:'If an account exists with that email, you will receive a password reset link.',overview:'Overview',training:'Learn and practice',website:'Website',redesign:'Builder',locations:'Locations',kitchen:'Kitchen',share:'QR & Share',orders:'Orders',bookings:'Bookings',customers:'Customers',billing:'WebFactory Plan',catalog:'Catalog',team:'Employees',payments:'Payments',pos:'POS',marketing:'Marketing',analytics:'Analytics',integrations:'Integrations',settings:'Settings',view:'View website ↗',logout:'Sign out',admin:'BUSINESS PLATFORM',metrics:'Business metrics',products:'Products/services',employees:'Employees'}
}

const portalHelp:Record<Language,Partial<Record<Tab,{title:string;description:string;tip:string}>>>= {
  es:{
    website:{title:'Edita la información de tu página',description:'Actualiza el texto, las fotos y los datos que ven tus clientes.',tip:'Cuando termines, pulsa “Guardar cambios”.'},
    redesign:{title:'Cambia el diseño de tu página',description:'Abre el Builder para cambiar el estilo, el Template o la imagen de tu negocio.',tip:'Tu página seguirá activa mientras haces los cambios.'},
    locations:{title:'Añade los lugares donde atiendes',description:'Escribe la dirección y el teléfono de cada sucursal. Tus clientes podrán escoger dónde ir.',tip:'Después puedes asignar empleados a cada sucursal.'},
    share:{title:'Comparte tu página',description:'Copia el enlace o descarga el código QR para que tus clientes encuentren tu negocio.',tip:'Puedes enviar el enlace por texto, WhatsApp o redes sociales.'},
    kitchen:{title:'Prepara las órdenes',description:'Aquí aparecen las órdenes pagadas. Muévelas de “Recibida” a “Preparando” y luego a “Lista”.',tip:'Las órdenes se ordenan según la confirmación del pago.'},
    orders:{title:'Revisa lo que compraron',description:'Consulta las órdenes, confirma pagos en persona o completa una venta.',tip:'Abre una orden para ver sus opciones.'},
    bookings:{title:'Administra las citas',description:'Revisa las citas de tus clientes y su estado de pago.',tip:'Puedes cancelar una cita desde el botón de esa cita.'},
    customers:{title:'Conoce a tus clientes',description:'Aquí aparecen las personas que han comprado o reservado contigo.',tip:'La información se añade cuando se confirma una compra o cita.'},
    catalog:{title:'Añade lo que vendes',description:'Crea o cambia productos y servicios, sus precios, fotos y disponibilidad.',tip:'Los cambios guardados aparecen en tu página.'},
    team:{title:'Organiza a tu equipo',description:'Añade empleados y asígnales servicios y sucursales.',tip:'Revisa que cada persona tenga asignado el trabajo que realiza.'},
    payments:{title:'Elige cómo quieres cobrar',description:'Administra tus formas de pago, enlaces de cobro y recibos.',tip:'Conecta una cuenta de pago para recibir pagos por internet.'},
    pos:{title:'Cobra una venta en persona',description:'Selecciona los productos o servicios y prepara el cobro para tu cliente.',tip:'Verifica los artículos y el total antes de cobrar.'},
    marketing:{title:'Ayuda a más personas a encontrar tu negocio',description:'Administra las herramientas de promoción y las reseñas de clientes.',tip:'Empieza con una sola acción y revisa los resultados.'},
    analytics:{title:'Mira cómo va tu negocio',description:'Consulta las ventas, las citas y los productos más vendidos.',tip:'Los resultados se actualizan cuando hay actividad registrada.'},
    integrations:{title:'Conecta las herramientas que usas',description:'Vincula servicios como Google Calendar para ayudar a mantener la información sincronizada.',tip:'Solo conecta las herramientas que realmente utilizas.'},
    security:{title:'Protege tu cuenta',description:'Administra tu contraseña y la autenticación de dos factores sin cambiar los permisos del negocio.',tip:'Los cambios de seguridad aplican solamente a tu usuario de WebFactory.'},
    settings:{title:'Cambia los datos y preferencias',description:'Administra los ajustes de tu negocio y de tu cuenta.',tip:'Las opciones para borrar una página o una cuenta están aquí; léelas con cuidado antes de confirmar.'},
    billing:{title:'Administra tu plan de WebFactory',description:'Consulta tu prueba, suscripción y opciones de pago.',tip:'Tu página requiere un plan activo después de la prueba gratuita.'}
  },
  en:{
    website:{title:'Edit your website information',description:'Update the words, photos, and details your customers see.',tip:'When you are done, choose “Save changes”.'},
    redesign:{title:'Change your website design',description:'Open the Builder to change your style, Template, or business look.',tip:'Your website stays active while you make changes.'},
    locations:{title:'Add the places where you serve customers',description:'Enter each branch address and phone number so customers can choose where to go.',tip:'You can assign employees to each branch afterward.'},
    share:{title:'Share your website',description:'Copy your link or download a QR code so customers can find your business.',tip:'Send the link by text, WhatsApp, or social media.'},
    kitchen:{title:'Prepare incoming orders',description:'Paid orders appear here. Move them from “Received” to “Preparing” and then “Ready”.',tip:'Orders are sorted by payment confirmation time.'},
    orders:{title:'Review what customers bought',description:'Check orders, confirm in-person payments, or complete a sale.',tip:'Open an order to see its available actions.'},
    bookings:{title:'Manage appointments',description:'Review customer appointments and their payment status.',tip:'You can cancel an appointment from its action button.'},
    customers:{title:'Get to know your customers',description:'See people who have bought from you or booked an appointment.',tip:'Customer details appear after a confirmed purchase or booking.'},
    catalog:{title:'Add what you sell',description:'Create or change products and services, prices, photos, and availability.',tip:'Saved changes appear on your website.'},
    team:{title:'Organize your team',description:'Add employees and assign their services and branches.',tip:'Check that each person is assigned the work they do.'},
    payments:{title:'Choose how you get paid',description:'Manage payment methods, payment links, and receipts.',tip:'Connect a payment account to accept payments online.'},
    pos:{title:'Take an in-person sale',description:'Choose products or services and prepare a customer’s payment.',tip:'Check the items and total before charging.'},
    marketing:{title:'Help more people find your business',description:'Manage your promotion tools and customer reviews.',tip:'Start with one action and check the results.'},
    analytics:{title:'See how your business is doing',description:'Review sales, appointments, and popular products.',tip:'Results update as activity is recorded.'},
    integrations:{title:'Connect the tools you use',description:'Link services such as Google Calendar to help keep information in sync.',tip:'Connect only the tools you use.'},
    security:{title:'Protect your account',description:'Manage your password and two-factor authentication without changing business permissions.',tip:'Security changes apply only to your WebFactory user.'},
    settings:{title:'Change business details and preferences',description:'Manage your business and account settings.',tip:'Options to delete a website or account are here. Read them carefully before confirming.'},
    billing:{title:'Manage your WebFactory plan',description:'Check your trial, subscription, and payment options.',tip:'Your website needs an active plan after the free trial.'}
  }
}


const money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100)
const uid=(prefix:string)=>`${prefix}-${crypto.randomUUID()}`

type BusinessSetup={siteId:string;draftId:string;name:string;email:string;registrationRequired:boolean;expiresAt?:number}
function readBusinessSetup():BusinessSetup|null{
 try{const raw=JSON.parse(sessionStorage.getItem('wf-business-onboarding')||localStorage.getItem('wf-business-onboarding')||'null');return raw&&(!raw.expiresAt||raw.expiresAt>Date.now())&&typeof raw.siteId==='string'&&typeof raw.draftId==='string'&&typeof raw.email==='string'?raw:null}catch{return null}
}
function BusinessRegistration({lang,setup,onSignIn}:{lang:Language;setup:BusinessSetup;onSignIn:()=>void}){
 const es=lang==='es'
 const [name,setName]=useState(setup.name||''),[email,setEmail]=useState(setup.email),[repeatEmail,setRepeatEmail]=useState('')
 const [password,setPassword]=useState(''),[repeatPassword,setRepeatPassword]=useState('')
 const [busy,setBusy]=useState(false),[submitted,setSubmitted]=useState(false),[error,setError]=useState('')
 const submit=async(event:FormEvent)=>{
  event.preventDefault();setError('')
  if(email.trim().toLowerCase()!==repeatEmail.trim().toLowerCase())return setError(es?'Los correos no coinciden.':'Email addresses do not match.')
  if(password!==repeatPassword)return setError(es?'Las contraseñas no coinciden.':'Passwords do not match.')
  setBusy(true)
  try{
   const response=await fetch('/.netlify/functions/business-owner-register',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId:setup.siteId,draftId:setup.draftId,name,email,password,language:lang})})
   const result=await response.json()
   if(!response.ok||!result.ok)throw new Error(es?'No se pudo registrar la cuenta. Intenta nuevamente.':'Could not register the account. Please try again.')
   setPassword('');setRepeatPassword('');setSubmitted(true)
  }catch(e){setError(e instanceof Error?e.message:'Registration failed.')}finally{setBusy(false)}
 }
 return <section className="ca-login portal-login-card" translate="no">
  <AdaptiveLogo alt="WebFactory PR"/>
  <h1>{es?'Completa tu registro':'Complete your registration'}</h1>
  {submitted?<><p role="status">{es?'Revisa tu email y confirma tu cuenta. Si ya tienes una cuenta WebFactory, inicia sesión con tu contraseña actual.':'Check your email and confirm your account. If you already have a WebFactory account, sign in with your existing password.'}</p><button className="ca-link" onClick={onSignIn}>{es?'Iniciar sesión':'Sign in'}</button><button className="ca-link" onClick={()=>setSubmitted(false)}>{es?'Volver al registro':'Back to registration'}</button></>:<>
  <p>{es?'Crea las credenciales de acceso a tu negocio.':'Create your business portal credentials.'}</p>
  <form className="wf-login-form" method="post" onSubmit={submit}>
   <label>{es?'Nombre completo':'Full name'}<input name="name" autoComplete="name" required maxLength={180} value={name} onChange={e=>setName(e.target.value)}/></label>
   <label><span className="wf-auth-field-caption"><Mail size={16} aria-hidden="true"/>Email</span><input name="email" type="email" autoComplete="email" required readOnly value={email} onChange={e=>setEmail(e.target.value)}/></label>
   <label>{es?'Confirmar email':'Confirm email'}<input name="repeatEmail" type="email" required value={repeatEmail} onChange={e=>setRepeatEmail(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false}/></label>
   <AccountPassword es={es} name="password" label={es?'Contraseña':'Password'} fresh hint value={password} onChange={setPassword}/>
   <AccountPassword es={es} name="repeatPassword" label={es?'Confirmar contraseña':'Confirm password'} fresh value={repeatPassword} onChange={setRepeatPassword}/>
   <button type="submit" disabled={busy} aria-busy={busy}>{busy?<PortalLoginProgress label={es?'Preparando cuenta…':'Preparing account…'}/>:es?'Crear cuenta':'Create account'}</button>
  </form>{error&&<div className="ca-error" role="alert">{error}</div>}<button className="ca-link" onClick={onSignIn}>{es?'Ya tengo cuenta · Iniciar sesión':'I already have an account · Sign in'}</button></>}
 </section>
}

function LoginPanel({onLogin,lang}:{onLogin:(user:User)=>Promise<void>;lang:Language}){
  const [setup]=useState(readBusinessSetup)
  const [register,setRegister]=useState(()=>Boolean(new URLSearchParams(location.search).has('onboarding')&&setup?.registrationRequired))
  const rememberedEmail=setup?.email||readRememberedEmail('client')
  const [email,setEmail]=useState(rememberedEmail);const [password,setPassword]=useState('');const [showPassword,setShowPassword]=useState(false);const [rememberMe,setRememberMe]=useState(Boolean(rememberedEmail));const [error,setError]=useState('');const [busy,setBusy]=useState(false);const [sent,setSent]=useState(false)
  const submit=async(event:FormEvent)=>{event.preventDefault();setBusy(true);setError('');try{rememberEmail('client',email,rememberMe);const current=await login(email,password);await onLogin(current);try{if(current.email?.toLowerCase()===setup?.email.toLowerCase()){sessionStorage.removeItem('wf-business-onboarding');localStorage.removeItem('wf-business-onboarding')}}catch{}}catch{setError(lang==='es'?'No se pudo iniciar sesión. Revisa tus datos o inténtalo más tarde.':'Could not sign in. Check your details or try again later.')}finally{setBusy(false)}}
  const recover=async()=>{if(!email)return setError(lang==='es'?'Escribe primero tu email.':'Enter your email first.');setBusy(true);setError('');setSent(false);try{await requestPasswordRecovery(email);setSent(true)}catch{setError(lang==='es'?'No se pudo solicitar el enlace. Revisa tu conexión e inténtalo de nuevo.':'Could not request the link. Check your connection and try again.')}finally{setBusy(false)}}
  const t=portalCopy[lang];if(register&&setup)return <BusinessRegistration setup={setup} lang={lang} onSignIn={()=>setRegister(false)}/>;return <section className="ca-login portal-login-card" translate="no"><AdaptiveLogo alt="WebFactory PR"/><small>{t.private}</small><h1>{t.title}</h1><p>{t.text}</p><form className="wf-login-form" onSubmit={submit}><label><span className="wf-auth-field-caption"><Mail size={16} aria-hidden="true"/>Email</span><input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" required/></label><label><span className="wf-auth-field-caption"><AuthLock size={16} aria-hidden="true"/>{t.password}</span><span className="portal-password-field"><input type={showPassword?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required/><button type="button" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?(lang==='es'?'Ocultar contraseña':'Hide password'):(lang==='es'?'Ver contraseña':'View password')}>{showPassword?<AuthEyeOff size={19} aria-hidden="true"/>:<AuthEye size={19} aria-hidden="true"/>}</button></span></label><RememberEmailSwitch es={lang==='es'} checked={rememberMe} onChange={setRememberMe} disabled={busy}/><button disabled={busy} aria-busy={busy}>{busy?<PortalLoginProgress label={t.checking}/>:t.enter}</button></form><button className="ca-link" disabled={busy} onClick={recover}>{t.forgot}</button>{setup&&<button type="button" className="ca-link" onClick={()=>setRegister(true)}>{lang==='es'?'Completar registro':'Complete registration'}</button>}{sent&&<div className="ca-success" role="status">{t.sent}</div>}{error&&<div className="ca-error" role="alert">{error}</div>}</section>
}

function confirmText(record:Transaction,action:string,amount:number|undefined,es:boolean){
  const who=record.customer?.name||record.customer?.email||record.transactionId,booking=record.kind==='booking'
  if(action==='refund')return es?`¿Reembolsar $${Number(amount).toFixed(2)} a ${who}?`:`Refund $${Number(amount).toFixed(2)} to ${who}?`
  if(action==='cancel')return es?`¿Cancelar la cita de ${who}?`:`Cancel the booking for ${who}?`
  if(action==='complete')return es?`¿Marcar como completada la ${booking?'cita':'orden'} de ${who}?`:`Mark the ${booking?'booking':'order'} for ${who} as completed?`
  if(action==='mark_paid')return es?`¿Recibiste el pago de la cita de ${who}?`:`Did you receive payment for ${who}'s booking?`
  if(action==='fulfillment_status')return es?`¿Actualizar la entrega de ${who}?`:`Update the delivery for ${who}?`
  return es?`¿Confirmas este cambio para ${who}?`:`Confirm this change for ${who}?`
}
export default function ClientAdminPage({practiceStartTab}:{practiceStartTab?:string}={}){
  const initialSession=usePortalSession()
  const api=useWorkspaceApi(),practice=usePractice()
  const [trainingCourse,setTrainingCourse]=useState<string|null>(null)
  const [trainingEpoch,setTrainingEpoch]=useState(0)
  const [emailPreview,setEmailPreview]=useState<{siteId:string;html:string}|null>(null);
  const [ledgerTurn,setLedgerTurn]=useState(0)
  const [accessReady,setAccessReady]=useState(Boolean(practice))
  const [accessError,setAccessError]=useState('')
  const [operations,setOperations]=useState<PosOperations>(()=>posOperations({operations:practice?.operations}))
  const [menuOpen,setMenuOpen]=useState(false);const [lang,setLang]=usePortalLanguage();const [user,setUser]=useState<User|null>(()=>practice?.user||initialSession||null);const [loading,setLoading]=useState(!practice&&initialSession!==null);const [resetToken,setResetToken]=useState('');const [inviteToken,setInviteToken]=useState('');const [repeatSecret,setRepeatSecret]=useState('');const [newPassword,setNewPassword]=useState('');const [authMessage,setAuthMessage]=useState('')
  const [customerThread,setCustomerThread]=useState<{siteId:string;id:string}|null>(null)
  const [recordVisit,setRecordVisit]=useState(0)
  const [entryView,setEntryView]=useState(''),[entryRecord,setEntryRecord]=useState('')
  const [agendaToday,setAgendaToday]=useState<Transaction[]|null>(null)
  const [sites,setSites]=useState<Array<{siteId:string;slug:string;businessName:string;status:string}>>([]);const [site,setSite]=useState<ClientSite|null>(()=>practice?structuredClone(practice.site):null);const [membership,setMembership]=useState<any>(()=>practice?.membership||null);const [tab,setTab]=useState<Tab>((practiceStartTab as Tab)||'overview');const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');const [error,setError]=useState('');const [commerce,setCommerce]=useState<{orders:Transaction[];bookings:Transaction[]}>({orders:[],bookings:[]});const [calendars,setCalendars]=useState<Array<{id:string;summary:string;primary:boolean}>>([]);const [googleConfigured,setGoogleConfigured]=useState(false);const [billing,setBilling]=useState<BillingInfo|null>(null)

  const [chatUnread,setChatUnread]=useState(0)
  useEffect(()=>{
    setChatUnread(0)
    if(practice||!site?.siteId||!user?.id||membership?.role!=='owner')return
    const polling=startVisiblePolling(async signal=>{
      const result=await marketplaceRequest('messages?'+new URLSearchParams({scope:'owner',siteId:site.siteId}),undefined,signal)
      if(!signal.aborted)setChatUnread((result.conversations||[]).reduce((sum:number,t:{unread?:number})=>sum+(t.unread||0),0))
    },60000)
    const read=(event:Event)=>{if((event as CustomEvent).detail===site.siteId)polling.refresh()}
    window.addEventListener('wf-chat-read',read)
    return ()=>{polling.stop();window.removeEventListener('wf-chat-read',read)}
  },[site?.siteId,user?.id,membership?.role,practice])
  const mounted=useRef(true),authEpoch=useRef(0),openGeneration=useRef(0)
  const workspace=useRef({siteId:site?.siteId,userId:user?.id})
  workspace.current={siteId:site?.siteId,userId:user?.id}
  const captureWorkspace=()=>({...workspace.current,epoch:authEpoch.current})
  const currentWorkspace=(scope:ReturnType<typeof captureWorkspace>)=>mounted.current&&scope.epoch===authEpoch.current&&scope.siteId===workspace.current.siteId&&scope.userId===workspace.current.userId
  const reads=useRef({commerce:0,calendar:0,billing:0})
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;authEpoch.current++;openGeneration.current++}},[])

  const openSite=async(siteId:string,returnToIntegrations=false)=>{if(!confirmLeaveDrafts())return;const generation=++openGeneration.current,epoch=authEpoch.current;const detail=await api(`/.netlify/functions/client-admin?siteId=${encodeURIComponent(siteId)}`);if(!mounted.current||generation!==openGeneration.current||epoch!==authEpoch.current)return;const nextOperations=posOperations({operations:detail.posOperations});if(!detail.site?.siteId||!detail.membership?.role)throw new Error(lang==='es'?'No se pudo validar el acceso al negocio.':'Business access could not be validated.');workspace.current={siteId:detail.site.siteId,userId:workspace.current.userId};setCalendars([]);setCommerce({orders:[],bookings:[]});setBilling(null);setGoogleConfigured(false);setBusy(false);setEmailPreview(null);setSite(detail.site);setOperations(nextOperations);setMembership(detail.membership||null);let remembered:Tab='overview';try{const candidate=sessionStorage.getItem('wf-section:'+siteId) as Tab;const safe=['overview','website','catalog','team','locations','orders','bookings','customers','analytics','settings'];const capability=candidate==='team'||candidate==='locations'?'employees':candidate;if(safe.includes(candidate)&&(!detail.membership?.capabilities||detail.membership.capabilities.includes(capability)))remembered=candidate}catch{}const requested=new URLSearchParams(location.search).get('seccion');if(detail.membership.role==='owner'&&(requested==='messages'||requested==='reviews'||requested==='integrations'))remembered=requested;setTab(returnToIntegrations?'integrations':remembered);setMessage('');setError('')}
  const loadSites=async()=>{const epoch=authEpoch.current;setAccessReady(false);setAccessError('');try{const result=await api('/.netlify/functions/client-admin');if(!mounted.current||epoch!==authEpoch.current)return;if(!Array.isArray(result.sites))throw new Error(lang==='es'?'No se pudo validar la lista de negocios.':'The business list could not be validated.');setSites(result.sites);if(result.sites.length){const returnParams=new URLSearchParams(location.search);const returnSite=returnParams.get('siteId');const integrationReturn=returnParams.has('stripe')||returnParams.has('google')||returnParams.has('businessEmail');const preferred=returnSite&&result.sites.some((entry:any)=>entry.siteId===returnSite)?returnSite:site&&result.sites.some((entry:any)=>entry.siteId===site.siteId)?site.siteId:result.sites[0].siteId;await openSite(preferred,integrationReturn);if(integrationReturn){if(returnParams.get('businessEmail')==='permission_required')setError(lang==='es'?'Google no concedió permiso para enviar correo. Autoriza el envío de Gmail para recibir confirmaciones con código de reserva y PIN.':'Google did not grant email sending permission. Allow Gmail sending to deliver confirmations with the Booking ID and PIN.');else if(returnParams.get('businessEmail')==='error')setError(lang==='es'?'No se pudo completar la autorización del email del negocio. La conexión de Calendar es independiente.':'Business email authorization could not be completed. Calendar is connected separately.');history.replaceState({},'',location.pathname)}}else{setSite(null);setMembership(null)}}catch(e){if(!mounted.current||epoch!==authEpoch.current)return;const message=e instanceof Error?e.message:'Unable to load business access.';setAccessError(message);setError(message);throw e}finally{if(mounted.current&&epoch===authEpoch.current)setAccessReady(true)}}
  useEffect(()=>{if(practice)return;document.title='Portal administrativo | WebFactory PR';let active=true;const unsub=onAuthChange((_event,current)=>{if(!active)return;setUser(current);if(!current){authEpoch.current++;openGeneration.current++;workspace.current={siteId:undefined,userId:undefined};setEmailPreview(null);setAccessReady(false);setAccessError('');setSite(null);setSites([]);setMembership(null);setCommerce({orders:[],bookings:[]});setBilling(null);setCalendars([]);setTab('overview');setError('');setMessage('')}else if(_event==='login_remote'){void loadSites().catch(()=>setError('Unable to refresh business access.'))}});(async()=>{const epoch=authEpoch.current;try{const callback=await handleAuthCallback();if(!active||epoch!==authEpoch.current)return;if(callback?.type==='recovery'){setResetToken('recovery');return}if(callback?.type==='invite'&&callback.token){setInviteToken(callback.token);return}const current=initialSession!==undefined?initialSession:await getUser();if(!active||epoch!==authEpoch.current)return;setUser(current);if(current)await loadSites()}catch(e){if(active&&epoch===authEpoch.current)setError(e instanceof Error?e.message:'No se pudo abrir el portal.')}finally{if(active&&epoch===authEpoch.current)setLoading(false)}})();return()=>{active=false;unsub()}},[])
  useEffect(()=>{if(practice&&site)practice.draft(site)},[practice,site])
  useEffect(()=>{if(practice){practice.setUi('portalTab',tab);practice.emit('navigation.changed',{tab})}},[practice,tab])
  useEffect(()=>practice?.subscribe(event=>{if(event.name==='coach.navigate'){setTab(event.detail.tab);setMenuOpen(false)}}),[practice])
  useEffect(()=>{if(menuOpen)practice?.emit('menu.opened')},[practice,menuOpen])
  const catalogTarget=useRef<PageTarget['current']>(null)
  const teamTarget=useRef<PageTarget['current']>(null)
  const pageDraft=useRef(false)
  const websiteConflict=()=>tab==='website'&&!practice&&hasMultipleDrafts()&&pageDraft.current
    ?(lang==='es'?'Hay cambios en varias tarjetas. Descartar los cambios de contenido permite guardar las otras tarjetas por separado.':'Several cards have changes. Discard the page content draft to save other cards separately.'):''
  const save=async(section:string,value:unknown)=>{if(!site||busy)return;if(websiteConflict()){setError(websiteConflict());return;}const scope=captureWorkspace();setBusy(true);setError('');setMessage('');try{const result=await api('/.netlify/functions/client-admin',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId:site.siteId,section,value,revision:site.revision})});if(!currentWorkspace(scope))return;setSite(result.site);if(practice)setMessage(lang==='es'?'Ejemplo guardado. Tu negocio real no cambió.':'Sample saved. Your real business is unchanged.');else confirmAction('publish',lang==='es','portal');feedback.success()}catch(e){if(!currentWorkspace(scope))return;setError(e instanceof Error?e.message:(lang==='es'?'No se pudo guardar.':'The changes could not be saved.'));feedback.error()}finally{if(currentWorkspace(scope))setBusy(false)}}
  const saveSlug=async(nextSlug:string):Promise<{ok:boolean;message:string}>=>{
    if(websiteConflict())return {ok:false,message:websiteConflict()}
    if(!site||busy)return {ok:false,message:lang==='es'?'Espera a que termine el cambio anterior.':'Wait for the previous change to finish.'}
    const scope=captureWorkspace()
    setBusy(true);setError('');setMessage('')
    try{
      const result=await api('/.netlify/functions/client-admin',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId:site.siteId,section:'slug',value:nextSlug,revision:site.revision})})
      if(!currentWorkspace(scope))return {ok:false,message:'Workspace changed.'}
      setSite(result.site)
      setSites(entries=>entries.map(entry=>entry.siteId===site.siteId?{...entry,slug:result.site.slug}:entry))
      const success=practice?(lang==='es'?'Enlace de ejemplo guardado. No se publicó ningún cambio.':'Sample link saved. No change was published.'):(lang==='es'?'Enlace actualizado. La dirección anterior seguirá funcionando.':'Link updated. Your previous address will continue to work.')
      setMessage(success);feedback.success()
      return {ok:true,message:success}
    }catch(e){
      if(!currentWorkspace(scope))return {ok:false,message:'Workspace changed.'}
      const failure=e as {code?:string;status?:number}
      const message=publicSiteSlugMessage(failure?.code||'',lang,failure?.status)
      setError(message);feedback.error()
      return {ok:false,message}
    }finally{if(currentWorkspace(scope))setBusy(false)}
  }
  const [previousShift,setPreviousShift]=useState(false)
  useEffect(()=>{setPreviousShift(false)},[tab,site?.siteId])
  const kitchenRefresh=useRef<(()=>void)|null>(null)
  const loadCommerce=async(signal?:AbortSignal)=>{if(!site)return;const kitchen=tab==='kitchen'&&!practice;if(kitchen&&!signal){kitchenRefresh.current?.();return}const scope=captureWorkspace(),version=++reads.current.commerce;const result=await api(`/.netlify/functions/client-commerce-admin?siteId=${encodeURIComponent(site.siteId)}${kitchen?'&view=kitchen'+(previousShift?'&shift=previous':''):''}`,{signal});if(!signal?.aborted&&currentWorkspace(scope)&&version===reads.current.commerce)setCommerce({orders:result.orders,bookings:result.bookings})}
  const loadCalendar=async(signal?:AbortSignal)=>{if(!site)return;const scope=captureWorkspace(),version=++reads.current.calendar;const result=await api(`/.netlify/functions/google-calendar-status?siteId=${encodeURIComponent(site.siteId)}`,{signal});if(signal?.aborted||!currentWorkspace(scope)||version!==reads.current.calendar)return;setCalendars(result.calendars||[]);setGoogleConfigured(result.configured);if(result.message)setError(result.message)}
  const loadBilling=async(signal?:AbortSignal)=>{if(!site)return;const scope=captureWorkspace(),version=++reads.current.billing;const result=await api(`/.netlify/functions/subscription-readiness?siteId=${encodeURIComponent(site.siteId)}`,{signal});if(!signal?.aborted&&currentWorkspace(scope)&&version===reads.current.billing)setBilling(result)}
  useEffect(()=>{if(trainingCourse&&!practice)return;const controller=new AbortController(),scope=captureWorkspace();const failure=(e:Error)=>{if(!controller.signal.aborted&&currentWorkspace(scope))setError(e.message)};if(['overview','orders','bookings','analytics'].includes(tab)||tab==='kitchen'&&practice)void loadCommerce(controller.signal).catch(failure);if((tab==='integrations'||tab==='team'&&membership?.role==='owner')&&!practice)void loadCalendar(controller.signal).catch(failure);if(tab==='billing'&&!practice)void loadBilling(controller.signal).catch(failure);return()=>controller.abort()},[tab,site?.siteId,trainingCourse,membership?.role])
  useEffect(()=>{
    if(tab!=='kitchen'||!site||!user||trainingCourse||practice)return
    let stopped=false,loadError=''
    const polling=startVisiblePolling(async signal=>{
      try{await loadCommerce(signal);if(!stopped&&loadError){const previous=loadError;setError(current=>current===previous?'':current);loadError=''}}
      catch(e){if(!stopped&&!loadError){loadError=e instanceof Error?e.message:'Request failed.';setError(loadError)}}
    },4000,{timeoutMs:15000})
    kitchenRefresh.current=polling.refresh
    return()=>{stopped=true;kitchenRefresh.current=null;polling.stop()}
  },[tab,site?.siteId,user?.id,trainingCourse,practice,previousShift])
  const waitlistOn=Boolean(site&&!practice&&!trainingCourse&&['owner','admin'].includes(membership?.role)&&site.settings?.waitlistEnabled===true)
  const [freed,setFreed]=useState<{siteId:string;openings:Opening[];more:boolean}|null>(null)
  const loadOpenings=useCallback(async(signal?:AbortSignal)=>{
    if(!site?.siteId||!waitlistOn)return
    const siteId=site.siteId,result=await api('/.netlify/functions/client-booking-waitlist?'+new URLSearchParams({siteId,openings:'1'}),{signal})
    if(!signal?.aborted)setFreed({siteId,openings:Array.isArray(result.openings)?result.openings:[],more:result.more===true})
  },[site?.siteId,waitlistOn])
  // Runs once the bookings settle, and again after one is cancelled or added.
  useEffect(()=>{
    if(!waitlistOn||!['overview','bookings'].includes(tab))return
    const controller=new AbortController(),timer=window.setTimeout(()=>void loadOpenings(controller.signal).catch(()=>{}),500)
    return()=>{controller.abort();window.clearTimeout(timer)}
  },[loadOpenings,waitlistOn,tab,commerce.bookings])
  const openings=waitlistOn&&freed?.siteId===site?.siteId?freed!.openings:[]
  // The loaded history stops at 250 bookings by creation date. Past that point,
  // ask the agenda for today so an older reservation is never left out.
  useEffect(()=>{
    setAgendaToday(null)
    if(tab!=='overview'||!site||practice||trainingCourse||commerce.bookings.length<250)return
    let active=true
    const now=Date.now(),query=new URLSearchParams({siteId:site.siteId,start:new Date(now-864e5).toISOString(),end:new Date(now+864e5).toISOString()})
    void api('/.netlify/functions/client-booking-agenda?'+query).then(result=>{if(active&&Array.isArray(result.bookings))setAgendaToday(result.bookings)}).catch(()=>{})
    return()=>{active=false}
  },[tab,site?.siteId,commerce.bookings,practice,trainingCourse])
  useEffect(()=>{
    if(!site||!user||practice||trainingCourse||tab==='kitchen')return
    if(!['owner','admin'].includes(membership?.role)&&!membership?.capabilities?.some((c:string)=>c==='orders'||c==='bookings'))return
    const polling=startVisiblePolling(loadCommerce,60000,{immediate:!['overview','orders','bookings','analytics'].includes(tab)})
    return polling.stop
  },[site?.siteId,user?.id,membership,tab,trainingCourse,practice])
  const resetPassword=async()=>{const es=lang==='es';if(newPassword!==repeatSecret)return setError(lang==='es'?'Las contraseñas no coinciden.':'Passwords do not match.');if(Array.from(newPassword).length<8)return setError(es?'Usa una contraseña de al menos 8 caracteres.':'Use a password of at least 8 characters.');setBusy(true);try{let current:User|null;if(inviteToken){const invited=await acceptInvite(inviteToken,newPassword);if(!invited.email)throw new Error(es?'La invitación no contiene un email válido.':'The invitation does not contain a valid email.');current=invited}else{current=await updateUser({password:newPassword})}setResetToken('');setInviteToken('');setAuthMessage(es?'Contraseña guardada.':'Password saved.');setUser(current);if(current)await loadSites()}catch(e){setError(e instanceof Error?e.message:(es?'No se pudo guardar la contraseña.':'The password could not be saved.'))}finally{setBusy(false)}}
  const signOut=async()=>{if(practice){practice.emit('exit.requested');return}if(!confirmLeaveDrafts())return;try{await logout();setUser(null);setSite(null);setSites([]);setMembership(null);setCommerce({orders:[],bookings:[]});setBilling(null);setCalendars([]);setTab('overview');setError('');setMessage('')}catch{setError(lang==='es'?'No se pudo confirmar el cierre de sesión. Inténtalo de nuevo.':'Sign out could not be confirmed. Please try again.')}}
  const [refunding,setRefunding]=useState<{siteId:string;record:Transaction}|null>(null)
  const transactionAction=async(record:Transaction,action:string,trackingUrl?:string,kitchenEdit?:KitchenEdit)=>{if(!site||busy)return;if(action==='record_refund'){setRefunding({siteId:site.siteId,record});return}const es=lang==='es';const [actionName,kitchenStatus]=action.split(':');const payload:any={siteId:site.siteId,kind:record.kind,transactionId:record.transactionId,action:actionName,...(kitchenEdit?{kitchenEdit}:{}),...(kitchenStatus?{kitchenStatus}:{}),...(trackingUrl?{trackingUrl}:{})};if(actionName==='mark_paid'&&String(record.paymentStatus)==='partial'&&'manualCents' in record&&'splitMethod' in record){
      payload.manualCents=record.manualCents
      payload.splitMethod=record.splitMethod
    }
    if(actionName==='cancel_storefront_checkout'&&!confirm(es?'¿Cancelar este pago en línea? Stripe se verificará antes de liberar el inventario.':'Cancel this online payment? Stripe will be checked before inventory is released.'))return;if(['review_booking_balance','close_booking_balance'].includes(actionName)){
      if(actionName==='close_booking_balance'&&!confirm(es?'¿Cerrar este checkout solo si el servidor confirma que no hay un pago pendiente ni realizado? La cita se conserva; después podrás cancelarla o registrar el pago presencial.':'Close this checkout only if the server confirms no payment is pending or received? The booking is preserved; you can then cancel it or record an in-person payment.'))return;
      setBusy(true);setError('');setMessage('');
      try{const result=await api('/.netlify/functions/client-commerce-admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,expectedBalanceAttempt:record.balanceAttempt?.attempt})});await loadCommerce();setMessage(result.reconciliation?.state==='closed'?(es?'Checkout impagado cerrado. Ya puedes gestionar o cancelar la cita.':'Unpaid checkout closed. You can now manage or cancel the booking.'):result.reconciliation?.state==='settled'?(es?'Pago verificado y vinculado a la cita. La cancelación no realiza un reembolso.':'Payment verified and linked to the booking. Cancelling does not issue a refund.'):(es?'Revisión completada. Consulta el estado del cobro en la cita.':'Review completed. Check the checkout status on the booking.'));feedback.success()}catch(e){setError(e instanceof Error?e.message:(es?'No se pudo revisar el cobro.':'The checkout could not be reviewed.'));feedback.error()}finally{setBusy(false)}return
    }if(actionName==='preview_confirmation'){setBusy(true);setError('');try{const result=await api('/.netlify/functions/client-commerce-admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});setEmailPreview({siteId:site.siteId,html:result.html})}catch(e){setError(e instanceof Error?e.message:'Could not load confirmation.')}finally{setBusy(false)}return}if(actionName==='refund'){const remaining=cardRefundLeft(record);const amountText=prompt(es?`Monto a reembolsar (máximo ${money(remaining)}):`:`Refund amount (maximum ${money(remaining)}):`,(remaining/100).toFixed(2));if(amountText===null)return;const amount=Number(amountText);if(!Number.isFinite(amount)||amount<=0||Math.round(amount*100)>remaining){setError(es?'El monto del reembolso no es válido.':'The refund amount is invalid.');feedback.warning();return}const reason=prompt(es?'Motivo del reembolso (opcional):':'Refund reason (optional):','')??'';payload.amount=amount;payload.reason=reason;}else if(actionName==='mark_paid'&&record.kind==='order'&&!confirm(payload.splitMethod?`${es?'¿Recibiste':'Did you receive'} ${money(payload.manualCents)} · ${payload.splitMethod==='cash'?(es?'Efectivo':'Cash'):'ATH Móvil'}?`:es?'¿Confirmaste que recibiste el pago de esta orden? Se registrará el pago y se completarán sus registros pendientes; no vuelvas a cobrar si ya pagó.':'Have you confirmed receipt of payment for this order? Its payment and pending records will be completed; do not collect again if already paid.'))return;else if(actionName==='cancel_in_person'&&!confirm(es?'¿Cancelar esta orden sin cobrar y liberar sus unidades reservadas?':'Cancel this unpaid order and release its reserved units?'))return;else if(actionName==='recover_pos'&&!confirm(es?'¿Confirmaste el pago presencial y deseas recuperar los registros de esta misma venta sin cobrar ni reenviar correos?':'Have you confirmed the in-person payment and want to recover this same sale without charging or resending emails?'))return;else if(actionName==='recover_ath'&&!confirm(es?'¿Volver a verificar este pago con ATH y completar sus registros pendientes sin reenviar correos?':'Verify this payment with ATH again and complete pending records without resending emails?'))return;else if(!['recover_ath','recover_pos','cancel_in_person','cancel_storefront_checkout',...(record.kind==='order'?['mark_paid']:[])].includes(actionName)&&!['kitchen_status','sync_calendar','invite_customer'].includes(actionName)&&!confirm(confirmText(record,actionName,payload.amount,es)))return;setBusy(true);try{await api('/.netlify/functions/client-commerce-admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});await loadCommerce();setMessage(es?'Transacción actualizada.':'Transaction updated.');feedback.success()}catch(e){setError(e instanceof Error?e.message:(es?'No se pudo actualizar.':'The transaction could not be updated.'));feedback.error()}finally{setBusy(false)}}

  if(loading)return <PortalLoadingCard lang={lang} setLang={setLang}/>
  if(resetToken||inviteToken)return <main className="ca-page wf-unified-access"><PortalAccessHeader lang={lang} setLang={setLang}/><PortalSceneCopy lang={lang}/><section className="ca-login portal-login-card" translate="no"><AdaptiveLogo alt="WebFactory PR"/><h1>{lang==='es'?'Establece tu contraseña':'Set your password'}</h1><AccountPassword es={lang==='es'} name="newPassword" label={lang==='es'?'Nueva contraseña':'New password'} fresh hint value={newPassword} onChange={setNewPassword}/><AccountPassword es={lang==='es'} name="repeatPassword" label={lang==='es'?'Confirmar contraseña':'Confirm password'} fresh value={repeatSecret} onChange={setRepeatSecret}/><button onClick={resetPassword} disabled={busy}>{lang==='es'?'Guardar contraseña':'Save password'}</button>{error&&<div className="ca-error">{error}</div>}</section></main>
  if(!user)return <main className="ca-page wf-unified-access"><PortalAccessHeader lang={lang} setLang={setLang}/><PortalSceneCopy lang={lang}/><LoginPanel lang={lang} onLogin={async current=>{setUser(current);await loadSites()}}/></main>
  if(!site&&!accessReady)return <PortalLoadingCard lang={lang} setLang={setLang}/>
  if(!site)return <main className="ca-page wf-platform-empty"><PlatformHeader lang={lang} setLang={setLang}><a href="/">Marketplace</a><button type="button" onClick={signOut}>{lang==='es'?'Cerrar sesión':'Sign out'}</button></PlatformHeader><section className="ca-empty">
    <h1>{accessError?(lang==='es'?'No se pudieron cargar tus negocios.':'Your businesses could not be loaded.'):(lang==='es'?'No hay negocios asignados.':'No businesses are assigned.')}</h1>
    {accessError?<><p role="alert">{accessError}</p><button type="button" className="ca-primary-link" onClick={()=>void loadSites().catch(()=>{})}>{lang==='es'?'Reintentar':'Try again'}</button></>:<><p>{lang==='es'?'Completa el Builder con este mismo email para crear tu website y activar la prueba gratis.':'Complete the Builder with this same email to create your website and activate the free trial.'}</p><a className="ca-primary-link" href="/builder">{lang==='es'?'Abrir Builder':'Open Builder'}</a></>}
  </section></main>

  const trainingScope:TrainingScope={siteId:site.siteId,userId:user.id,role:membership?.role||'',capabilities:Array.isArray(membership?.capabilities)?membership.capabilities:[],design:site.design,category:site.business.category,operations}
  const startTraining=(id:string)=>{unlockVoice();
    if(!availableCourses(trainingScope).some(course=>course.id===id))return
    try{if(sessionStorage.getItem(`wf-pos-active:${site.siteId}:${user.id}`)){setError(lang==='es'?'Verifica el cobro pendiente antes de abrir Training. Tu venta permanece en el POS.':'Verify the pending payment before opening Training. Your sale remains in the POS.');return}}catch{}
    if(confirmLeaveDrafts())setTrainingCourse(id)
  }
  const helpCourse=courseForTab(tab,trainingScope)
  const publicUrl=`/sites/${site.slug}`;const t=portalCopy[lang];const displayBusinessName=lang==='es'?(site.business.nameEs||site.business.nameEn||site.business.name):(site.business.nameEn||site.business.name||site.business.nameEs||'')
  const accentColor = site.design?.secondary || '#3C86F6'
  const posAccent = posBrandPair(site.design?.secondary || '')
  const capabilities=posCapabilities(site,operations)
  const isFoodBusiness=capabilities.kitchen||tableCount(site)>0||commerce.orders.some(order=>Boolean(order.queueNumber))
  let hasPendingPos=false;try{hasPendingPos=Boolean(sessionStorage.getItem(`wf-pos-active:${site.siteId}:${user.id}`))}catch{}
  const allowedNav=(items:Array<[Tab,string]>)=>items.filter(([id])=>(!practice||id!=='training')&&(id==='profile'||(id==='audience'||id==='reviews'||id==='messages')&&!practice&&membership?.role==='owner'||id==='appearance'||id==='training'||id==='security'||!membership?.capabilities||membership.capabilities.includes(id==='team'||id==='locations'?'employees':id==='redesign'?'website':id)))
  const navGroups=[
    {title:lang==='es'?'Inicio':'Home',items:allowedNav([
      ['overview',t.overview],
      ['training',t.training],
      ['analytics',lang==='es'?'Resultados':'Business results']
    ])},
    {title:lang==='es'?'Ventas':'Sales',items:allowedNav([
      ...(operations.cashierEnabled||hasPendingPos?[['pos','POS'] as [Tab,string]]:[]),...(isFoodBusiness?[['kitchen',lang==='es'?'Preparar órdenes':'Prepare orders'] as [Tab,string]]:[]),['orders',lang==='es'?'Ver órdenes':'View orders'],
      ['payments',lang==='es'?'Cobros y pagos':'Payments'],
      ['customers',lang==='es'?'Ver clientes':'View customers']
    ])},
    {title:lang==='es'?'Agenda':'Schedule',items:allowedNav([
      ['bookings',lang==='es'?'Ver citas':'View appointments']
    ])},
    {title:lang==='es'?'Equipo':'Team',items:allowedNav([
      ['team',lang==='es'?'Empleados':'Employees'],
      ['locations',lang==='es'?'Sucursales':'Locations']
    ])},
    {title:lang==='es'?'Página y catálogo':'Website and catalog',items:allowedNav([
      ['website',lang==='es'?'Editar página':'Edit website'],
      ['share',lang==='es'?'Compartir página':'Share website'],
      ['catalog',lang==='es'?'Productos y servicios':'Products and services'],
      ['marketing',lang==='es'?'Promoción':'Marketing']
    ])},
    {title:'Marketplace',items:allowedNav([
      ...(!practice&&membership?.role==='owner'?[['audience',lang==='es'?'Audiencia del Marketplace':'Marketplace audience'] as [Tab,string],
      ['messages',(lang==='es'?'Mensajes':'Messages')+(chatUnread?' ('+chatUnread+')':'')] as [Tab,string],
      ['reviews',lang==='es'?'Reseñas':'Reviews'] as [Tab,string]]:[])
    ])},
    {title:lang==='es'?'Configuración':'Settings',items:allowedNav([
      ['integrations',lang==='es'?'Conexiones':'Connected apps'],
      ['settings',lang==='es'?'Ajustes del negocio':'Business settings'],
      ['billing',lang==='es'?'Plan y pagos WebFactory':'WebFactory plan']
    ])},
    {title:lang==='es'?'Mi cuenta':'My account',items:allowedNav([
      ['profile',lang==='es'?'Mi perfil':'My profile'],
      ['security',lang==='es'?'Seguridad':'Security'],
      ['appearance',lang==='es'?'Personalización':'Personalization']
    ])},
  ].filter(group=>group.items.length)
  const securityPending=!practice&&membership?.role==='owner'&&user.mfa?.enrolled===false
  const day=bookingsToday(agendaToday||commerce.bookings,site.settings.timezone||'America/Puerto_Rico')
  const ordersToReview=commerce.orders.filter(needsReview).length
  const stock=lowStock(site.catalog)
  const zone=site.settings.timezone||'America/Puerto_Rico',waitingPeople=new Set(openings.flatMap(row=>row.people.map(person=>person.id))).size
  const waitingText=lang==='es'?`${waitingPeople} ${waitingPeople===1?'persona espera':'personas esperan'}`:`${waitingPeople} ${waitingPeople===1?'person':'people'} waiting`
  const persistentNotices=[...openings.length?[{id:'waitlist-openings',target:'waitlist-openings',module:'bookings',title:lang==='es'?`${openings.length===1?'Un espacio libre':openings.length+' espacios libres'} · ${waitingText}`:`${openings.length===1?'One free time':openings.length+' free times'} · ${waitingText}`,description:openingTime(openings[0].start,lang,zone),date:openings[0].start}]:[],...securityPending?[{id:'complete-mfa',module:'security',title:lang==='es'?'Completa la seguridad de tu cuenta':'Complete your account security',description:lang==='es'?'Activa la autenticación de dos factores para proteger tu negocio.':'Enable two-factor authentication to protect your business.',date:'2026-01-01T00:00:00.000Z'}]:[]]
  return <>{trainingCourse&&!practice&&<Suspense fallback={<PortalLoadingCard lang={lang} setLang={setLang}/>}><TrainingSession scope={trainingScope} courseId={trainingCourse} lang={lang} onCourseChange={id=>{if(availableCourses(trainingScope).some(course=>course.id===id))setTrainingCourse(id)}} onExit={()=>{setTrainingCourse(null);setTrainingEpoch(value=>value+1)}}/></Suspense>}<div className="wf-workspace-host" hidden={Boolean(trainingCourse&&!practice)} inert={Boolean(trainingCourse&&!practice)} style={trainingCourse&&!practice?{display:'none'}:undefined}><WorkspaceActivityProvider value={Boolean(trainingCourse&&!practice)}><DashboardProvider lang={lang} key={site.siteId+user.id} siteId={site.siteId} userId={user.id} name={String(user.userMetadata?.full_name||user.email||'')}><PortalPanelProvider lang={lang}><main className={"gd-client-dashboard gd-dashboard"+(practice?" wf-practice-portal":"")} onClickCapture={event=>{if(!practice)return;const anchor=(event.target as Element).closest?.('a');if(!anchor)return;const href=anchor.getAttribute('href')||'';if(href==='#practice-display'){event.preventDefault();practice.setSurface('display')}else if(href==='#practice-kiosk'){event.preventDefault();practice.setSurface('kiosk')}else if(!href.startsWith('#')){event.preventDefault();practice.emit('navigation.blocked')}}} onSubmitCapture={event=>{if(practice)event.preventDefault()}} style={{'--ca-pos-accent':posAccent.background,'--ca-pos-accent-text':posAccent.foreground,'--ca-pos-primary':/^#[a-f\d]{6}$/i.test(site.design?.primary||'')?site.design!.primary:'#0b1529','--ca-primary':site.design?.primary||'#0B1529','--ca-accent':accentColor,'--ca-accent-text':contrastTextColor(accentColor)} as React.CSSProperties}>
    {refunding?.siteId===site.siteId&&<RefundDialog key={refunding.record.transactionId} record={refunding.record} lang={lang} onClose={text=>{setRefunding(null);if(text)setMessage(text);void loadCommerce()}} send={async input=>{setError('');setMessage('');return (await api('/.netlify/functions/client-commerce-admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId:site.siteId,kind:refunding.record.kind,transactionId:refunding.record.transactionId,action:'record_refund',...input})})).record}}/>}
    {emailPreview?.siteId===site.siteId&&<ConfirmationPreview key={site.siteId} html={emailPreview.html} lang={lang} onClose={()=>setEmailPreview(null)}/>}
    <Workspace onMenuSearch={practice?(detail:unknown)=>practice.emit('menu.searched',detail):undefined} persistentNotices={persistentNotices} audienceSummary={!practice&&membership?.role==='owner'?<MarketplaceAudience key={site.siteId} siteId={site.siteId} lang={lang} detail={false} navigate={setTab}/>:undefined} noticeScope={JSON.stringify([user.id,site.siteId,...practice?['practice']:[]])} messageUnread={chatUnread} error={error} notice={message} priorityContent={!practice&&typeof location!=='undefined'&&new URLSearchParams(location.search).has('kioskSale')?<KioskCashConfirmation key={'kiosk-cash-'+site.siteId} siteId={site.siteId} lang={lang} onConfirmed={()=>{void loadCommerce().catch(()=>{})}}/>:null} overview={{
       role:({owner:lang==='es'?'Dueño':'Owner',admin:lang==='es'?'Administrador':'Administrator',employee:lang==='es'?'Empleado':'Employee'} as Record<string,string>)[membership?.role]||membership?.role||'',
       timezone:site.settings.timezone||'America/Puerto_Rico',
       tiles:[
         {id:'bookings',view:'today',amount:day.done,total:day.total,value:day.total,caption:lang==='es'?'Citas de hoy':'Appointments today',
           note:day.next?(lang==='es'?'Próxima: ':'Next: ')+new Date(day.next.start!).toLocaleTimeString(lang==='es'?'es-PR':'en-US',{timeZone:site.settings.timezone||'America/Puerto_Rico',hour:'numeric',minute:'2-digit'})+(day.next.customer?.name?' · '+day.next.customer.name:'')
             :day.total?(lang==='es'?'No quedan más por hoy':'None left today'):(lang==='es'?'Sin citas para hoy':'No appointments today')},
         ...openings.length?[{id:'bookings',target:'waitlist-openings',amount:0,total:openings.length,value:openings.length,caption:lang==='es'?'Espacios por llenar':'Times to fill',note:waitingText}]:[],
         {id:'orders',view:ordersToReview?'review':undefined,amount:commerce.orders.length-ordersToReview,total:commerce.orders.length,value:ordersToReview,caption:lang==='es'?'Por revisar':'To review',
           note:!commerce.orders.length?(lang==='es'?'Sin órdenes todavía':'No orders yet'):lang==='es'?`${commerce.orders.length-ordersToReview} de ${commerce.orders.length} al día`:`${commerce.orders.length-ordersToReview} of ${commerce.orders.length} up to date`},
         stock.tracked?{id:'catalog',target:'low-stock',amount:stock.tracked-stock.low.length,total:stock.tracked,value:stock.low.length,caption:lang==='es'?'Inventario bajo':'Low stock',
           note:stock.low.length?stock.low.slice(0,2).map(item=>lang==='es'?item.nameEs||item.name||item.nameEn:item.nameEn||item.name).join(', ')+(stock.low.length>2?` +${stock.low.length-2}`:''):(lang==='es'?'Todo con existencias':'Everything in stock')}
         :{id:'catalog',amount:productCount(site.catalog.filter(c=>c.active)),total:productCount(site.catalog),caption:lang==='es'?'Visibles':'Visible'}
       ],
       activity:[...commerce.orders,...commerce.bookings].map(r=>({id:r.transactionId,module:r.kind==='booking'?'bookings':'orders',title:r.customer?.name||r.transactionId,description:(r.kind==='booking'?(lang==='es'?'Reservación':'Booking'):(lang==='es'?'Orden':'Order'))+(r.status?' · '+(pendingNotice(r,lang==='es')||recordLabel(r.status,lang==='es')):''),actionable:Boolean(pendingNotice(r,lang==='es')),noticeDate:r.updatedAt||r.createdAt,date:r.start||r.createdAt}))
     }} lang={lang} activeItem={tab} name={displayBusinessName||site.slug} email={user.email||""} isExpanded={menuOpen} onExpandedChange={setMenuOpen} navigationId="ca-business-menu" mobileToggleClass="ca-mobile-menu-toggle" primaryItemIds={["overview","pos","bookings","team","website"]}
      groups={navGroups.map(group=>({title:group.title,items:group.items.map(([id,label])=>({id,label}))}))}
      loadNotifications={async signal=>{
        const scope=captureWorkspace();
        const fresh=await api('/.netlify/functions/client-commerce-admin?siteId='+encodeURIComponent(site.siteId),{signal});
        if(signal.aborted||!currentWorkspace(scope))return [];
        if(tab!=='kitchen'){reads.current.commerce++;setCommerce({orders:fresh.orders,bookings:fresh.bookings})}
        return [...fresh.orders,...fresh.bookings].filter(r=>pendingNotice(r,lang==='es')).map((r:Transaction)=>({
          id:r.transactionId,module:r.kind==='booking'?'bookings':'orders',title:r.customer?.name||r.transactionId,
          description:pendingNotice(r,lang==='es'),date:r.updatedAt||r.createdAt
        }));
      }}
      onNavigate={(value,recordId,view)=>{const id=value as Tab;if(id!==tab&&!confirmLeaveDrafts())return false;setEntryView(view||'');setEntryRecord(recordId||'');if(id===tab&&(id==='orders'||id==='bookings'))setRecordVisit(n=>n+1);setTab(id);try{sessionStorage.setItem('wf-section:'+site.siteId,id)}catch{}if(matchMedia('(max-width:820px)').matches)setMenuOpen(false);setMessage('');setError('')}}
      onLogout={signOut} logoutLabel={lang==='es'?'Salir':'Sign out'} links={[{id:'website-link',label:lang==='es'?'Ver mi página ↗':'View my website ↗',href:publicUrl,external:true}]}
      controls={<><div className="wf-header-preferences"><HeaderPreferences lang={lang} setLang={setLang}/></div>{sites.length>1&&<label className="ca-site-switcher"><span>{lang==='es'?'Cambiar página':'Switch page'}</span><select disabled={busy} value={site.siteId} onChange={e=>openSite(e.target.value).catch(err=>setError(err instanceof Error?err.message:String(err)))}>{sites.map(entry=><option value={entry.siteId} key={entry.siteId}>{entry.businessName||entry.slug}</option>)}</select></label>}</>}>
    <section id="ca-business-menu-content" tabIndex={-1} className="gd-client-work gd-content" data-training-panel={practice?tab:undefined}><header><div><small>{lang==='es'?'MI NEGOCIO':'MY BUSINESS'}</small><h1>{displayBusinessName}</h1></div><div>{!practice&&helpCourse&&<button type="button" className="wf-training-help" onClick={()=>startTraining(helpCourse)}>{lang==='es'?'Enséñame':'Show me how'}</button>}<span className={`ca-status ${site.status}`}>{siteStatusText(site.status,lang)}</span></div></header>{securityPending&&tab!=='security'&&<div className="ca-help-card" role="status"><div><strong>{lang==='es'?'Configuración de seguridad pendiente':'Security setup pending'}</strong><p>{lang==='es'?'Activa 2FA para proteger tu negocio.':'Enable 2FA to protect your business.'}</p><button type="button" className="btn secondary" onClick={()=>{if(confirmLeaveDrafts())setTab('security')}}>{lang==='es'?'Configurar 2FA':'Set up 2FA'}</button></div></div>}{tab!=='pos'&&message&&<div className="ca-success" role="status">{message}</div>}{tab!=='pos'&&error&&<div className="ca-error" role="alert">{error}</div>}{tab!=='overview'&&tab!=='pos'&&portalHelp[lang][tab]&&<aside className="ca-help-card" aria-live="polite"><span aria-hidden="true">💡</span><details key={tab} open={!matchMedia('(max-width:600px)').matches}><summary><h2>{portalHelp[lang][tab]!.title}</h2></summary><p>{portalHelp[lang][tab]!.description}</p><small>{portalHelp[lang][tab]!.tip}</small></details></aside>}
      {['profile','security'].includes(tab)&&<PortalProfile key={tab} lang={lang} email={user.email||''} business={displayBusinessName} role={membership?.role||'employee'} permissions={membership?.capabilities||[]} initialSection={tab==='security'?'security':'details'} showPreferences={false} security={practice?<PracticeSensitivePanel kind="security" lang={lang}/>:<><AccountSecurity es={lang==='es'} email={user.email||''} returnTo="/client-admin/"/><MfaSettings lang={lang} allowDisable={membership?.role!=='owner'}/></>}/>}
       {tab==='appearance'&&<PersonalizationHub key={site.siteId+user.id} site={site} lang={lang} canManageKiosk={['owner','manager'].includes(membership?.role)&&membership?.capabilities?.includes('settings')&&membership?.capabilities?.includes('pos')} canEditWebsite={['owner','admin'].includes(membership?.role)&&(!membership?.capabilities||membership.capabilities.includes('website'))} onOpenBuilder={()=>{if(confirmLeaveDrafts())setTab('redesign')}}/>}
      {tab==='training'&&<PortalTraining key={site.siteId+':'+user.id+':'+membership?.role+':'+trainingEpoch} lang={lang} scope={trainingScope} onStart={startTraining} onExit={()=>setTab('overview')}/>}
      {tab==='overview'&&(['owner','admin'].includes(membership?.role)?<><BusinessControlCenter reportsOnly={!practice} site={site} commerce={commerce} lang={lang} role={membership.role} onNavigate={id=>{if(confirmLeaveDrafts())setTab(id as Tab)}} canNavigate={id=>navGroups.some(group=>group.items.some(([tab])=>tab===id))}/><Overview site={site} commerce={commerce} lang={lang} onSave={value=>save('business',value)} busy={busy}/></>:<EmployeeWorkspace site={site} membership={membership} commerce={commerce} lang={lang} onAction={transactionAction}/>)}
      {tab==='website'&&<>
        {!practice&&membership?.role==='owner'&&allowedNav([['website','']]).length>0&&
          <Panel title={lang==='es'?'Contenido de la página':'Page content'}>
            {['active','trialing','trial','complimentary'].includes(site.servicePlan?.subscriptionStatus||'')&&
              <PageContent
                onCatalog={allowedNav([['catalog','']]).length?id=>{
                  if((id?!site.catalog.some(item=>item.id===id):productCount(site.catalog)>=100)||!confirmLeaveDrafts())return
                  catalogTarget.current={id}
                  setTab('catalog')
                }:undefined}
                onTeam={allowedNav([['team','']]).length?id=>{
                  if((id?!site.employees.some(item=>item.id===id):site.employees.length>=100)||!confirmLeaveDrafts())return
                  teamTarget.current={id}
                  setTab('team')
                }:undefined}
                onLocations={allowedNav([['locations','']]).length?()=>{if(confirmLeaveDrafts())setTab('locations')}:undefined}
                draftRef={pageDraft} key={site.siteId+':'+site.revision} site={site} lang={lang} busy={busy} save={value=>save('business',value)} Fields={BusinessFields}/>}
            <div className="wf-page-actions">
              {allowedNav([['catalog',lang==='es'?'Productos y servicios':'Products and services'],['team',lang==='es'?'Empleados':'Team'],['locations',lang==='es'?'Sucursales':'Locations']]).map(([id,title])=>
                <button type="button" className="btn secondary" key={id} onClick={()=>{if(confirmLeaveDrafts())setTab(id)}}>{title}</button>)}
            </div>
          </Panel>}
        <WebsitePanel key={site.siteId} site={site} lang={lang} onSave={saveSlug} onReload={()=>openSite(site.siteId)} busy={busy} canEdit={['owner','admin'].includes(membership?.role)}/><HoursEditor site={site} setSite={setSite} lang={lang} onSave={hours=>save('hours',hours)} busy={busy}/>{['owner','admin'].includes(membership?.role)&&<>
        <Panel title={lang==='es'?'Enlaces y redes':'Links and socials'}><SiteSocialEditor key={site.siteId+':'+site.revision} business={site.business} lang={lang} busy={busy} onSave={socialLinks=>save('business',{socialLinks})}/></Panel>
        {!practice&&siteCanPublishMusic(site)&&<Panel title={lang==='es'?'Música del sitio':'Website music'}><SiteMusicEditor key={site.siteId+':'+site.revision} siteId={site.siteId} value={site.music} lang={lang} busy={busy} onSave={music=>save('music',music)}/></Panel>}
      </>}</>}
      {tab==='redesign'&&(practice?<Suspense fallback={<p role="status">{lang==='es'?'Abriendo Builder…':'Opening Builder…'}</p>}><PracticeBuilder lang={lang}/></Suspense>:<Panel title={lang==='es'?'Rediseña tu website':'Redesign your website'} text={lang==='es'?'Cambia el diseño, el template, la marca y la categoría de tu negocio desde Builder.':'Change your design, template, brand and business category in Builder.'}>{['active','trialing','trial','complimentary'].includes(site.servicePlan?.subscriptionStatus||'')?<a className="ca-primary-link" href={`/builder?edit=${encodeURIComponent(site.siteId)}`}>{lang==='es'?'Abrir Builder para rediseñar ↗':'Open Builder to redesign ↗'}</a>:<p>{lang==='es'?'Activa tu suscripción para rediseñar la página.':'Activate your subscription to redesign the website.'}</p>}
      {['owner','admin'].includes(membership?.role)&&['active','trialing','trial','complimentary'].includes(site.servicePlan?.subscriptionStatus||'')&&
       <details className="ca-batch"><summary>{lang==='es'?'Historial de temas':'Theme history'}</summary>
       <p>{lang==='es'?'Se guardan hasta diez cambios de plantilla, variantes, estilo y colores desde esta actualización.':'Up to ten template, variant, style and color changes are saved starting with this update.'}</p>
       {(site.themeHistory||[]).map(({revision,at,theme})=><article key={revision}>
        <strong>{theme.templateName||theme.templateSlug||(lang==='es'?'Personalizado':'Custom')} · {theme.style}</strong>
        <p>{new Date(at).toLocaleString(lang==='es'?'es-PR':'en-US')} · {theme.primary} / {theme.secondary}{theme.composition?.selections.length? ` · ${theme.composition.selections.length} ${lang==='es'?'variantes':'variants'}`:''}</p>
        <button type="button" disabled={busy} onClick={()=>{
         if(window.confirm(lang==='es'?'¿Restaurar y publicar este tema? El catálogo y los textos se conservan.':'Restore and publish this theme? Catalog and text are preserved.'))void save('design',{...theme,composition:theme.composition??null})
        }}>{lang==='es'?'Restaurar tema':'Restore theme'}</button>
       </article>)}</details>}
      </Panel>)}
      {tab==='locations'&&<LocationEditor key={site.siteId} site={site} lang={lang} onSave={locations=>save('business',{...site.business,locations})} busy={busy}/>}
      {tab==='share'&&<BusinessQrPanel siteId={site.siteId} slug={site.slug} businessName={site.business?.name||site.business?.nameEn||site.slug} lang={lang} revision={site.revision} accent={site.design?.secondary||site.design?.primary||'#3C86F6'}/>}
      {tab==='kitchen'&&<KitchenPanel key={site.siteId} config={site.kitchenRouting} catalog={site.catalog} saveRouting={membership?.role==='owner'&&!practice?value=>save('kitchenRouting',value):undefined} previousShift={previousShift} onShift={setPreviousShift} records={commerce.orders} lang={lang} busy={busy} locations={site.business.locations||[]} timeZone={site.settings?.timezone||'America/Puerto_Rico'} onStatus={(record,status)=>typeof status==='string'?transactionAction(record,`kitchen_status:${status}`):transactionAction(record,'kitchen_status',undefined,status)}/>}
      {tab==='orders'&&['owner','admin'].includes(membership?.role)&&<TransactionPanel key={site.siteId+":"+recordVisit} recordId={entryRecord} records={commerce.orders} kind="order" initialStatus={entryView==='review'?REVIEW:''} lang={lang} timeZone={site.settings?.timezone} onAction={transactionAction} busy={busy}/>}
      {tab==='orders'&&membership?.role==='employee'&&<EmployeeWorkspace site={site} membership={membership} commerce={commerce} lang={lang} onAction={transactionAction} ordersOnly/>}
      {tab==='bookings'&&waitlistOn&&<WaitlistOpenings key={'openings-'+site.siteId} siteId={site.siteId} openings={openings} more={Boolean(freed?.more)} lang={lang} timeZone={zone} onChanged={()=>loadOpenings()}/>}
      {tab==='bookings'&&['owner','admin'].includes(membership?.role)&&<><BookingCalendar initialDay={entryView==='today'} key={site.siteId+':'+(entryView==='today'?recordVisit:'')} records={commerce.bookings} siteId={site.siteId} hours={site.hours} locations={site.business.locations||[]} owner onAction={transactionAction} busy={busy} lang={lang} timeZone={site.settings?.timezone} employees={site.employees}/><TransactionPanel key={site.siteId+":"+recordVisit} recordId={entryRecord} records={commerce.bookings} kind="booking" lang={lang} timeZone={site.settings?.timezone} googleConnected={site.googleCalendar?.connected} employees={site.employees} canReconcileBalance={Boolean(membership?.capabilities?.includes('payments'))} onAction={transactionAction} busy={busy}/></>}
      {tab==='bookings'&&membership?.role==='employee'&&<><BookingCalendar initialDay={entryView==='today'} key={site.siteId+':'+(entryView==='today'?recordVisit:'')} records={commerce.bookings} siteId={site.siteId} hours={site.hours} locations={site.business.locations||[]} onAction={transactionAction} busy={busy} lang={lang} timeZone={site.settings?.timezone} employees={site.employees}/><EmployeeWorkspace site={site} membership={membership} commerce={commerce} lang={lang} onAction={transactionAction}/></>}
      {tab==='settings'&&<PortalPanel className="ca-panel"><BookingPolicySettings site={site} lang={lang} onSave={save} busy={busy}/></PortalPanel>}
      {tab==='bookings'&&['owner','admin'].includes(membership?.role)&&<BookingWaitlistManager site={site} lang={lang} onSave={save} busy={busy}/>}
      {tab==='bookings'&&['owner','admin'].includes(membership?.role)&&<BookingSeriesPanel site={site} lang={lang}/>}
      {tab==='kitchen'&&!practice&&['owner','admin'].includes(membership?.role)&&<BookingIndexStatus key={site.siteId+':turn-index'} siteId={site.siteId} lang={lang} area="turns"/>}
      {tab==='bookings'&&['owner','admin'].includes(membership?.role)&&<BookingIndexStatus key={site.siteId+':booking-index'} siteId={site.siteId} lang={lang}/>}
      {tab==='bookings'&&['owner','admin'].includes(membership?.role)&&<BookingAttendance key={site.siteId+':booking-attendance'} siteId={site.siteId} lang={lang} timeZone={site.settings?.timezone}/>}
      {tab==='customers'&&!practice&&['owner','admin'].includes(membership?.role)&&<ReturningCustomers key={'away-'+site.siteId} siteId={site.siteId} business={displayBusinessName||site.slug} url={location.origin+publicUrl} lang={lang} timeZone={zone}/>}
      {tab==='customers'&&<CustomersPanel key={site.siteId} canExport={!practice&&membership?.role==='owner'} siteId={site.siteId} lang={lang} onChat={!practice&&membership?.role==='owner'?id=>{setCustomerThread({siteId:site.siteId,id});setTab('messages')}:undefined}/>}
      {tab==='catalog'&&<><CatalogEditor target={catalogTarget} canExport={!practice && ['owner','admin'].includes(membership?.role)} site={site} setSite={setSite} lang={lang} onSave={()=>save('catalog',site.catalog)} busy={busy}/><InventoryStatusPanel site={site} lang={lang}/>{!practice&&['owner','admin'].includes(membership?.role)&&site.servicePlan?.tier!=='basic'&&<RestockPanel key={'restock-'+site.siteId} siteId={site.siteId} revision={site.revision} business={displayBusinessName||site.slug} lang={lang} onSite={setSite}/>}<InventoryAdjustmentPanel site={site} setSite={setSite} lang={lang}/><InventoryMovementsPanel siteId={site.siteId} catalog={site.catalog||[]} revision={site.revision} lang={lang}/></>}
      {tab==='team'&&<>{!practice&&membership?.role==='owner'&&<TeamBookingSettings key={site.siteId+':'+site.revision} site={site} lang={lang} calendars={calendars} onSave={value=>save('teamBooking',value)} busy={busy}/>}<TeamEditor target={teamTarget} bookings={!practice&&['owner','admin'].includes(membership?.role)?commerce.bookings:undefined} site={site} setSite={setSite} lang={lang} onSave={()=>save('employees',site.employees)} busy={busy}/><MemberRolesPanel site={site} setSite={setSite} lang={lang} membership={membership}/></>}
      {tab==='payments'&&<><Payments site={site} setSite={setSite} lang={lang} onSave={()=>save('paymentRules',site.paymentRules)} busy={busy} setError={setError} canConnect={!practice&&['owner','admin'].includes(membership?.role)}/>{!practice&&<QuotesPanel key={'quotes-'+site.siteId} site={site} lang={lang}/>}<PaymentLinksPanel siteId={site.siteId} siteSlug={site.slug} lang={lang}/><PayoutsPanel siteId={site.siteId} lang={lang}/><ReceiptsPanel business={site.business} key={site.siteId} siteId={site.siteId} lang={lang} colors={site.design} timeZone={site.settings?.timezone}/></>}
      {tab==='pos'&&<PosPanel notice={<>{message&&<div className="ca-success" role="status">{message}</div>}{error&&<div className="ca-error" role="alert">{error}</div>}</>} register={(['owner','admin'].includes(membership?.role)||membership?.permissions?.collect===true)&&<CashRegister key={'cash-'+site.siteId+user.id} siteId={site.siteId} locations={(site.business?.locations||[]).filter((location:any)=>location.active!==false&&(['owner','admin'].includes(membership?.role)||membership?.locationIds?.includes(location.id)))} timeZone={site.settings?.timezone||'America/Puerto_Rico'} refresh={commerce} lang={lang}/>} onExit={practice?undefined:()=>{if(confirmLeaveDrafts())setTab('overview')}} onHelp={!practice&&helpCourse?()=>startTraining(helpCourse):undefined} key={site.siteId+user.id} site={site} lang={lang} operations={operations} operator={{id:user.id,email:user.email||'',name:String(user.userMetadata?.full_name||user.email||''),role:membership?.role||'',permissions:membership?.permissions}} onNavigate={id=>{if(confirmLeaveDrafts())setTab(id)}} canNavigate={id=>navGroups.some(group=>group.items.some(([tab])=>tab===id))} onSaleComplete={()=>{const scope=captureWorkspace();loadCommerce().catch(()=>{});api(`/.netlify/functions/client-admin?siteId=${encodeURIComponent(site.siteId)}`).then(detail=>{if(!currentWorkspace(scope))return;setSite(detail.site);setOperations(posOperations({operations:detail.posOperations}))}).catch(()=>setError(lang==='es'?'La venta se confirmó, pero no se pudo actualizar el catálogo. Recarga antes de cobrar de nuevo.':'The sale was confirmed, but the catalog could not refresh. Reload before charging again.'))}}/>}
      {tab==='audience'&&!practice&&membership?.role==='owner'&&<MarketplaceAudience key={site.siteId+tab} siteId={site.siteId} lang={lang} detail={tab==='audience'} navigate={setTab}/>}
      {tab==='messages'&&!practice&&membership?.role==='owner'&&<MarketplaceChat initialThread={customerThread?.siteId===site.siteId?customerThread.id:undefined} key={'chat-'+site.siteId+'-'+user.id} siteId={site.siteId} lang={lang}/>}
      {tab==='reviews'&&!practice&&membership?.role==='owner'&&<ExperienceReviews key={site.siteId} siteId={site.siteId} es={lang==='es'}/>}
      {tab==='marketing'&&<>{!practice&&membership?.role==='owner'&&<PromotionEditor key={site.siteId} siteId={site.siteId} items={site.catalog||[]} es={lang==='es'}/>}{!practice&&membership?.role==='owner'&&navGroups.some(group=>group.items.some(([id])=>id==='pos'))&&<><CouponsPanel key={'coupons-'+site.siteId} siteId={site.siteId} lang={lang}/><PointsPanel key={'points-'+site.siteId} siteId={site.siteId} lang={lang}/></>}<MarketingPanel site={site} lang={lang} canNavigate={id=>navGroups.some(group=>group.items.some(([tab])=>tab===id))} onNavigate={id=>{if(confirmLeaveDrafts())setTab(id)}}/><ReviewAutomationPanel site={site} lang={lang} onSave={save} busy={busy}/></>}
      {tab==='analytics'&&<><BusinessAnalytics key={'analytics-'+site.siteId} siteId={site.siteId} lang={lang} timeZone={site.settings?.timezone||'America/Puerto_Rico'} onLedger={()=>setLedgerTurn(value=>value+1)}/>{!practice&&['owner','admin'].includes(membership?.role)&&<MoneyFlow key={'money-'+site.siteId} siteId={site.siteId} lang={lang} catalog={site.catalog} timeZone={site.settings?.timezone||'America/Puerto_Rico'} onChange={()=>setLedgerTurn(value=>value+1)}/>}{['owner','admin'].includes(membership?.role)&&<BusinessAccountingPanel canSchedule={!practice&&membership?.role==='owner'} key={site.siteId+ledgerTurn} timeZone={site.settings?.timezone||'America/Puerto_Rico'} siteId={site.siteId} employees={site.employees} catalog={site.catalog} canExport={!practice} lang={lang} initialMode="expense"/>}<AccountingDownloads lang={lang} siteId={site.siteId} stripeConnected={Boolean(site.paymentRules?.methods?.stripe&&site.paymentRules?.stripeConnectedAccountId)}/></>}
      {tab==='integrations'&&(practice?<PracticeSensitivePanel kind="integrations" lang={lang}/>:<>{membership?.role==='owner'&&<ChatgptConnection key={site.siteId} siteId={site.siteId} lang={lang}/>}<CalendarPanel site={site} setSite={setSite} lang={lang} calendars={calendars} configured={googleConfigured} onSave={()=>save('employees',site.employees)} busy={busy}/><IntegrationManagementPanel site={site} setSite={setSite} lang={lang} membership={membership}/></>)}
      {tab==='settings'&&<>{!practice&&membership?.role==='owner'&&<MarketplaceAdvertising key={'ads-'+site.siteId} siteId={site.siteId} slug={site.slug} lang={lang}/>} {!practice&&membership?.role==='owner'&&<ContentClaimsConsole key={'claims-'+site.siteId} siteId={site.siteId} lang={lang}/>}<PosOperationsSettings key={'pos-settings-'+site.siteId} site={site} lang={lang} onChange={setOperations}/><KioskSettings key={'kiosk-'+site.siteId} site={site} lang={lang}/><SettingsPanel site={site} lang={lang} onSave={save} busy={busy}/>{!practice&&<AccountLifecyclePanel site={site} lang={lang} membership={membership} onPageDeleted={async()=>{setSite(null);setSites([]);await loadSites()}} onAccountDeleted={async()=>{await logout();setUser(null);setSite(null);setSites([])}}/>}</>}
      {tab==='billing'&&(practice?<PracticeSensitivePanel kind="billing" lang={lang}/>:<BillingPanel site={site} billing={billing} lang={lang} busy={busy} setBusy={setBusy} setError={setError}/>)}
    </section>
    </Workspace>
  </main></PortalPanelProvider></DashboardProvider></WorkspaceActivityProvider></div></>
}

function LocationEditor({site,lang,onSave,busy}:{site:ClientSite;lang:Language;onSave:(rows:any[])=>void;busy:boolean}){const es=lang==='es',practice=usePractice();const [rows,setRows]=useState<any[]>(()=>practice?.ui.locations||site.business.locations||[]);useEffect(()=>{practice?.setUi('locations',rows)},[practice,rows]);useUnsavedChanges(rows,site.revision,setRows,lang,site.business.locations||[]);useEffect(()=>{if(!practice)setRows(site.business.locations||[])},[site.revision]);const patch=(index:number,key:string,value:string)=>setRows(current=>current.map((row,i)=>i===index?{...row,[key]:value}:row));const locationKeys=Object.fromEntries(BUSINESS_WEEK.map(day=>[day.es,day.en]));const add=()=>setRows(current=>[...current,{id:uid('location'),name:'',address:'',phone:'',mapsUrl:'',hours:{},active:true}]);return <Panel title={es?'Sucursales':'Locations'} text={es?'Añade localidades y márcalas con un enlace de Google Maps, un pin o ambos. Asigna los empleados desde Empleados.':'Add branch locations and mark them with a Google Maps link, a pin or both. Assign employees from Employees.'}><div className="ca-actions"><button data-training="location-add" onClick={add}>{es?'+ Añadir sucursal':'+ Add location'}</button><span data-training="location-save"><Save busy={busy} onClick={()=>onSave(rows)} lang={lang}/></span></div><div className="ca-list">{rows.map((row,index)=><article data-training="location-item" key={row.id}><header><strong>{row.name|| (es?'Nueva sucursal':'New location')}</strong><button onClick={()=>setRows(current=>current.filter((_,i)=>i!==index))}>{es?'Eliminar':'Remove'}</button></header><div className="ca-grid"><label>{es?'Nombre':'Name'}<input value={row.name||''} onChange={e=>patch(index,'name',e.target.value)}/></label><label>{es?'Teléfono':'Phone'}<input value={row.phone||''} onChange={e=>patch(index,'phone',e.target.value)}/></label><label className="wide">{es?'Dirección':'Address'}<input value={row.address||''} onChange={e=>patch(index,'address',e.target.value)}/></label><label className="wide">Google Maps URL<input value={row.mapsUrl||''} onChange={e=>patch(index,'mapsUrl',e.target.value)} placeholder="https://maps.google.com/..."/></label><PlacePin lang={lang} address={row.address} mapsUrl={row.mapsUrl} point={row.point} onChange={point=>setRows(current=>current.map((entry,i)=>i===index?{...entry,point}:entry))}/><fieldset className="wide"><legend>{es?'Horario de esta sucursal':'Location hours'}</legend><GroupedHours hours={row.hours||{}} keys={locationKeys} lang={lang} onChange={hours=>setRows(current=>current.map((location,i)=>i===index?{...location,hours}:location))}/></fieldset></div></article>)}</div></Panel>}

import {PlacePin} from './LocationConfirmation'
import {ServiceCoverage} from './ServiceCoverage'
import {withoutStorefront} from '../shared/service-mode.mjs'

function BusinessFields({value,setValue,lang}:{value:Record<string,any>;setValue:(value:Record<string,any>)=>void;lang:Language}){
 const labels={category:lang==='es'?'Categoría':'Category'}
 return <><label>Business name · English<input data-page-field="nameEn" value={value.nameEn||value.name||''} onChange={e=>setValue({...value,name:e.target.value,nameEn:e.target.value})}/></label><label>Nombre del negocio · Español<input data-page-field="nameEs" value={value.nameEs||''} onChange={e=>setValue({...value,nameEs:e.target.value})}/></label>{[['category',labels.category],['email','Email'],['phone','Phone'],['address',lang==='es'?'Dirección pública':'Public address'],['mapsUrl','Google Maps URL']].filter(([key])=>!withoutStorefront(value.serviceMode)||!['address','mapsUrl'].includes(key)).map(([key,label])=><label key={key}>{label}<input data-page-field={key} value={value[key]||''} onChange={e=>setValue({...value,[key]:e.target.value})}/></label>)}{!withoutStorefront(value.serviceMode)&&<PlacePin lang={lang} address={value.address} mapsUrl={value.mapsUrl} point={value.point} onChange={point=>setValue({...value,point})}/>}<ServiceCoverage lang={lang} value={value} onChange={fields=>setValue({...value,...fields})}/><label className="wide">Business description · English<textarea data-page-field="descriptionEn" rows={5} value={value.descriptionEn||value.description||''} onChange={e=>setValue({...value,description:e.target.value,descriptionEn:e.target.value})}/></label><label className="wide">Descripción del negocio · Español<textarea data-page-field="descriptionEs" rows={5} value={value.descriptionEs||''} onChange={e=>setValue({...value,descriptionEs:e.target.value})}/></label></>
}

function Overview({site,commerce,lang,onSave,busy}:{site:ClientSite;commerce:{orders:Transaction[];bookings:Transaction[]};lang:Language;onSave:(v:any)=>void;busy:boolean}){const [value,setValue]=useState(site.business);useUnsavedChanges(value,site.revision,setValue,lang,site.business);useEffect(()=>setValue(site.business),[site.revision]);const plan=site.servicePlan;const labels=lang==='es'?{service:'Servicio WebFactory',serviceText:'Estado del acceso y la modalidad comercial de este website.',mode:'Modalidad actual',subscription:'Suscripción',subscriptionMode:'Plan de suscripción',complimentary:'Acceso exclusivo de cortesía',active:'Activa',inactive:'No activada',business:'Información del negocio',businessText:'Estos cambios aparecen en el website después de guardar.',name:'Nombre',category:'Categoría',description:'Descripción',template:'Template base',custom:'Custom',viewTemplate:'Ver Template ↗'}:{service:'WebFactory service',serviceText:'Access status and commercial model for this website.',mode:'Current model',subscription:'Subscription',subscriptionMode:'Subscription plan',complimentary:'Exclusive complimentary access',active:'Active',inactive:'Not active',business:'Business information',businessText:'These changes appear on the website after saving.',name:'Name',category:'Category',description:'Description',template:'Base Template',custom:'Custom',viewTemplate:'View Template ↗'};const mode=plan?.billingModel==='complimentary'?labels.complimentary:labels.subscriptionMode;const accessActive=['active','trialing','trial','complimentary'].includes(plan?.subscriptionStatus||'');return <><Panel title={labels.service} text={labels.serviceText}><dl className="ca-service-plan"><div><dt>Plan</dt><dd>{plan?.name||'WebFactory Commerce Platform'}</dd></div><div><dt>{labels.mode}</dt><dd>{mode}</dd></div><div><dt>{labels.subscription}</dt><dd>{accessActive?labels.active:labels.inactive}</dd></div><div><dt>Website</dt><dd>{siteStatusText(site.status,lang)}</dd></div><div><dt>{labels.template}</dt><dd>{site.design?.mode==='template_base'?(site.design.templateName||site.design.templateCategory||site.design.templateSlug):labels.custom}{site.design?.templateRoute&&<><br/><a href={site.design.templateRoute} target="_blank" rel="noreferrer">{labels.viewTemplate}</a></>}</dd></div></dl></Panel><Panel title={lang==='es'?'Rediseña tu website':'Redesign your website'} text={lang==='es'?'Cambia el diseño, el template, la marca y la categoría de tu negocio desde Builder.':'Change your design, template, brand and business category in Builder.'}>{accessActive?<a className="ca-primary-link" href={`/builder?edit=${encodeURIComponent(site.siteId)}`}>{lang==='es'?'Abrir Builder para rediseñar ↗':'Open Builder to redesign ↗'}</a>:<p>{lang==='es'?'Activa tu suscripción para rediseñar la página.':'Activate your subscription to redesign the website.'}</p>}</Panel><Panel title={labels.business} text={labels.businessText}><div className="ca-grid"><BusinessFields value={value} setValue={setValue} lang={lang}/></div>{(['privacy','terms','refund'] as const).map(key=><label className="wide" key={key}>{key==='privacy'?(lang==='es'?'Privacidad del negocio':'Business privacy'):key==='terms'?(lang==='es'?'Términos del negocio':'Business terms'):(lang==='es'?'Reembolsos y cancelaciones':'Refunds and cancellations')}<textarea rows={5} maxLength={12000} value={value.policies?.[key]||''} onChange={e=>setValue({...value,policies:{...value.policies,[key]:e.target.value}})}/></label>)}<Save busy={busy} onClick={()=>onSave(value)} lang={lang}/></Panel></>}

function BillingPanel({site,billing,lang,busy,setBusy,setError}:{site:ClientSite;billing:BillingInfo|null;lang:Language;busy:boolean;setBusy:(v:boolean)=>void;setError:(v:string)=>void}){
 const api=useWorkspaceApi()

  const es=lang==='es'
  const [renewalAccepted,setRenewalAccepted]=useState(false)
  const [selection,setSelection]=useState<{tier:MembershipId;interval:MembershipInterval}|null>(null)
  const [canceled,setCanceled]=useState(false)
  const [cancellationEnd,setCancellationEnd]=useState('')
  useEffect(()=>{setSelection(null);setRenewalAccepted(false);setCanceled(false);setCancellationEnd('')},[site.siteId])
  const status=site.servicePlan?.subscriptionStatus||''
  const startTrial=async()=>{
    setBusy(true);setError('')
    try{
      await api('/.netlify/functions/start-client-trial',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId:site.siteId})})
      location.reload()
    }catch(e){setError(e instanceof Error?e.message:(es?'No se pudo iniciar la prueba.':'The trial could not be started.'));setBusy(false)}
  }
  const choose=async(interval:MembershipInterval,tier:MembershipId)=>{
    setBusy(true);setError('')
    try{
      const result=await api('/.netlify/functions/create-subscription-checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId:site.siteId,interval,renewalAccepted,consentVersion:membershipConsentVersion,tier})})
      location.assign(result.url)
    }catch(e){setError(e instanceof Error?e.message:(es?'No se pudo abrir la suscripción.':'The subscription checkout could not be opened.'));setBusy(false)}
  }
  const cancelRenewal=async()=>{
    if(!window.confirm(es?'¿Detener futuras renovaciones? Conservarás el acceso hasta finalizar el periodo pagado.':'Stop future renewals? You will keep access through the paid period.'))return
    setBusy(true);setError('')
    try{
      const result=await api('/.netlify/functions/cancel-subscription-renewal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId:site.siteId})})
      setCanceled(true);setCancellationEnd(result.currentPeriodEnd||'')
    }catch(e){setError(e instanceof Error?e.message:(es?'No se pudo cancelar la renovación.':'Renewal could not be canceled.'))}finally{setBusy(false)}
  }
  const ends=billing?.entitlement.trialEndsAt||site.servicePlan?.trialEndsAt||''
  const remaining=ends?Math.max(0,Date.parse(ends)-Date.now()):0
  const days=Math.ceil(remaining/86400000)
  const active=['active','trialing'].includes(status)
  const actualTrialDays=site.servicePlan?.trialPolicyVersion==='membership-14d'?membershipTrialDays:7
  const newTrialDays=membershipTrialDays
  const showPicker=!active&&status!=='not_started'&&!(status==='trial'&&remaining>0)
  const chosen=selection?membershipPlans[selection.tier]:null
  const activeTier=site.servicePlan?.tier
  const activePlan=isMembershipId(activeTier)?membershipPlans[activeTier]:null
  const complimentary=site.servicePlan?.billingModel==='complimentary'
  return <Panel title={es?'Plan WebFactory':'WebFactory Plan'} text={es?'La prueba gratuita no solicita tarjeta ni genera cargos automáticos.':'The free trial does not require a card or create automatic charges.'}>
    {complimentary?<div className="ca-success">{es?'Tienes acceso exclusivo de cortesía a todos los servicios de WebFactory. Este acceso no tiene fecha de vencimiento ni requiere suscripción.':'You have exclusive complimentary access to all WebFactory services. This access does not expire and requires no subscription.'}</div>:<>
      {status==='not_started'&&<div className="ca-trial-start"><strong>{es?'Tu website está listo.':'Your website is ready.'}</strong><span>{es?`Inicia tus ${newTrialDays} días gratis cuando estés preparado para publicarlo.`:`Start your free ${newTrialDays}-day trial when you are ready to publish it.`}</span><button disabled={busy} onClick={startTrial}>{es?`Iniciar ${newTrialDays} días gratis`:`Start ${newTrialDays}-day free trial`}</button></div>}
      {status==='trial'&&remaining>0&&<div className="ca-warning">{es?`Prueba gratuita de ${actualTrialDays} días: quedan aproximadamente ${days} día(s). Al vencer, el website se ocultará hasta seleccionar un plan.`:`${actualTrialDays}-day free trial: approximately ${days} day(s) remain. When it expires, the website will be hidden until a plan is selected.`}</div>}
      {active&&activePlan&&<p>{es?'Membresía activa:':'Active membership:'} <strong>{es?activePlan.name:activePlan.nameEn}</strong></p>}
      {showPicker&&<>
        <MembershipPlans lang={lang} disabled={busy||!billing?.readiness.ready} onIntervalChange={()=>{setSelection(null);setRenewalAccepted(false)}} onSelect={value=>{setSelection(value);setRenewalAccepted(false)}}/>
        {selection&&chosen&&<div className="ca-actions">
          <label className="check ca-renewal-consent"><input type="checkbox" checked={renewalAccepted} onChange={event=>setRenewalAccepted(event.target.checked)}/><span>
          {es?`Acepto que ${chosen.name} renueva automáticamente por $${chosen[selection.interval]} USD ${selection.interval==='monthly'?'al mes':'al año'} hasta cancelar.`:`I agree that ${chosen.nameEn} renews automatically at $${chosen[selection.interval]} USD per ${selection.interval==='monthly'?'month':'year'} until canceled.`} <a href="/terms" target="_blank" rel="noreferrer">{es?'Términos':'Terms'}</a> · <a href="/refund-policy" target="_blank" rel="noreferrer">{es?'Reembolsos':'Refunds'}</a>
          </span></label>
          <button disabled={!renewalAccepted||busy||!billing?.readiness.ready} onClick={()=>void choose(selection.interval,selection.tier)}>{es?'Continuar a Stripe':'Continue to Stripe'}</button>
        </div>}
      </>}
      {active?<div className="ca-success">{es?'Tu suscripción está activa y el website permanece publicado.':'Your subscription is active and the website remains published.'}</div>:null}
      {(active||status==='past_due')&&<div className="ca-actions">{site.servicePlan?.cancelAtPeriodEnd||canceled?<p role="status">{es?'Renovación cancelada. El acceso continúa hasta finalizar el periodo pagado.':'Renewal canceled. Access continues through the paid period.'} {(cancellationEnd||site.servicePlan?.currentPeriodEnd)&&new Date(cancellationEnd||site.servicePlan!.currentPeriodEnd).toLocaleDateString(es?'es-PR':'en-US')}</p>:<button disabled={busy} onClick={cancelRenewal}>{es?'Cancelar futuras renovaciones':'Cancel future renewals'}</button>}</div>}
      {billing&&!billing.readiness.ready&&status!=='not_started'&&<p className="ca-note">{es?'Las ofertas todavía están en preparación y no pueden generar cargos.':'The plans are still being prepared and cannot create charges.'}</p>}
    </>}
    <SubscriptionReconciliation siteId={site.siteId} lang={lang}/>
    <p className="ca-note">{es?'WebFactory no cobra comisión sobre las ventas del negocio. La suscripción cubre el uso continuo de la plataforma, hosting, portal y actualizaciones.':'WebFactory does not charge a commission on business sales. The subscription covers continued platform use, hosting, the portal, and updates.'}</p>
  </Panel>
}

function CatalogEditor({site,setSite,lang,onSave,busy,canExport,target}:{target:PageTarget;canExport:boolean;site:ClientSite;setSite:(s:ClientSite)=>void;lang:Language;onSave:()=>void;busy:boolean}){const es=lang==='es'
 const products=catalogProducts(site.catalog),count=products.length
 if(target.current?.id)target.current.id=products.find(group=>group.rows.some(row=>row.id===target.current?.id))?.item.id||target.current.id
 const {list,addButton}=usePageTarget(target,count)
 useUnsavedChanges(site.catalog,site.revision,original=>setSite({...site,catalog:original}),lang);const update=(i:number,patch:Partial<CatalogItem>)=>setSite({...site,catalog:patchProduct(site.catalog,productKey(site.catalog[i]),patch)});const add=()=>count<100&&setSite({...site,catalog:[...site.catalog,{id:uid('item'),type:'product',name:'New item',nameEn:'New item',nameEs:'',description:'',descriptionEn:'',descriptionEs:'',price:0,active:true,taxable:site.taxConfig?.defaultTaxable!==false,taxRateOverride:null,inventory:null,requiresAppointment:false,duration:30,bufferMinutes:0}]});return <Panel title={es?'Productos y servicios':'Products and services'} text={es?`${count} de 100 artículos. Completa English y Español para que el website cambie todo el contenido.`:`${count} of 100 items. Complete English and Spanish so the website can switch all customer content.`}><div className="ca-actions" style={{flexWrap:'wrap'}}><button ref={addButton} disabled={count>=100||busy} data-training="catalog-add" onClick={add}>{es?'+ Añadir':'+ Add'}</button>{canExport && !busy && <a className="ca-primary-link secondary" target="_blank" rel="noopener noreferrer" href={`/.netlify/functions/client-catalog-export?siteId=${encodeURIComponent(site.siteId)}&revision=${site.revision}`}>{es?'Descargar catálogo guardado (CSV)':'Download saved catalog (CSV)'}</a>}<span data-training="catalog-save"><Save busy={busy} onClick={onSave} lang={lang}/></span></div>{canExport&&<CatalogBatch key={site.siteId+':'+site.revision} site={site} setSite={setSite} es={es} busy={busy}/>}<div ref={list} className="ca-list">{site.catalog.length===0&&<p role="status">{es?'Añade tu primer producto o servicio con el botón «+ Añadir».':'Add your first product or service using “+ Add”.'}</p>}{products.map(({key,item,rows,hasVariants})=>{const i=site.catalog.indexOf(item),shared=item.variant||item,title=(es?(shared.nameEs||shared.nameEn||shared.name):(shared.nameEn||shared.name||shared.nameEs))||(es?'Sin nombre':'Untitled');return <article key={key} tabIndex={-1} data-page-item={item.id} data-training="catalog-item"><header><strong>{title}</strong><button onClick={()=>{if(confirm(es?`¿Eliminar ${title}${hasVariants?` y sus ${rows.length} variantes`:''} del catálogo al guardar?`:`Remove ${title}${hasVariants?` and its ${rows.length} variants`:''} from the catalog when saved?`))setSite({...site,catalog:site.catalog.filter(row=>productKey(row)!==key)})}}>{es?'Eliminar':'Delete'}</button></header><div className="ca-grid compact"><label data-training="item-name">Name · English<NameField starter={['New item']} value={shared.nameEn||shared.name||''} onChange={name=>update(i,{name,nameEn:name})}/></label><label>Nombre · Español<input value={shared.nameEs||''} onChange={e=>update(i,{nameEs:e.target.value})}/></label><label>{es?'Tipo':'Type'}<select value={item.type} disabled={hasVariants} onChange={e=>update(i,{type:e.target.value as any,requiresAppointment:e.target.value==='service'&&item.requiresAppointment})}><option value="product">{es?'Producto':'Product'}</option><option value="service">{es?'Servicio':'Service'}</option></select></label>{!hasVariants&&<label data-training="item-price">{es?'Precio USD':'Price USD'}<NumberField min="0" step="0.01" placeholder="0.00" value={item.price} onChange={price=>update(i,{price})}/></label>}<label className="check"><input type="checkbox" checked={item.taxable!==false} onChange={e=>update(i,{taxable:e.target.checked})}/>{es?'Aplicar IVU a este artículo':'Apply IVU to this item'}</label><label>{es?'Tasa de IVU particular % (opcional)':'Item tax rate % (optional)'}<input type="number" min="0" max="100" step="0.01" aria-label={es?'Tasa de IVU particular % (opcional)':'Item tax rate % (optional)'} aria-describedby={`catalog-tax-help-${i}`} placeholder={es?'Usar tasa del negocio':'Use business rate'} value={item.taxRateOverride??''} onChange={e=>update(i,{taxRateOverride:e.target.value===''?null:Number(e.target.value)})}/><small id={`catalog-tax-help-${i}`}>{es?'Vacío usa la tasa del negocio. 0 aplica una tasa de cero.':'Blank uses the business rate. 0 applies a zero rate.'}</small></label>{item.type==='product'&&!hasVariants&&<label>{es?'Inventario':'Inventory'}<input type="number" min="0" value={item.inventory??''} placeholder={es?'Sin límite':'Unlimited'} onChange={e=>update(i,{inventory:e.target.value===''?null:Number(e.target.value)})}/></label>}{item.type==='product'&&(site.servicePlan?.tier!=='basic'||item.trackInventory)&&<><label className="check"><input type="checkbox" checked={Boolean(item.trackInventory)} onChange={e=>update(i,{trackInventory:e.target.checked})}/> {es?'Llevar inventario: cada venta lo descuenta':'Track stock: every sale lowers it'}</label>{item.trackInventory&&<><label>{es?'Avisarme cuando queden':'Alert me when this many are left'}<NumberField min="0" step="1" value={item.lowStockThreshold??0} onChange={units=>update(i,{lowStockThreshold:Math.max(0,Math.floor(units||0))})}/></label><label className="check"><input type="checkbox" checked={Boolean(item.allowBackorder)} onChange={e=>update(i,{allowBackorder:e.target.checked})}/> {es?'Seguir vendiendo aunque se agote':'Keep selling when it runs out'}</label></>}</>}{item.type==='service'&&<><label>{es?'Duración (min)':'Duration (min)'}<NumberField keep value={item.duration} onChange={duration=>update(i,{duration})}/></label><label>{es?'Margen (min)':'Buffer (min)'}<NumberField value={item.bufferMinutes} onChange={bufferMinutes=>update(i,{bufferMinutes})}/></label><label className="check"><input type="checkbox" checked={item.requiresAppointment} onChange={e=>update(i,{requiresAppointment:e.target.checked})}/> {es?'Requiere cita':'Requires booking'}</label></>}<label className="check"><input type="checkbox" checked={rows.some(row=>row.active)} onChange={e=>update(i,{active:e.target.checked})}/> {es?'Visible':'Visible'}</label><div className="wide"><CatalogPhoto siteId={site.siteId} item={item} lang={lang} onUploaded={imageAssetKey=>update(i,{imageAssetKey})}/></div>{item.type==='product'&&<VariantEditor catalog={site.catalog} item={item} lang={lang} busy={busy} onCatalog={catalog=>setSite({...site,catalog})} photo={row=><CatalogPhoto siteId={site.siteId} item={row} lang={lang} onUploaded={imageAssetKey=>setSite({...site,catalog:site.catalog.map(x=>x.id===row.id?{...x,imageAssetKey}:x)})}/>}/>}{!(item.type==='service'&&item.requiresAppointment)&&<ModifierEditor groups={item.modifiers} others={products.filter(group=>group.key!==key&&group.item.modifiers?.length).map(group=>{const names=group.item.variant||group.item;return {key:group.key,name:(es?names.nameEs||names.nameEn:names.nameEn||names.nameEs)||names.name||group.key,groups:group.item.modifiers!}})} lang={lang} busy={busy} onChange={modifiers=>update(i,{modifiers})}/>}<label className="wide">Description · English<textarea value={item.descriptionEn||item.description||''} onChange={e=>update(i,{description:e.target.value,descriptionEn:e.target.value})}/></label><label className="wide">Descripción · Español<textarea value={item.descriptionEs||''} onChange={e=>update(i,{descriptionEs:e.target.value})}/></label></div></article>})}</div></Panel>}

function CatalogPhoto({siteId,item,lang,onUploaded}:{siteId:string;item:CatalogItem;lang:Language;onUploaded:(key:string)=>void}){
 const api=useWorkspaceApi()

 const [uploading,setUploading]=useState(false);const [error,setError]=useState('')
 const upload=async(file:File,progress:(fraction:number)=>void,signal:AbortSignal)=>{if(!file)return false;setUploading(true);setError('');try{onUploaded(await uploadPortalPhoto(api,siteId,file,progress,signal));return true}catch(e){setError(e instanceof Error?e.message:'Upload failed.');return false}finally{setUploading(false)}}
 return <div><label>{lang==='es'?'Foto del producto o servicio':'Product or service photo'}<LiquidFileInput lang={lang} compact aria-label={lang==='es'?'Foto del producto o servicio':'Product or service photo'} accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading} onUpload={upload}/></label>{uploading&&<p role="status">{lang==='es'?'Subiendo foto…':'Uploading photo…'}</p>}{item.imageAssetKey&&<><img src={`/.netlify/functions/client-asset?siteId=${encodeURIComponent(siteId)}&key=${encodeURIComponent(item.imageAssetKey)}`} alt={item.name} style={{width:160,height:110,objectFit:'cover',borderRadius:12,marginTop:10}}/><p>{lang==='es'?'Foto lista. Guarda los cambios para publicarla.':'Photo ready. Save changes to publish it.'}</p></>}{error&&<p role="alert">{error}</p>}</div>
}


function HoursEditor({site,setSite,lang,onSave,busy}:{site:ClientSite;setSite:(s:ClientSite)=>void;lang:Language;onSave:(hours:ClientSite['hours'])=>void;busy:boolean}){
 const es=lang==='es';useUnsavedChanges(site.hours,site.revision,original=>setSite({...site,hours:original}),lang);
 return <Panel title={es?'Horario general':'Business hours'} text={es?'La disponibilidad real también considera empleado, citas, holds y Google Calendar.':'Real availability also considers employees, bookings, holds and Google Calendar.'}><div data-page-section="hours" tabIndex={-1}><GroupedHours lang={lang} hours={site.hours||{}} keys={Object.fromEntries(businessHoursRows(site.hours).map(day=>[day.es,day.key]))} onChange={hours=>setSite({...site,hours})}><div className="ca-hours">{businessHoursRows(site.hours).map(({key,en,es:spanish,hours})=>{
  const day=es?spanish:en;
  const change=(patch:Partial<typeof hours>)=>setSite({...site,hours:{...site.hours,[key]:{...hours,...patch}}});
  return <article key={key}><b>{day}</b><label className="check"><input type="checkbox" checked={hours.enabled} onChange={e=>change({enabled:e.target.checked})}/>{es?'Abierto':'Open'}</label><input aria-label={`${day} ${es?'apertura':'open'}`} type="time" value={hours.open} onChange={e=>change({open:e.target.value})}/><input aria-label={`${day} ${es?'cierre':'close'}`} type="time" value={hours.close} onChange={e=>change({close:e.target.value})}/></article>
 })}</div></GroupedHours></div><Save busy={busy} onClick={()=>onSave(completeBusinessHours(site.hours))} lang={lang}/></Panel>
}

function Payments({site,setSite,lang,onSave,busy,setError,canConnect}:{site:ClientSite;setSite:(s:ClientSite)=>void;lang:Language;onSave:()=>void;busy:boolean;setError:(s:string)=>void;canConnect:boolean}){const es=lang==='es';useUnsavedChanges(site.paymentRules,site.revision,original=>setSite({...site,paymentRules:original}),lang);const p=site.paymentRules||{};return <Panel title={es?'Pagos':'Payments'} text={es?'Los fondos llegan a la cuenta del negocio en el proveedor seleccionado: Stripe o ATH Móvil.':'Funds go to the business account with the selected provider: Stripe or ATH Móvil.'}><StripeConnection site={site} setSite={setSite} lang={lang} canConnect={canConnect}/><AthConnection site={site} setSite={setSite} lang={lang} canConnect={canConnect}/><div className="ca-grid"><label>{es?'Pago de productos':'Product payments'}<select value={p.productPayment||'online'} onChange={e=>setSite({...site,paymentRules:{...p,productPayment:e.target.value}})}><option value="online">Online</option><option value="in_person">{es?'Presencial':'In person'}</option></select></label><label>{es?'Pago de citas':'Booking payments'}<select value={p.bookingPayment||'full'} onChange={e=>setSite({...site,paymentRules:{...p,bookingPayment:e.target.value}})}><option value="full">{es?'Completo':'Full payment'}</option><option value="deposit">{es?'Depósito':'Deposit'}</option><option value="in_person">{es?'Presencial':'In person'}</option></select></label>{p.bookingPayment==='deposit'&&<label>{es?'Depósito %':'Deposit %'}<select value={p.bookingDepositPercent||25} onChange={e=>setSite({...site,paymentRules:{...p,bookingDepositPercent:Number(e.target.value)}})}>{[10,20,25,30,50].map(x=><option key={x}>{x}</option>)}</select></label>}</div><Save busy={busy} onClick={onSave} lang={lang}/><p className="ca-note">{es?'Identidad, banco, impuestos, disputas sensibles y seguridad se completan en pantallas oficiales de Stripe cuando sea requerido.':'Identity, banking, taxes, sensitive disputes and security are completed on official Stripe screens when required.'}</p></Panel>}

function CalendarPanel({site,setSite,lang,calendars,configured,onSave,busy}:{site:ClientSite;setSite:(s:ClientSite)=>void;lang:Language;calendars:Array<{id:string;summary:string;primary:boolean}>;configured:boolean;onSave:()=>void;busy:boolean}){const es=lang==='es';useUnsavedChanges(site.employees,site.revision,original=>setSite({...site,employees:original}),lang);return <Panel title="Google Calendar" text={es?'Los conflictos y eventos se sincronizan por empleado.':'Conflicts and events are synchronized per employee.'}>{!configured?<div className="ca-warning">{es?'La aplicación Google OAuth todavía necesita sus credenciales privadas de producción.':'The Google OAuth application still needs its private production credentials.'}</div>:!site.googleCalendar?.connected?<><p className="ca-note">{es?'Al conectar Google autorizas listar calendarios editables, consultar disponibilidad y crear, actualizar o cancelar eventos de citas. No usamos estos datos para entrenar modelos generalizados de IA. Consulta nuestra ':'Connecting Google authorizes listing writable calendars, checking availability, and creating, updating or cancelling booking events. We do not use this data to train generalized AI models. See our '}<a href="/privacy" target="_blank" rel="noreferrer">{es?'Política de Privacidad':'Privacy Policy'}</a>.</p><a className="ca-primary-link" href={`/.netlify/functions/google-calendar-start?siteId=${encodeURIComponent(site.siteId)}`}>{es?'Conectar Google Calendar':'Connect Google Calendar'}</a></>:<><div className="ca-success">{es?'Google Calendar conectado.':'Google Calendar connected.'}</div><div className="ca-list">{site.employees.length===0&&<p role="status">{es?'Añade tu primer empleado desde Equipo.':'Add your first employee from Team.'}</p>}{site.employees.map((employee,i)=><article key={employee.id}><strong>{employee.name}</strong><label>{es?'Calendario':'Calendar'}<select value={employee.calendarId||''} onChange={e=>setSite({...site,employees:site.employees.map((x,n)=>n===i?{...x,calendarId:e.target.value}:x)})}><option value="">{es?'Sin asignar':'Unassigned'}</option>{calendars.map(calendar=><option value={calendar.id} key={calendar.id}>{calendar.summary}{calendar.primary?(es?' (principal)':' (primary)'):''}</option>)}</select></label></article>)}</div><Save busy={busy} onClick={onSave} lang={lang}/></>}</Panel>}

function Commerce({records,lang,onAction,busy}:{records:{orders:Transaction[];bookings:Transaction[]};lang:Language;onAction:(r:Transaction,a:string)=>void;busy:boolean}){const es=lang==='es';const all=[...records.bookings,...records.orders].sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));return <Panel title={es?'Órdenes y citas':'Orders and bookings'} text={es?'Los pagos online se confirman en el servidor con su proveedor: Stripe o ATH Móvil.':'Online payments are confirmed by the server with their provider: Stripe or ATH Móvil.'}><div className="ca-transactions">{all.length===0?<p>{es?'No hay transacciones todavía.':'There are no transactions yet.'}</p>:all.map(record=><article key={record.transactionId}><div><small>{record.kind==='booking'?(es?'CITA':'BOOKING'):(es?'ORDEN':'ORDER')}</small><strong>{record.customer.name}</strong><span>{record.transactionId}</span></div><div><b>{money(record.amountTotal)}</b><span>{record.paymentStatus} · {record.status}</span>{record.start&&<time>{new Date(record.start).toLocaleString(es?'es-PR':'en-US')}</time>}</div><nav>{record.paymentStatus==='due'&&<button disabled={busy} onClick={()=>onAction(record,'mark_paid')}>{es?'Marcar pagado':'Mark paid'}</button>}{cardRefundLeft(record)>0&&<button disabled={busy} onClick={()=>onAction(record,'refund')}>{record.refundedAmount?(es?'Reembolsar restante':'Refund remaining'):(es?'Reembolsar':'Refund')}</button>}{record.kind==='booking'&&record.status!=='cancelled'&&<button disabled={busy} onClick={()=>onAction(record,'cancel')}>{es?'Cancelar':'Cancel'}</button>}</nav></article>)}</div></Panel>}

function TeamBookingSettings({site,lang,calendars,onSave,busy}:{site:ClientSite;lang:Language;calendars:Array<{id:string;summary:string}>;onSave:(value:{enabled:boolean;calendarId:string})=>void;busy:boolean}){
  const es=lang==='es'
  const savedEnabled=site.settings?.teamBookingEnabled===true
  const savedCalendar=site.settings?.teamBookingCalendarId||''
  const [enabled,setEnabled]=useState(savedEnabled)
  const [calendarId,setCalendarId]=useState(savedCalendar)
  return <Panel title={es?'Agenda de reservas':'Booking calendar'}>
    <div className="ca-fields">
      <label className="ca-team-calendar"><input type="checkbox" checked={enabled} disabled={busy} onChange={event=>setEnabled(event.target.checked)}/> {es?'Usar una sola agenda para todo el equipo':'Use one calendar for the entire team'}</label>
      <p>{es?'La página, el POS y el kiosco ofrecen la misma disponibilidad. Se usa el horario del negocio y de la sucursal, y una reserva ocupa al equipo completo.':'Your website, POS, and kiosk offer the same availability. Business and location hours apply, and each booking reserves the entire team.'}</p>
      {enabled&&<label>Google Calendar<select value={calendarId} onChange={event=>setCalendarId(event.target.value)} disabled={busy||!site.googleCalendar?.connected}>
        <option value="">{es?'Sin sincronizar':'Do not sync'}</option>
        {savedCalendar&&!calendars.some(calendar=>calendar.id===savedCalendar)&&<option value={savedCalendar}>{es?'Calendario guardado':'Saved calendar'}</option>}
        {calendars.map(calendar=><option key={calendar.id} value={calendar.id}>{calendar.summary}</option>)}
      </select></label>}
      {enabled&&!site.googleCalendar?.connected&&<p>{es?'Conecta Google Calendar desde Integraciones para sincronizar la agenda del equipo.':'Connect Google Calendar in Integrations to sync the team calendar.'}</p>}
      <button className="ca-primary" type="button" disabled={busy||enabled===savedEnabled&&calendarId===savedCalendar} onClick={()=>onSave({enabled,calendarId})}>{es?'Guardar agenda':'Save calendar settings'}</button>
    </div>
  </Panel>
}

function Panel({title,text,children}:{title:string;text?:string;children:React.ReactNode}){return <PortalPanel className="ca-panel"><header><h2>{title}</h2>{text&&<p>{text}</p>}</header>{children}</PortalPanel>}
function Save({busy,onClick,lang='es'}:{busy:boolean;onClick:()=>void;lang?:Language}){return <button className="ca-save" aria-busy={busy} disabled={busy} onClick={onClick}>{busy?(lang==='es'?'Guardando…':'Saving…'):(lang==='es'?'Guardar cambios':'Save changes')}</button>}

function siteStatusText(status:string,lang:'es'|'en') {
 return ({published:lang==='es'?'Publicado':'Published',active:lang==='es'?'Activo':'Active',draft:lang==='es'?'Borrador':'Draft',deleted:lang==='es'?'Eliminado':'Deleted'} as Record<string,string>)[status]||String(status||'').replaceAll('_',' ')
}


function ConfirmationPreview({html,lang,onClose}:{html:string;lang:'en'|'es';onClose:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const title=lang==='es'?'Vista previa de confirmación':'Confirmation preview'
  useEffect(()=>{
    const element=dialog.current
    if(element&&!element.open)element.showModal()
  },[])
  return <dialog ref={dialog} className="bp-detail" aria-labelledby="booking-confirmation-title" onClose={onClose}
    style={{width:'min(92vw, 680px)',maxHeight:'90dvh',boxSizing:'border-box'}}>
    <header>
      <h2 id="booking-confirmation-title">{title}</h2>
      <button type="button" autoFocus onClick={()=>dialog.current?.close()}>{lang==='es'?'Cerrar vista previa':'Close preview'}</button>
    </header>
    <iframe title={lang==='es'?'Correo de confirmación':'Booking confirmation email'} srcDoc={html} sandbox="" referrerPolicy="no-referrer"
      style={{display:'block',width:'100%',height:'min(65dvh, 720px)',border:0,marginTop:12,background:'#fff'}}/>
  </dialog>
}

function CatalogBatch({site,setSite,es,busy}:{site:ClientSite;setSite:(s:ClientSite)=>void;es:boolean;busy:boolean}){
 const [percent,setPercent]=useState('')
 const [kind,setKind]=useState('product')
 const [csv,setCsv]=useState<File|null>(null)
 const [reading,setReading]=useState(false)
 const [message,setMessage]=useState('')
 const [draft,setDraft]=useState<{source:CatalogItem[];items:CatalogItem[];summary:string[]}|null>(null)
 const t=(a:string,b:string)=>es?a:b
 const preview=async()=>{
  setMessage('');setDraft(null);setReading(true)
  try{
   const source=site.catalog
   if(csv){
    if(csv.size>480000)throw Error()
    const {importFields}=await import('../shared/catalog-import.mjs')
    const {items}=importFields.parse({csv:await csv.text(),revision:site.revision})
    if(productCount(source)+items.length>100)throw Error()
    const ids=new Set(source.map(x=>x.id))
    const skus=new Set(source.map(x=>(x as CatalogItem&{sku?:string}).sku?.trim().toLowerCase()).filter(Boolean))
    const added=items.map(x=>{
     const sku=x.sku?.toLowerCase()
     if(ids.has(x.id)||(sku&&skus.has(sku)))throw Error()
     ids.add(x.id);if(sku)skus.add(sku)
     return {...x,name:x.nameEn,description:x.descriptionEn||'',active:false,inventory:null,taxable:site.taxConfig?.defaultTaxable!==false,duration:x.duration??30,bufferMinutes:x.bufferMinutes??0,requiresAppointment:x.requiresAppointment??false}
    })
    setDraft({source,items:[...source,...added],summary:added.map(x=>x.name+' · $'+x.price.toFixed(2))})
   }else{
    const value=Number(percent)
    if(!/^-?\d+(\.\d{1,2})?$/.test(percent)||value < -100||value>1000||!value)throw Error()
    const summary:string[]=[]
    const items=source.map(x=>{
     if(!x.active||x.type!==kind)return x
     const price=Math.round(Math.round(x.price*100)*(10000+Math.round(value*100))/10000)/100
     if(!Number.isFinite(price)||price>1000000||price<0)throw Error()
     if(price===x.price)return x
     summary.push(x.name+' · $'+x.price.toFixed(2)+' → $'+price.toFixed(2))
     return {...x,price}
    })
    if(!summary.length)throw Error()
    setDraft({source,items,summary})
   }
  }catch{setMessage(csv?t('Revisa el formato exportado, los ID y SKU únicos y el límite de 100 artículos.','Check the exported format, unique IDs and SKUs, and the 100-item limit.'):t('Verifica el porcentaje y los artículos activos.','Check the percentage and active items.'))}
  finally{setReading(false)}
 }
 return <details className="ca-batch"><summary>{t('Importar CSV o ajustar precios','Import CSV or adjust prices')}</summary>
 <fieldset disabled={busy||reading} onChange={()=>{setDraft(null);setMessage('')}}>
 <label>{t('CSV del catálogo · solo artículos nuevos e inactivos, sin inventario','Catalog CSV · new inactive items only, without inventory')}<LiquidFileInput lang={es?"es":"en"} compact aria-label={t('CSV del catálogo · solo artículos nuevos e inactivos, sin inventario','Catalog CSV · new inactive items only, without inventory')} accept=".csv,text/csv" onChange={e=>setCsv(e.target.files?.[0]??null)}/></label>
 {!csv&&<div className="ca-grid"><label>{t('Artículos activos','Active items')}<select value={kind} onChange={e=>setKind(e.target.value)}><option value="product">{t('Productos','Products')}</option><option value="service">{t('Servicios','Services')}</option></select></label>
 <label>{t('Ajuste % (ej. −10 o 5)','Adjustment % (e.g. -10 or 5)')}<input type="number" min="-100" max="1000" step="0.01" value={percent} onChange={e=>setPercent(e.target.value)}/></label></div>}
 <button type="button" onClick={preview}>{reading?t('Leyendo…','Reading…'):t('Vista previa','Preview')}</button>
 {draft&&draft.source===site.catalog&&<><ul>{draft.summary.map((line,i)=><li key={i}>{line}</li>)}</ul>
 <button type="button" onClick={()=>{setSite({...site,catalog:draft.items});setDraft(null);setMessage(t('Borrador actualizado. Guarda el catálogo para confirmar.','Draft updated. Save the catalog to confirm.'))}}>{t('Aplicar al borrador','Apply to draft')}</button></>}
 <p role="status">{message}</p></fieldset></details>
}
