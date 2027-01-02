import {FoodExtras,extrasReady} from './FoodExtras'
import {catalogProducts,patchProduct,priceRange,productKey} from '../shared/variants.mjs'
import {NameField,NumberField} from './DefaultFields'
import type {MapPoint} from '../shared/navigation-destinations.mjs'
import {PlacePin} from './LocationConfirmation'
import {ServiceCoverage} from './ServiceCoverage'
import {missingServiceArea,withoutStorefront} from '../shared/service-mode.mjs'
import {slots,names,type Layers} from './RestaurantMotion'
import {uploadProgressFetch,type UploadProgress} from './upload-progress'
import LiquidFileInput from './LiquidFileInput'
import type {NativeTemplateComposition} from '../shared/template-composition.mjs'
import { GroupedHours } from './GroupedHours'
import {requestJson} from '../shared/http-client.mjs'
import {membershipTrialDays} from '../shared/membership-plans.mjs'
import {SocialLinksEditor} from './SiteMediaEditor'
import {businessSocialLinks} from '../shared/social-links.mjs'
import type {SocialLink, PublicMusic} from './TemplateMedia'
import {usePractice} from './training/practice-context'
import {useWorkspaceFetch} from './training/workspace-services'
import {templateCapabilities,usesTemplateCapabilities} from './templateCapabilities'
import './business-policies.css'
import {keepWordsOnly,pageFonts,withPageCustom,type PageCustom} from '../shared/page-custom.mjs'
import {defaultPageStyle,normalizePageStyle,pageStyle,pageStylesFor,type PageStyleId} from '../shared/page-styles.mjs'
import type {StorefrontSite} from './ClientStorefront'
import StorefrontPreview from './StorefrontPreview'
import { useUnsavedChanges } from './interaction-state'
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type CSSProperties, type Dispatch, type SetStateAction } from 'react'
import { templateConfigs, templateGroups, templateGroupForCategory, templateVisualStyle } from './templateData'
import BuilderAiAssistant from './BuilderAiAssistant'
import FactoryConversation from './FactoryConversation'
import {FactoryDeviceControls} from './FactoryViewControls'
import { feedback } from './feedback/feedback'
import './builder.css'
import './template-workspace.css'

type Language = 'es' | 'en'
type BuilderStyle = 'Modern' | 'Luxury' | 'Minimal' | 'Bold'
type Device = 'desktop' | 'tablet' | 'mobile'
type ItemType = 'product' | 'service'

type CatalogItem = {
  id: string
  variant?: import('../shared/variants.mjs').Variant
  type: ItemType
  name: string
  nameEn?: string
  nameEs?: string
  price: number
  description: string
  descriptionEn?: string
  descriptionEs?: string
  image?: string
  imageAssetKey?: string
  imageName?: string
  imageType?: string
  requiresAppointment: boolean
  duration: number
  modifiers?: import('../shared/modifiers.mjs').ModifierGroup[]
}

type TeamMember = {
  id: string
  name: string
  role: string
  roleEn?: string
  roleEs?: string
  serviceIds: string[]
  photoUrl?:string
  photoAssetKey?:string
  schedule?: Record<string,DayHours>
}

type DayHours = {
  enabled: boolean
  open: string
  close: string
}

type PaymentConfiguration = {
  methods: {
    stripe: boolean
    ath: boolean
    inPerson: boolean
  }
  stripe: {
    connection: 'connect'
    accountStatus: 'new' | 'existing'
    checkoutExperience: 'hosted'
    settlementCurrency: 'usd'
    dynamicPaymentMethods: true
  }
  ath: {
    accountStatus: 'needs_account' | 'active'
    publicPath: string
  }
  inPerson: {
    instructions: string
  }
  productPayment: 'online' | 'in_person'
  bookingPayment: 'full' | 'deposit' | 'in_person'
  bookingDepositPercent: number
  sendCustomerReceipt: boolean
  allowTips: boolean
}

export type BuilderState = {
  music?:PublicMusic
  musicDraftAssets?:{tracks:Array<{id:string;title:string;audioAssetKey:string;coverAssetKey?:string}>;autoplay:boolean;welcomeId:string}
  business: {
    policies?: {privacy:string;terms:string;refund:string}
    name: string
    nameEn?: string
    nameEs?: string
    slug: string
    contactName: string
    category: string
    description: string
    descriptionEn?: string
    descriptionEs?: string
    phone: string
    socialLinks?: SocialLink[]
    whatsapp: string
    email: string
    serviceMode?:import("../shared/service-mode.mjs").ServiceMode
    serviceMunicipalities?:string[]
    internationalService?:boolean
    address?: string
    mapsUrl: string
    point?: MapPoint|null
    instagram: string
    facebook: string
    x: string
    hero?: string
    motionAssetKeys?: Layers|null
    motionUrls?: Layers|null
    heroAssetKey?: string
    heroAssetName?: string
    heroAssetType?: string
    gallery?: string[]
    galleryAssets?: Array<{assetKey:string;fileName:string;contentType:string}>
    hiddenSections?: string[]
    logo?: string
    logoAssetKey?: string
    logoAssetName?: string
    logoAssetType?: string
  }
  design: {
    templateSlug: string
    composition?: NativeTemplateComposition|null
    customLayout: 'split' | 'centered' | 'editorial' | 'showcase'
    sectionOrder: string[]
    templateOverrides?: Array<'style'|'primary'|'secondary'>
    pageStyle?: PageStyleId|''
    custom?: PageCustom
    style: BuilderStyle
    primary: string
    secondary: string
  }
  features: Record<string, boolean>
  catalog: CatalogItem[]
  team: TeamMember[]
  hours: Record<string, DayHours>
  payments: PaymentConfiguration
}

export type BuilderAsset = {assetKey:string;fileName:string;contentType:string;size:number;imageUrl?:string}
export type BuilderEditing = {
  initialState:BuilderState; revision:number; saving:boolean; publicUrl:string; timezone?:string; teamBookingEnabled?:boolean;
  upload:(file:File,progress?:UploadProgress,signal?:AbortSignal)=>Promise<BuilderAsset>;
  publish:(state:BuilderState)=>Promise<BuilderState>;
}
const EditingContext = createContext<BuilderEditing|undefined>(undefined)
// The Builder owns its upload lifetime, not the current step or picker.
// Steps may unmount during normal navigation while the parent stays active.
type PendingUploads={busy:boolean;begin:()=>AbortController;finish:(controller:AbortController)=>void}
const PendingUploadsContext = createContext<PendingUploads|null>(null)
function useBuilderUpload() {
  const practice=usePractice(),editing=useContext(EditingContext),pending=useContext(PendingUploadsContext)
  if(!pending)throw Error('Builder upload scope unavailable')
  return async(file:File,id:string,progress?:UploadProgress) => {
    if(practice)throw new Error('File uploads are disabled in Training. / Los archivos no se suben durante Training.')
    const controller=pending.begin()
    try {
      const signal=controller.signal
      const asset:BuilderAsset=editing?await editing.upload(file,progress,signal):await uploadOrderAsset(file,id,false,undefined,progress,signal)
      const preview=asset.imageUrl||await readFile(file)
      signal.throwIfAborted()
      return {asset,preview}
    } finally {pending.finish(controller)}
  }
}

const PRICE = '$30'
const trialDays = membershipTrialDays
const CATALOG_LIMIT = 100
const STORAGE_KEY = 'webfactory-v3-builder-draft'
const DRAFT_ID_KEY = 'webfactory-v2-draft-id'

export const initialState: BuilderState = {
  business: {
    name: '',
    slug: '',
    contactName: '',
    category: 'Other',
    description: '',
    phone: '',
    whatsapp: '',
    email: '',
    mapsUrl: '',
    instagram: '',
    facebook: '',
    x: '',
    gallery: [],
    galleryAssets: [],
  },
  design: {
    templateSlug: '',
    customLayout: 'split',
    sectionOrder: ['catalog','team','about','gallery','contact'],
    style: 'Modern',
    primary: '#0B1529',
    secondary: '#3C86F6',
  },
  features: {
    products: true,
    services: true,
    cart: true,
    whatsapp: true,
    calls: true,
    social: true,
    form: false,
    maps: true,
    stripe: true,
    ath: true,
    inPersonPayments: true,
    bookings: true,
    calendar: true,
  },
  catalog: [],
  team: [],
  hours: {
    Lunes: { enabled: true, open: '09:00', close: '17:00' },
    Martes: { enabled: true, open: '09:00', close: '17:00' },
    Miércoles: { enabled: true, open: '09:00', close: '17:00' },
    Jueves: { enabled: true, open: '09:00', close: '17:00' },
    Viernes: { enabled: true, open: '09:00', close: '17:00' },
    Sábado: { enabled: true, open: '10:00', close: '15:00' },
    Domingo: { enabled: false, open: '10:00', close: '15:00' },
  },
  payments: {
    methods: { stripe: true, ath: true, inPerson: true },
    stripe: {
      connection: 'connect',
      accountStatus: 'new',
      checkoutExperience: 'hosted',
      settlementCurrency: 'usd',
      dynamicPaymentMethods: true,
    },
    ath: { accountStatus: 'needs_account', publicPath: '' },
    inPerson: { instructions: 'Paga al recibir el producto o al completar el servicio.' },
    productPayment: 'online',
    bookingPayment: 'deposit',
    bookingDepositPercent: 25,
    sendCustomerReceipt: true,
    allowTips: false,
  },
}

const categories = [...new Set([...templateConfigs.map((template)=>template.category),'Other'])].sort()
const styles: BuilderStyle[] = ['Modern','Luxury','Minimal','Bold']

const featureHelp: Record<Language,Record<string,string>> = {
  es: {
    products:'Muestra productos físicos o digitales dentro del catálogo.',
    services:'Muestra servicios y permite marcar cuáles requieren cita.',
    cart:'Permite añadir artículos y continuar al checkout.',
    whatsapp:'Abre una conversación directa con el WhatsApp configurado.',
    calls:'Permite llamar al teléfono del negocio con un toque.',
    social:'Muestra Instagram, Facebook y X cuando estén configurados.',
    form:'Añade un formulario de contacto para visitantes.',
    maps:'Muestra o enlaza la ubicación real de Google Maps.',
    bookings:'Activa reservaciones por servicio, empleado y horario.',
    calendar:'Conecta Google Calendar para disponibilidad y conflictos.',
  },
  en: {
    products:'Shows physical or digital products in the catalog.',
    services:'Shows services and lets you mark which ones require appointments.',
    cart:'Lets visitors add items and continue to checkout.',
    whatsapp:'Opens a direct conversation with the configured WhatsApp number.',
    calls:'Lets visitors call the business phone with one tap.',
    social:'Shows Instagram, Facebook and X when configured.',
    form:'Adds a visitor contact form.',
    maps:'Shows or links the real Google Maps location.',
    bookings:'Enables bookings by service, employee and time.',
    calendar:'Connects Google Calendar for availability and conflicts.',
  },
}

const featureLabels: Record<Language,Record<string,string>> = {
  es: {
  products: 'Productos', services: 'Servicios', cart: 'Carrito',
  whatsapp: 'WhatsApp',
  calls: 'Llamadas', social: 'Redes sociales', form: 'Formulario',
  maps: 'Google Maps', bookings: 'Reservaciones', calendar: 'Google Calendar',
  },
  en: {
  products: 'Products', services: 'Services', cart: 'Cart',
  whatsapp: 'WhatsApp', calls: 'Calls', social: 'Social media', form: 'Contact form',
  maps: 'Google Maps', bookings: 'Bookings', calendar: 'Google Calendar',
  },
}

const googleMapsHosts = new Set([
  'google.com',
  'www.google.com',
  'maps.google.com',
  'maps.app.goo.gl',
  'goo.gl',
])

const isGoogleMapsUrl = (value: string) => {
  if (!value.trim()) return false
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' && (
      googleMapsHosts.has(url.hostname) ||
      url.hostname.endsWith('.google.com')
    ) && (
      url.hostname.includes('maps') ||
      url.pathname.includes('/maps') ||
      url.searchParams.has('query') ||
      url.searchParams.has('q')
    )
  } catch {
    return false
  }
}

const googleMapsEmbedUrl = (value: string) => {
  if (!isGoogleMapsUrl(value)) return null
  try {
    const url = new URL(value.trim())
    if (url.pathname.startsWith('/maps/embed')) return url.toString()

    const coordMatch = url.toString().match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/)
    if (coordMatch) {
      return `https://www.google.com/maps?q=${coordMatch[1]},${coordMatch[2]}&output=embed`
    }

    const query = url.searchParams.get('query') || url.searchParams.get('q')
    if (query) {
      return `https://www.google.com/maps?q=${encodeURIComponent(query)}&output=embed`
    }
  } catch {
    return null
  }
  return null
}

const getDraftId = () => {
  const existing = localStorage.getItem(DRAFT_ID_KEY)
  if (existing) return existing
  const next = crypto.randomUUID()
  localStorage.setItem(DRAFT_ID_KEY,next)
  return next
}

const uploadOrderAsset = async (file:File,itemId:string,practice=false,draftId?:string,progress?:UploadProgress,signal?:AbortSignal) => {
  if(practice)throw new Error('File uploads are disabled in Training. / Los archivos no se suben durante Training.')
  const form = new FormData()
  form.append('draftId',draftId||getDraftId())
  form.append('itemId',itemId)
  form.append('file',file)
  const result = await requestJson('/.netlify/functions/upload-builder-asset',{
    method:'POST',
    body:form,signal,
  },{requireOk:true,timeoutMs:60000,...(progress?{fetcher:uploadProgressFetch(progress)}:{})})
  if(typeof result.assetKey!=='string'||!result.assetKey)throw new Error('No se pudo validar el archivo. / The uploaded file could not be validated.')
  return result as {assetKey:string;fileName:string;contentType:string;size:number}
}

const readFile = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(file)
  })

const createId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2,7)}`

function Toggle({checked,onChange,label,help}:{checked:boolean;onChange:(value:boolean)=>void;label:string;help?:string}) {
  return (
    <button
      type="button"
      className={`wf-toggle ${checked?'on':''}`}
      aria-pressed={checked}
      onClick={() => onChange(!checked)}
    >
      <span><i /></span>
      <div className="wf-toggle-copy"><b>{label}</b>{help&&<small>{help}</small>}</div>
      <em>{checked?'ON':'OFF'}</em>
    </button>
  )
}

function Field({label,value,onChange,placeholder,type='text',disabled=false}:{
  label:string
  value:string
  onChange:(value:string)=>void
  placeholder?:string
  type?:string
  disabled?:boolean
}) {
  return (
    <label className="wf-field">
      <span>{label}</span>
      <NameField starter={['New service','New product','New team member']} type={type} value={value} placeholder={placeholder} disabled={disabled} onChange={onChange} />
    </label>
  )
}

function Preview({state,device,lang}:{state:BuilderState;device:Device;lang:Language}) {
  const editing=useContext(EditingContext)
  const previewSite: StorefrontSite = {
    siteId:'builder-preview',slug:state.business.slug || 'preview',
    business:{...state.business,...(withoutStorefront(state.business.serviceMode)?{address:'',mapsUrl:'',point:null}:{}),logoUrl:state.business.logo,heroUrl:state.business.hero,galleryUrls:state.business.gallery},
    design:state.design,features:state.features,music:state.music,
    catalog:state.catalog.map(item=>({...item,imageUrl:item.image||'',inventory:null})),employees:state.team,
    hours:state.hours,paymentRules:state.payments,settings:{locale:lang,timezone:editing?.timezone||'America/Puerto_Rico',teamBookingEnabled:editing?.teamBookingEnabled},
  }
  return <StorefrontPreview previewSite={previewSite} lang={lang} device={device}/>
}

function BusinessBasics({state,setState,lang,lockedEmail}:{state:BuilderState;setState:Dispatch<SetStateAction<BuilderState>>;lang:Language;lockedEmail:boolean}){
  const es=lang==='es',slugify=(name:string)=>name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,64)
  const update=(patch:Partial<BuilderState['business']>)=>setState(current=>({...current,business:{...current.business,...patch}}))
  return <div className="wf-step-content"><h3>{es?'Datos esenciales':'Essential details'}</h3>
    <Field label={es?'Nombre de tu negocio':'Business name'} value={state.business.name} onChange={value=>setState(current=>({...current,business:{...current.business,name:value,nameEn:value,slug:!current.business.slug||current.business.slug===slugify(current.business.name)?slugify(value):current.business.slug}}))}/>
    <Field label={es?'Nombre completo del dueño':'Owner’s full name'} value={state.business.contactName} onChange={contactName=>update({contactName})}/>
    <Field label={es?'Correo de acceso':'Portal email'} value={state.business.email} type="email" disabled={lockedEmail} onChange={email=>update({email})}/>
    <ServiceCoverage lang={lang} value={state.business} onChange={update}/>
    <small>{es?'Puedes continuar manualmente y configurar todos los detalles en la revisión.':'You can continue manually and configure every detail during review.'}</small>
  </div>
}

function BusinessStep({state,setState,lang,lockedEmail}:{state:BuilderState;setState:Dispatch<SetStateAction<BuilderState>>;lang:Language;lockedEmail?:string}) {
  const uploadAsset=useBuilderUpload()
  const editing=useContext(EditingContext)
  const [uploadingLocal,setUploadingLogo] = useState(false)
  const uploadBusy=Boolean(useContext(PendingUploadsContext)?.busy)
  const uploadingLogo=uploadingLocal||uploadBusy
  const [uploadError,setUploadError] = useState('')
  const [optionalOpen,setOptionalOpen] = useState(()=>Boolean(state.business.socialLinks?.length||state.business.instagram||state.business.facebook||state.business.x||state.business.mapsUrl||state.business.point||state.business.logoAssetKey||state.business.heroAssetKey||state.business.galleryAssets?.length))
  const setBusiness = <K extends keyof BuilderState['business']>(key:K, value:BuilderState['business'][K]) =>
    setState((current)=>({...current,business:{...current.business,[key]:value}}))

  const uploadLogo = async (file:File,progress:UploadProgress) => {
    if (!file) return false
    setUploadingLogo(true)
    setUploadError('')
    try {
      const {preview,asset} = await uploadAsset(file,'business-logo',progress)
      setState((current)=>({
        ...current,
        business:{
          ...current.business,
          logo:preview,
          logoAssetKey:asset.assetKey,
          logoAssetName:asset.fileName,
          logoAssetType:asset.contentType,
        },
      }))
      return true
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : (lang==='es'?'No se pudo guardar el logo.':'The logo could not be saved.'))
      return false
    } finally {
      setUploadingLogo(false)
    }
  }

  const motionActive=state.design.templateSlug==='mesa-viva'||!!state.business.motionAssetKeys
  const updateLayer=(slot:typeof slots[number],url?:string,key?:string)=>setState(current=>{
    const motionUrls={...current.business.motionUrls},motionAssetKeys={...current.business.motionAssetKeys}
    if(url&&key){motionUrls[slot]=url;motionAssetKeys[slot]=key}
    else{delete motionUrls[slot];delete motionAssetKeys[slot]}
    return {...current,business:{...current.business,motionUrls,motionAssetKeys}}
  })
  const uploadHero = async (file:File,progress:UploadProgress) => {
    if (!file) return false
    setUploadingLogo(true)
    setUploadError('')
    try {
      const {preview,asset} = await uploadAsset(file,'business-hero',progress)
      setState((current)=>({...current,business:{...current.business,hero:preview,heroAssetKey:asset.assetKey,heroAssetName:asset.fileName,heroAssetType:asset.contentType}}))
      return true
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : (lang==='es'?'No se pudo guardar la imagen principal.':'The hero image could not be saved.'))
      return false
    } finally {
      setUploadingLogo(false)
    }
  }

  const uploadGallery = async (file:File,progress:UploadProgress) => {
    if (!file || (state.business.galleryAssets?.length||0)>=100) return false
    const currentCount = state.business.galleryAssets?.length || 0
    setUploadingLogo(true)
    setUploadError('')
    try {
      const {preview,asset} = await uploadAsset(file,'business-gallery-'+String(currentCount+1),progress)
      setState((current)=>({...current,business:{
        ...current.business,
        gallery:[...(current.business.gallery||[]),preview],
        galleryAssets:[...(current.business.galleryAssets||[]),{assetKey:asset.assetKey,fileName:asset.fileName,contentType:asset.contentType}],
      }}))
      return true
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : (lang==='es'?'No se pudo guardar la imagen de galería.':'The gallery image could not be saved.'))
      return false
    } finally {
      setUploadingLogo(false)
    }
  }

  return (
    <div className="wf-step-content">
      <div className="wf-step-intro"><small>{lang==='es'?'PASO 1 · INFORMACIÓN':'STEP 1 · BUSINESS INFO'}</small><h3>{lang==='es'?'Cuéntanos sobre tu negocio.':'Tell us about your business.'}</h3><p>{lang==='es'?'Completa únicamente tus datos reales. Todo lo que escribas aquí se reflejará en tu website y portal administrativo.':'Enter only your real business information. Everything entered here will be reflected on your website and administrative portal.'}</p></div>
      <div className="wf-guidance"><b>{lang==='es'?'Guía':'Guidance'}</b><span>{lang==='es'?'Empieza por nombre y enlace. Luego añade las formas de contacto que quieras publicar. Puedes dejar en blanco cualquier red social que no utilices.':'Start with the name and preferred link. Then add only the contact methods you want to publish. Leave any unused social network blank.'}</span></div>
      <div className="wf-bilingual-grid">
        <span data-training="builder-business"><Field label="Business name · English" value={state.business.nameEn ?? state.business.name} onChange={(v)=>setState((current)=>({...current,business:{...current.business,name:v,nameEn:v,slug:(!current.business.slug||current.business.slug===current.business.name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,64))?v.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,64):current.business.slug}}))} /></span>
        <Field label="Nombre del negocio · Español" value={state.business.nameEs ?? ''} onChange={(v)=>setBusiness('nameEs',v)} />
      </div>
      <Field label={lang==='es'?'Enlace preferido':'Preferred link'} value={state.business.slug} onChange={(v)=>setBusiness('slug',v.toLowerCase().replace(/[^a-z0-9-]/g,''))} placeholder="business-name" />
      <small className="wf-field-help">{lang==='es'?'Tu página usará':'Your page will use'} /sites/{state.business.slug || 'business-name'}</small>
      <Field label={lang==='es'?'Nombre del cliente / contacto':'Owner / contact name'} value={state.business.contactName} onChange={(v)=>setBusiness('contactName',v)} placeholder={lang==='es'?'Persona responsable de la cuenta':'Person responsible for the account'} />
      <label className="wf-field">
        <span>{lang==='es'?'Categoría':'Category'}</span>
        <select value={state.business.category} onChange={(event)=>setBusiness('category',event.target.value)}>
          {categories.map((category)=><option key={category}>{category}</option>)}
        </select>
      </label>
      <div className="wf-bilingual-grid">
        <p className="wf-editorial-hint">{lang==='es'?'Para un resultado como el Template, usa una descripción breve que explique qué ofreces y a quién ayudas. Las fotos, el catálogo y el equipo completan la presentación.':'For a polished result like the Template, write a short description of what you offer and who you help. Photos, catalog and team complete the presentation.'}</p>
        <label className="wf-field"><span>Business description · English</span><textarea rows={4} value={state.business.descriptionEn ?? state.business.description} onChange={(event)=>setState((current)=>({...current,business:{...current.business,description:event.target.value,descriptionEn:event.target.value}}))} /></label>
        <label className="wf-field"><span>Descripción del negocio · Español</span><textarea rows={4} value={state.business.descriptionEs ?? ''} onChange={(event)=>setBusiness('descriptionEs',event.target.value)} /></label>
      </div>
      <div className="wf-field-grid">
        <Field label={lang==='es'?'Teléfono':'Phone'} value={state.business.phone} onChange={(v)=>setBusiness('phone',v)} />
        <Field label={lang==='es'?'Email del cliente':'Customer email'} type="email" value={state.business.email} disabled={Boolean(lockedEmail)} onChange={(v)=>setBusiness('email',v)} />
      </div>
      <ServiceCoverage lang={lang} value={state.business} onChange={fields=>setState(current=>({...current,business:{...current.business,...fields}}))}/>
      <details className="wf-builder-disclosure" open={optionalOpen} onToggle={event=>setOptionalOpen(event.currentTarget.open)}>
        <summary>{lang==='es'?'Ubicación, redes y fotos':'Location, social links and photos'}<span>{lang==='es'?'Opcional':'Optional'}</span></summary>
      <SocialLinksEditor links={businessSocialLinks(state.business,state.features)} lang={lang} onChange={socialLinks=>setBusiness('socialLinks',socialLinks)}/>
      {!withoutStorefront(state.business.serviceMode)&&<>
      <Field label={lang==='es'?'Dirección pública':'Public address'} value={state.business.address||''} onChange={value=>setBusiness('address',value)} />
      <label className="wf-field wf-maps-field">
        <span>{lang==='es'?'Enlace de Google Maps':'Google Maps link'}</span>
        <input
          type="url"
          value={state.business.mapsUrl}
          placeholder="https://maps.app.goo.gl/..."
          onChange={(event)=>setBusiness('mapsUrl',event.target.value)}
        />
        <small className={state.business.mapsUrl && !isGoogleMapsUrl(state.business.mapsUrl) ? 'invalid' : ''}>
          {state.business.mapsUrl
            ? isGoogleMapsUrl(state.business.mapsUrl)
              ? (lang==='es'?'✓ Enlace válido · la ubicación real aparecerá en la página':'✓ Valid link · the real location will appear on the page')
              : (lang==='es'?'Usa un enlace válido de Google Maps':'Use a valid Google Maps link')
            : (lang==='es'?'Abre Google Maps → Compartir → Copiar enlace y pégalo aquí':'Open Google Maps → Share → Copy link and paste it here')}
        </small>
      </label>
      <PlacePin lang={lang} address={state.business.address} mapsUrl={state.business.mapsUrl} point={state.business.point} onChange={point=>setState(current=>({...current,business:{...current.business,point}}))}/>
      </>}
      <label className="wf-upload">
        <LiquidFileInput lang={lang} compact accept={editing?"image/png,image/jpeg,image/webp,image/gif":"image/png,image/jpeg,image/webp,image/heic,image/heif"} disabled={uploadingLogo} aria-label={lang==='es'?'Subir logo del cliente':'Upload customer logo'} onUpload={uploadLogo} />
        <span>{uploadingLogo?(lang==='es'?'Guardando logo…':'Saving logo…'):state.business.logoAssetKey?(lang==='es'?'✓ Logo guardado':'✓ Logo saved'):(lang==='es'?'Subir logo del cliente':'Upload customer logo')}</span>
        <small>{lang==='es'?'El archivo se guarda de forma segura para tu website y portal administrativo.':'The file is stored securely for your website and administrative portal.'}</small>
      </label>
      {state.business.logoAssetKey&&<button type="button" disabled={uploadingLogo} onClick={()=>setState(current=>({...current,business:{...current.business,logo:'',logoAssetKey:'',logoAssetName:'',logoAssetType:''}}))}>{lang==='es'?'Quitar logo personalizado':'Remove custom logo image'}</button>}
      <div className="wf-step-intro compact"><small>{lang==='es'?'FOTOS DE LA PLANTILLA':'TEMPLATE PHOTOS'}</small><h3>{lang==='es'?'Usa las fotos reales de tu negocio.':'Use your real business photos.'}</h3><p>{lang==='es'?'La composición del Template se conserva; solo reemplazamos las imágenes de muestra.':'The Template composition is preserved; only the sample photography is replaced.'}</p></div>
      {editing&&(motionActive||state.design.templateSlug==='brisa-cocina'||state.business.category==='Restaurant')&&<fieldset className="wf-step-content">
        <legend>{lang==='es'?'Portada animada':'Animated cover'}</legend>
        <button type="button" disabled={uploadingLogo} onClick={()=>setState(current=>({...current,
          business:{...current.business,motionAssetKeys:motionActive?null:{},motionUrls:motionActive?null:{}},
          design:motionActive&&current.design.templateSlug==='mesa-viva'?{...current.design,templateSlug:'brisa-cocina',composition:null}:current.design
        }))}>{motionActive?(lang==='es'?'Usar portada estática':'Use static cover'):(lang==='es'?'Activar animación':'Enable animation')}</button>
        {motionActive&&slots.map(slot=><div key={slot} className="wf-upload">
          <span>{names[slot][lang==='es'?0:1]}</span>
          {state.business.motionUrls?.[slot]&&<img src={state.business.motionUrls[slot]} width="84" alt=""/>}
          <LiquidFileInput lang={lang} compact accept="image/png,image/jpeg,image/webp" disabled={uploadingLogo}
            aria-label={names[slot][lang==='es'?0:1]} onUpload={async(file,progress)=>{
             setUploadingLogo(true);setUploadError('')
             try{const {preview,asset}=await uploadAsset(file,'motion-'+slot,progress);updateLayer(slot,preview,asset.assetKey);return true}
             catch(e){setUploadError(String(e));return false}finally{setUploadingLogo(false)}
            }}/>
          {state.business.motionAssetKeys?.[slot]&&<button type="button" disabled={uploadingLogo} onClick={()=>updateLayer(slot)}>{lang==='es'?'Restaurar muestra':'Restore sample'}</button>}
        </div>)}
      </fieldset>}
      <label className="wf-upload">
        <LiquidFileInput lang={lang} compact accept={editing?"image/png,image/jpeg,image/webp,image/gif":"image/png,image/jpeg,image/webp,image/heic,image/heif"} disabled={uploadingLogo} aria-label={lang==='es'?'Subir imagen principal / Hero':'Upload main / Hero image'} onUpload={uploadHero} />
        <small>{lang==='es'?'Elige una foto horizontal, nítida y con espacio libre para el texto. El preview muestra cómo se recorta en móvil.':'Choose a clear landscape photo with space for text. Preview shows how it crops on mobile.'}</small>
        <span>{state.business.heroAssetKey?(lang==='es'?'✓ Imagen principal guardada':'✓ Hero image saved'):(lang==='es'?'Subir imagen principal / Hero':'Upload main / Hero image')}</span>
        <small>{lang==='es'?'Mantendrá el encuadre y estilo visual del Template seleccionado.':'It will preserve the framing and visual style of the selected Template.'}</small>
      </label>
      {state.business.heroAssetKey&&<button type="button" disabled={uploadingLogo} onClick={()=>setState(current=>({...current,business:{...current.business,hero:'',heroAssetKey:'',heroAssetName:'',heroAssetType:''}}))}>{lang==='es'?'Quitar imagen principal personalizada':'Remove custom hero image'}</button>}
      <label className="wf-upload">
        <LiquidFileInput lang={lang} compact accept={editing?"image/png,image/jpeg,image/webp,image/gif":"image/png,image/jpeg,image/webp,image/heic,image/heif"} disabled={uploadingLogo||(state.business.galleryAssets?.length||0)>=100} aria-label={lang==='es'?'Añadir foto de galería':'Add gallery photo'} onUpload={uploadGallery} />
        <span>{lang==='es'?'Añadir foto de galería':'Add gallery photo'} ({state.business.galleryAssets?.length||0})</span>
        <small>{lang==='es'?'Puedes añadir hasta 100 fotos de galería. No cuentan dentro del límite de 100 productos/servicios.':'Add up to 100 gallery photos. They do not count toward the 100 products/services limit.'}</small>
      </label>
      {(state.business.gallery||[]).length>0&&<div className="wf-builder-photo-grid">{(state.business.gallery||[]).map((image,index)=><div key={index}><img src={image} alt="" /><button type="button" disabled={uploadingLogo} aria-label={`${lang==='es'?'Quitar foto':'Remove photo'} ${index+1}`} onClick={()=>setState(current=>({...current,business:{...current.business,gallery:current.business.gallery?.filter((_,i)=>i!==index),galleryAssets:current.business.galleryAssets?.filter((_,i)=>i!==index)}}))}>{lang==='es'?'Quitar':'Remove'}</button></div>)}</div>}
      {uploadError && <small className="wf-upload-error">{uploadError}</small>}
      </details>
    </div>
  )
}

/** The design, category and functions a new site takes from a template. Content is never copied. */
function startFromTemplate(current:BuilderState,slug:string,look:string=defaultPageStyle(slug)):BuilderState{
 const template=templateConfigs.find(entry=>entry.slug===slug)
 if(!template)return current
 const changed=slug!==current.design.templateSlug
 return {
  ...current,...templateDefaults(current,template),
  ...(changed&&current.business.motionUrls?{business:{...templateDefaults(current,template).business,motionUrls:undefined,motionAssetKeys:undefined}}:{}),
  design:{...keepWordsOnly(current.design),templateSlug:slug,pageStyle:normalizePageStyle(look,slug),...(changed&&current.design.composition?{composition:null}:{}),templateOverrides:[],primary:template.dark,secondary:template.accent,style:({modern:'Modern',luxury:'Luxury',minimal:'Minimal',bold:'Bold'} as const)[templateVisualStyle(template.category)]},
 }
}

/** Apply functional defaults only while the draft still uses an uncustomized preset. */
function templateDefaults(current:BuilderState,template:typeof templateConfigs[number]){
 const previous=templateConfigs.find(entry=>entry.slug===current.design.templateSlug)
 const keys=['products','services','cart','bookings','calendar']
 const expected=previous?templateCapabilities(previous):Object.fromEntries(keys.map(key=>[key,initialState.features[key]]))
 const pristine=current.catalog.length===0&&current.team.length===0&&usesTemplateCapabilities(current.features,expected)
 return {
  business:current.business.category==='Other'||current.business.category===previous?.category?{...current.business,category:template.category}:current.business,
  features:pristine?{...current.features,...templateCapabilities(template)}:current.features,
 }
}

function DesignStep({state,setState,lang}:{state:BuilderState;setState:Dispatch<SetStateAction<BuilderState>>;lang:Language}) {
  const editing=useContext(EditingContext)
  const setDesign = <K extends keyof BuilderState['design']>(key:K, value:BuilderState['design'][K]) =>
    setState((current)=>({...current,design:{...current.design,[key]:value,templateOverrides:key==='style'||key==='primary'||key==='secondary'?[...new Set([...(current.design.templateOverrides||[]),key as 'style'|'primary'|'secondary'])]:current.design.templateOverrides}}))
  const selectedTemplate = templateConfigs.find((template)=>template.slug===state.design.templateSlug)
  const selectedTemplateGroup = selectedTemplate ? templateGroupForCategory(selectedTemplate.category) : undefined
  const [templateGroupId,setTemplateGroupId] = useState(selectedTemplateGroup?.id || templateGroups[0]?.id || '')
  useEffect(()=>{ if (selectedTemplateGroup?.id) setTemplateGroupId(selectedTemplateGroup.id) },[selectedTemplateGroup?.id])
  const visibleTemplates = templateConfigs.filter((template)=>templateGroups.find((group)=>group.id===templateGroupId)?.categories.includes(template.category))

  const selectTemplate = (slug:string) => {
    const template = templateConfigs.find((entry)=>entry.slug===slug)
    setState((current)=>({
      ...current,
      ...(template&&!editing?templateDefaults(current,template):{}),
      ...(editing&&slug!==current.design.templateSlug&&slug!=='mesa-viva'?{business:{...current.business,motionAssetKeys:null,motionUrls:null}}:{}),
      design:{
        ...keepWordsOnly(current.design),
        templateSlug:slug,
        // A page that already exists keeps its look until the owner picks another one.
        pageStyle:slug===current.design.templateSlug?current.design.pageStyle:defaultPageStyle(slug),
        ...(slug!==current.design.templateSlug&&current.design.composition?{composition:null}:{}),
        templateOverrides:[],
        ...(template ? {primary:template.dark,secondary:template.accent,style:({modern:'Modern',luxury:'Luxury',minimal:'Minimal',bold:'Bold'} as const)[templateVisualStyle(template.category)]} : {}),
      },
    }))
  }

  const pageLooks = pageStylesFor(state.design.templateSlug)
  const activeLook = pageStyle(state.design.pageStyle,state.design.templateSlug)
  const mainColor = activeLook&&!state.design.templateOverrides?.includes('primary')?activeLook.colors.primary:state.design.primary
  const setCustom = (key:'second'|'font'|'corners'|'title'|'cover'|'side'|'motion',value:string) =>
    setState(current=>({...current,design:withPageCustom(current.design,{...current.design.custom,[key]:value||undefined})}))

  const restoreTemplateColors = () => {
    if (!selectedTemplate) return
    setState((current)=>({
      ...current,
      design:{...withPageCustom(current.design,{...current.design.custom,second:undefined}),primary:selectedTemplate.dark,secondary:activeLook?.colors.accent||selectedTemplate.accent,templateOverrides:current.design.templateOverrides?.filter(key=>key==='style')},
    }))
  }

  return (
    <div className="wf-step-content">
      <div className="wf-step-intro">
        <small>{lang==='es'?'PASO 2 · DISEÑO BASE':'STEP 2 · BASE DESIGN'}</small>
        <h3>{lang==='es'?'Elige cómo comenzará tu diseño.':'Choose how your design will begin.'}</h3>
        <p>{lang==='es'
          ? 'Custom y todos los Templates comparten el mismo layout de WebFactory. Personaliza colores, contenido, información e integraciones; la estructura y la navegación se mantienen.'
          : 'Custom and every Template share the WebFactory layout. Personalize colors, content, business information and integrations while keeping the structure and navigation.'}</p>
      </div>
      <div className="wf-template-grid">
        <article className={`wf-template-custom ${state.design.templateSlug===''?'selected':''}`}>
          <button type="button" onClick={()=>selectTemplate('')} aria-pressed={state.design.templateSlug===''}>
            <span className="wf-template-custom-art">
              <i/><i/><i/>
              {state.design.templateSlug==='' && <b>✓ {lang==='es'?'Seleccionado':'Selected'}</b>}
            </span>
            <small>WEBFACTORY</small>
            <strong>{lang==='es'?'Diseño personalizado':'Custom design'}</strong>
          </button>
          <em>{lang==='es'?'Mismo layout premium · contenido propio':'Same premium layout · your own content'}</em>
        </article>
        {state.design.templateSlug!==''||templateGroupId?<>
          <div className="wf-template-category-picker">
            <small>{lang==='es'?'TEMPLATES POR CATEGORÍA':'TEMPLATES BY CATEGORY'}</small>
            <div>{templateGroups.map((group)=><button type="button" key={group.id} className={templateGroupId===group.id?'active':''} onClick={()=>setTemplateGroupId(group.id)}>{lang==='es'?group.nameEs:group.nameEn}<b>{templateConfigs.filter((template)=>group.categories.includes(template.category)).length}</b></button>)}</div>
          </div>
          {visibleTemplates.map((template)=>(
            <article key={template.slug} className={state.design.templateSlug===template.slug?'selected':''}>
              <button type="button" onClick={()=>selectTemplate(template.slug)} aria-pressed={state.design.templateSlug===template.slug}>
                <span style={{backgroundImage:`linear-gradient(180deg,transparent,rgba(5,10,16,.78)),url(${template.heroImage})`}}>
                  {state.design.templateSlug===template.slug && <b>✓ {lang==='es'?'Seleccionado':'Selected'}</b>}
                </span>
                <small>TEMPLATE</small>
                <strong>{template.category}</strong>
                <em>{template.name}</em>
              </button>
              <a href={`/templates/${template.slug}`} target="_blank" rel="noreferrer">{lang==='es'?'Ver Template completo':'View full Template'} ↗</a>
            </article>
          ))}
        </>:null}
      </div>
      <div className="wf-template-note">
        <strong>{state.design.templateSlug
          ? (lang==='es'?'El Template seleccionado será la base exacta de producción.':'The selected Template will be the exact production base.')
          : (lang==='es'?'Custom utiliza el mismo layout de los Templates.':'Custom uses the same layout as the Templates.')}</strong>
        <span>{lang==='es'
          ? (state.design.templateSlug
              ? 'El Template elegido se personaliza para tu negocio y mantiene su estructura y funciones compatibles.'
              : 'Comienza con tu propia marca y contenido. El layout por defecto es el mismo; las secciones y acciones dependen de las funciones que actives.')
          : (state.design.templateSlug
              ? 'The chosen Template is customized for your business while preserving its structure and compatible features.'
              : 'Start with your own brand and content. The default layout stays the same; sections and actions follow the features you enable.')}</span>
      </div>
      <div className="wf-step-intro compact"><small>{lang==='es'?'PERSONALIZACIÓN':'CUSTOMIZATION'}</small><h3>{lang==='es'?'Ajusta estilo y colores.':'Adjust style and colors.'}</h3><p>{lang==='es'?'Estos cambios aplican tu identidad sobre el diseño base seleccionado. Todos los colores permanecen editables.':'These changes apply your identity to the selected base design. Every color remains editable.'}</p></div>
      {pageLooks.length>0&&<fieldset className="wf-page-looks"><legend>{lang==='es'?'Estilo de la página':'Page style'}</legend>
        {[...pageLooks,{id:'' as const,es:'Clásico',en:'Classic',cover:selectedTemplate!.heroImage,colors:{accent:selectedTemplate!.accent,primary:'',cream:''}}].map(look=>{
          const on=(state.design.pageStyle||'')===look.id
          return <button type="button" key={look.id||'classic'} aria-pressed={on} onClick={()=>setState(current=>({...current,design:{...keepWordsOnly(current.design),pageStyle:look.id,templateOverrides:current.design.templateOverrides?.filter(key=>key==='style')}}))}>
            <img src={look.cover} alt="" loading="lazy" width={160} height={104}/><i style={{background:look.colors.accent}} aria-hidden="true"/><strong>{look[lang==='es'?'es':'en']}</strong></button>
        })}
      </fieldset>}
      {!state.design.pageStyle&&<div className="wf-style-grid">
        {styles.map((style)=>(
          <button key={style} className={state.design.style===style?'selected':''} onClick={()=>setDesign('style',style)}>
            <span className={`wf-style-thumb ${style.toLowerCase()}`}><i/><i/><i/></span>
            <strong>{style}</strong>
          </button>
        ))}
      </div>}
      <div className="wf-color-preferences">
        <div>
          <strong>{lang==='es'?'Preferencias de colores':'Color preferences'}</strong>
          <span>{selectedTemplate
            ? (lang==='es'?`Colores originales de ${selectedTemplate.category} cargados. Puedes alterarlos libremente.`:`Original ${selectedTemplate.category} colors loaded. You can change them freely.`)
            : (lang==='es'?'Selecciona cualquier combinación para tu diseño personalizado.':'Choose any color combination for your custom design.')}</span>
        </div>
        {selectedTemplate && <button type="button" onClick={restoreTemplateColors}>{lang==='es'?'Restaurar colores del Template':'Restore Template colors'}</button>}
      </div>
      <div className="wf-color-grid">
        {<label><span>{lang==='es'?'Color principal · editable':'Primary color · editable'}</span><div><input type="color" value={mainColor} onChange={(e)=>setDesign('primary',e.target.value)} /><input value={mainColor} onChange={(e)=>setDesign('primary',e.target.value)} /></div></label>}
        <label><span>{activeLook?(lang==='es'?'Color de los botones':'Button color'):lang==='es'?'Color secundario · editable':'Secondary color · editable'}</span><div><input type="color" value={activeLook&&!state.design.templateOverrides?.includes('secondary')?activeLook.colors.accent:state.design.secondary} onChange={(e)=>setDesign('secondary',e.target.value)} /><input value={activeLook&&!state.design.templateOverrides?.includes('secondary')?activeLook.colors.accent:state.design.secondary} onChange={(e)=>setDesign('secondary',e.target.value)} /></div></label>
      </div>
      <details className="wf-page-custom"><summary>{lang==='es'?'Letra, esquinas y portada':'Letters, corners and cover'}</summary>
        <div>
          <label>{lang==='es'?'Segundo color':'Second color'}<span><input type="color" value={state.design.custom?.second||mainColor} onChange={event=>setCustom('second',event.target.value)}/>{state.design.custom?.second&&<button type="button" onClick={()=>setCustom('second','')}>{lang==='es'?'Usar el del estilo':'Use the style’s'}</button>}</span></label>
          {([['font',lang==='es'?'Letra de los títulos':'Title letters',pageFonts.map(font=>[font.id,font.file.split('-').map(word=>word[0].toUpperCase()+word.slice(1)).join(' ')])],
            ['corners',lang==='es'?'Esquinas':'Corners',[['square',lang==='es'?'Rectas':'Square'],['soft',lang==='es'?'Suaves':'Soft'],['round',lang==='es'?'Redondas':'Round']]],
            ['title',lang==='es'?'Tamaño del nombre':'Name size',[['small',lang==='es'?'Pequeño':'Small'],['large',lang==='es'?'Grande':'Large']]],
            ...(activeLook?[['cover',lang==='es'?'Portada':'Cover',[['photo',lang==='es'?'Solo la foto':'Photo only']]],['side',lang==='es'?'Lados de la portada':'Cover sides',[['swap',lang==='es'?'Invertidos':'Swapped']]]]:[]),
            ['motion',lang==='es'?'Animaciones':'Animations',[['off',lang==='es'?'Sin animaciones':'No animations']]],
          ] as Array<[Parameters<typeof setCustom>[0],string,string[][]]>).map(([key,label,options])=><label key={key}>{label}<select aria-label={label} value={state.design.custom?.[key]||''} onChange={event=>setCustom(key,event.target.value)}><option value="">{lang==='es'?'Como el estilo':'As the style'}</option>{options.map(([value,name])=><option key={value} value={value}>{name}</option>)}</select></label>)}
        </div>
      </details>
      {!activeLook&&<div className="wf-palette-row">
        {[
          ['#0B1529','#3C86F6'],
          ['#201A17','#C69C6D'],
          ['#111111','#E3E3E3'],
          ['#191970','#FF6B35'],
          ['#17352B','#B4D59C'],
        ].map(([primary,secondary])=>(
          <button key={primary+secondary} onClick={()=>setState((current)=>({...current,design:{...current.design,primary,secondary,templateOverrides:[...new Set([...(current.design.templateOverrides||[]),'primary' as const,'secondary' as const])]}}))}>
            <i style={{background:primary}}/><i style={{background:secondary}}/>
          </button>
        ))}
      </div>}
    </div>
  )
}

function FeaturesStep({state,setState,lang}:{state:BuilderState;setState:Dispatch<SetStateAction<BuilderState>>;lang:Language}) {
  const editing=useContext(EditingContext)
  return (
    <div className="wf-step-content">
      <div className="wf-step-intro"><small>{lang==='es'?'PASO 3 · FUNCIONES':'STEP 3 · FEATURES'}</small><h3>{lang==='es'?'Activa exactamente lo que tu negocio necesita.':'Enable exactly what your business needs.'}</h3><p>{lang==='es'?'Cada interruptor controla una función real del website. Si lo apagas, esa función no debe aparecer en la página publicada.':'Each switch controls a real website capability. If you turn it off, that capability should not appear on the published site.'}</p></div>
      <div className="wf-guidance"><b>{lang==='es'?'Cómo funciona':'How it works'}</b><span>{lang==='es'?'Al comenzar con un Template, sus funciones iniciales corresponden al tipo de negocio. Puedes cambiarlas aquí o luego desde el portal.':'When starting with a Template, its initial capabilities match the business type. You can change these options here or later from the portal.'}</span></div>
      <div className="wf-feature-grid">
        {Object.entries(featureLabels[lang]).filter(([key])=>key!=='social'&&key!=='whatsapp').map(([key,label])=>(
          <Toggle
            key={key}
            label={label}
            help={featureHelp[lang][key]}
            checked={Boolean(state.features[key])}
            onChange={(value)=>setState((current)=>({...current,features:{...current.features,[key]:value}}))}
          />
        ))}
      </div>
      {!editing&&<div className="wf-fixed-price"><span>WEBFACTORY COMMERCE PLATFORM</span><strong>{lang==='es'?'Desde ':'From '}{PRICE} / {lang==='es'?'mes':'month'}</strong><b>{lang==='es'?`Planes anuales · ${trialDays} días de Premium gratis`:`Annual plans · ${trialDays} days of Premium free`}</b></div>}
    </div>
  )
}

/** Native top layer keeps the editor above sticky navigation and clips no controls. */
function BuilderCatalogDialog({children,onClose}:{children:ReactNode;onClose:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{const node=dialog.current;if(node&&!node.open)node.showModal();return()=>{if(node?.open)node.close()}},[])
  return <dialog ref={dialog} className="wf-builder-modal-backdrop" aria-labelledby="wf-catalog-editor-title" onCancel={event=>{event.preventDefault();onClose()}} onMouseDown={event=>{if(event.target===event.currentTarget)onClose()}}>{children}</dialog>
}

function CatalogStep({state,setState,lang}:{state:BuilderState;setState:Dispatch<SetStateAction<BuilderState>>;lang:Language}) {
  const uploadAsset=useBuilderUpload()
  const editing=useContext(EditingContext)
  const products = catalogProducts(state.catalog), count = products.length
  const itemName = (row:CatalogItem) => {const item=row.variant||row;return lang==='es' ? (item.nameEs || item.nameEn || item.name) : (item.nameEn || item.name || item.nameEs || '')}
  const [editingId,setEditingId] = useState<string | null>(null)
  const editingProduct = products.find(({rows})=>rows.some((item)=>item.id===editingId))
  const editingItem = editingProduct?.item ?? null
  const editingNames = editingItem?.variant || editingItem

  const addItem = (type:ItemType) => {
    if (count>=CATALOG_LIMIT) return
    const item:CatalogItem = {
      id:createId(type),
      type,
      name:type==='service'?'New service':'New product',
      nameEn:type==='service'?'New service':'New product',
      nameEs:'',
      price:0,
      description:'',
      descriptionEn:'',
      descriptionEs:'',
      requiresAppointment:type==='service',
      duration:type==='service'?45:0,
    }
    setState((current)=>({...current,catalog:[...current.catalog,item]}))
    setEditingId(item.id)
  }

  const update = (id:string, patch:Partial<CatalogItem>) =>
    setState((current)=>{const row=current.catalog.find((item)=>item.id===id);return row?{...current,catalog:patchProduct(current.catalog,productKey(row),patch)}:current})

  const remove = (id:string) => {
    if(!window.confirm(lang==='es'?'¿Eliminar este artículo del borrador y quitar sus asignaciones de empleados?':'Remove this item from the draft and its employee assignments?'))return
    setState((current)=>({
      ...current,
      catalog:current.catalog.filter((item)=>productKey(item)!==productKey(current.catalog.find((row)=>row.id===id)||{id})),
      team:current.team.map((member)=>({...member,serviceIds:member.serviceIds.filter((serviceId)=>serviceId!==id)})),
    }))
    if (editingId===id) setEditingId(null)
  }

  const [uploadingId,setUploadingId] = useState<string | null>(null)
  const anyUpload=Boolean(useContext(PendingUploadsContext)?.busy)
  const [uploadError,setUploadError] = useState('')

  const uploadImage = async (id:string,file:File,progress:UploadProgress) => {
    if (!file) return false
    setUploadingId(id)
    setUploadError('')
    try {
      const {preview,asset} = await uploadAsset(file,id,progress)
      update(id,{
        image:preview,
        imageAssetKey:asset.assetKey,
        imageName:asset.fileName,
        imageType:asset.contentType,
      })
      return true
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : (lang==='es'?'No se pudo guardar la imagen.':'The image could not be saved.'))
      return false
    } finally {
      setUploadingId(null)
    }
  }

  return (
    <div className="wf-step-content">
      <div className="wf-step-intro"><small>{lang==='es'?'PASO 4':'STEP 4'}</small><h3>{lang==='es'?'Construye tu catálogo.':'Build your catalog.'}</h3><p>{lang==='es'?`Productos y servicios viven en un mismo sistema. Puedes configurar hasta ${CATALOG_LIMIT} en total.`:`Products and services live in one system. You can configure up to ${CATALOG_LIMIT} total.`}</p></div>
      <div className="wf-catalog-actions">
        <button onClick={()=>addItem('product')} disabled={count>=CATALOG_LIMIT}>+ {lang==='es'?'Producto':'Product'}</button>
        <button onClick={()=>addItem('service')} disabled={count>=CATALOG_LIMIT}>+ {lang==='es'?'Servicio':'Service'}</button>
        <span>{count}/{CATALOG_LIMIT} {lang==='es'?'configurados':'configured'}</span>
      </div>

      <div className="wf-catalog-library">
        {products.map(({key,item,rows,hasVariants},index)=>(
          <button key={key} className="wf-catalog-tile" onClick={()=>setEditingId(item.id)}>
            {item.image ? <img src={item.image} alt="" /> : <span className="wf-catalog-tile-placeholder">{item.type==='service'?'S':'P'}</span>}
            <div>
              <small>{String(index+1).padStart(2,'0')} · {item.type==='service'?(lang==='es'?'SERVICIO':'SERVICE'):(lang==='es'?'PRODUCTO':'PRODUCT')}</small>
              <strong>{itemName(item) || (lang==='es'?'Sin nombre':'Untitled')}</strong>
              <span>{item.price!==null&&Number.isFinite(Number(item.price))?`${hasVariants&&priceRange(rows).min!==priceRange(rows).max?(lang==='es'?'Desde ':'From '):''}$${(hasVariants?priceRange(rows).min:Number(item.price)).toFixed(2)}${hasVariants?` · ${rows.length} ${lang==='es'?'variantes':'variants'}`:''}`:(lang==='es'?'Revisa el precio':'Review price')}</span>
            </div>
            <em>{lang==='es'?'Editar':'Edit'} →</em>
          </button>
        ))}
        {state.catalog.length===0 && <div className="wf-empty-editor">{lang==='es'?'Añade tu primer producto o servicio.':'Add your first product or service.'}</div>}
      </div>
      {uploadError && !editingItem && <small className="wf-upload-error" role="alert">{uploadError}</small>}

      {editingItem && (
        <BuilderCatalogDialog onClose={()=>setEditingId(null)}>
          <section className="wf-builder-item-modal" onMouseDown={(event)=>event.stopPropagation()}>
            <header>
              <div><small>{editingItem.type==='service'?(lang==='es'?'SERVICIO':'SERVICE'):(lang==='es'?'PRODUCTO':'PRODUCT')}</small><h4 id="wf-catalog-editor-title">{itemName(editingItem) || (lang==='es'?'Sin nombre':'Untitled')}</h4></div>
              <button aria-label={lang==='es'?'Cerrar editor del artículo':'Close item editor'} onClick={()=>setEditingId(null)}>×</button>
            </header>
            {uploadError&&<p className="wf-upload-error" role="alert">{uploadError}</p>}
            <div className="wf-item-editor modal">
              <label className="wf-item-image">
                <LiquidFileInput lang={lang} compact accept={editing?"image/png,image/jpeg,image/webp,image/gif":"image/png,image/jpeg,image/webp,image/heic,image/heif"} disabled={anyUpload||uploadingId===editingItem.id} aria-label={lang==='es'?'Subir imagen del artículo':'Upload item image'} onUpload={(file,progress)=>uploadImage(editingItem.id,file,progress)} />
                {editingItem.image?<img src={editingItem.image} alt="" />:<span>{uploadingId===editingItem.id?(lang==='es'?'Guardando…':'Saving…'):(lang==='es'?'+ Imagen':'+ Image')}</span>}
              </label>
              <div>
                {editingItem.imageAssetKey&&<button type="button" disabled={anyUpload||uploadingId===editingItem.id} onClick={()=>update(editingItem.id,{image:'',imageAssetKey:'',imageName:'',imageType:''})}>{lang==='es'?'Quitar imagen personalizada':'Remove custom image'}</button>}
                <div className="wf-bilingual-grid">
                  <Field label="Name · English" value={editingNames?.nameEn ?? editingNames?.name ?? ''} onChange={(v)=>update(editingItem.id,{name:v,nameEn:v})} />
                  <Field label="Nombre · Español" value={editingNames?.nameEs ?? ''} onChange={(v)=>update(editingItem.id,{nameEs:v})} />
                </div>
                <div className="wf-mini-grid">
                  {editingProduct?.hasVariants?<p>{lang==='es'?'Los precios, el inventario y las fotos de cada variante se cambian en Productos y servicios.':'Prices, stock and photos of each variant are changed in Products and services.'}</p>:<label className="wf-field"><span>{lang==='es'?'Precio':'Price'}</span><NumberField min="0" step=".01" placeholder="0.00" value={editingItem.price} onChange={price=>update(editingItem.id,{price})}/></label>}
                  {editingItem.type==='service' && <label className="wf-field"><span>{lang==='es'?'Duración':'Duration'}</span><select value={editingItem.duration} onChange={(e)=>update(editingItem.id,{duration:Number(e.target.value)})}>{[15,30,45,60,75,90,120,180,240].map((min)=><option key={min} value={min}>{min} min</option>)}</select></label>}
                </div>
                <div className="wf-bilingual-grid">
                  <label className="wf-field"><span>Description · English</span><textarea rows={4} value={editingItem.descriptionEn ?? editingItem.description} onChange={(e)=>update(editingItem.id,{description:e.target.value,descriptionEn:e.target.value})}/></label>
                  <label className="wf-field"><span>Descripción · Español</span><textarea rows={4} value={editingItem.descriptionEs ?? ''} onChange={(e)=>update(editingItem.id,{descriptionEs:e.target.value})}/></label>
                </div>
                {editingItem.type==='service' && <Toggle label={lang==='es'?'Requiere cita':'Appointment required'} checked={editingItem.requiresAppointment} onChange={(v)=>update(editingItem.id,{requiresAppointment:v})}/>}
                <div className="wf-modal-actions">
                  <button className="danger" onClick={()=>remove(editingItem.id)}>{lang==='es'?'Eliminar':'Delete'}</button>
                  <button className="done" onClick={()=>setEditingId(null)}>{lang==='es'?'Guardar y cerrar':'Save and close'}</button>
                </div>
              </div>
            </div>
          </section>
        </BuilderCatalogDialog>
      )}
    </div>
  )
}

function TeamStep({state,setState,lang}:{state:BuilderState;setState:Dispatch<SetStateAction<BuilderState>>;lang:Language}) {
  const editing=useContext(EditingContext),practice=usePractice()
  const grouped=!editing&&!practice
  const serviceName = (service:CatalogItem) => lang==='es' ? (service.nameEs || service.nameEn || service.name) : (service.nameEn || service.name || service.nameEs || '')
  const [selectedMembers,setSelectedMembers]=useState<string[]>([])
  const [teamHours,setTeamHours]=useState<Record<string,DayHours>>(()=>structuredClone(state.hours))
  const services = state.catalog.filter((item)=>item.type==='service' && item.requiresAppointment)
  const addMember = () => setState((current)=>({...current,team:[...current.team,{id:createId('employee'),name:'New team member',role:'Professional',roleEn:'Professional',roleEs:'',serviceIds:[]}]}))
  const update = (id:string,patch:Partial<TeamMember>) => setState((current)=>({...current,team:current.team.map((member)=>member.id===id?{...member,...patch}:member)}))
  const remove = (id:string) => {if(window.confirm(lang==='es'?'¿Eliminar este empleado del borrador?':'Remove this employee from the draft?'))setState((current)=>({...current,team:current.team.filter((member)=>member.id!==id)}))}

  return (
    <div className="wf-step-content">
      <div className="wf-step-intro"><small>{lang==='es'?'PASO 5':'STEP 5'}</small><h3>{lang==='es'?'Configura tu equipo.':'Configure your team.'}</h3><p>{lang==='es'?'Relaciona cada servicio reservable con las personas autorizadas para brindarlo.':'Assign each bookable service to the team members authorized to provide it.'}</p></div>
      <button className="wf-add-member" onClick={addMember}>+ {lang==='es'?'Añadir empleado':'Add team member'}</button>
      {grouped&&state.team.length>0&&<details className="wf-builder-disclosure"><summary>{lang==='es'?'Asignar un horario común a varios empleados':'Assign a shared schedule to multiple employees'}</summary><div className="wf-hours-presets">{state.team.map(member=><label key={member.id}><input type="checkbox" checked={selectedMembers.includes(member.id)} onChange={e=>setSelectedMembers(current=>e.target.checked?[...current,member.id]:current.filter(id=>id!==member.id))}/>{member.name}</label>)}</div><GroupedHours hours={teamHours} onChange={setTeamHours} lang={lang}/><button type="button" disabled={!selectedMembers.length} onClick={()=>setState(current=>({...current,team:current.team.map(member=>selectedMembers.includes(member.id)?{...member,schedule:structuredClone(teamHours)}:member)}))}>{lang==='es'?'Asignar horario al equipo seleccionado':'Assign hours to selected team'}</button></details>}
      <div className="wf-team-editor">
        {state.team.map((member)=>(
          <article key={member.id}>
            <header><b>{member.name.slice(0,1).toUpperCase()}</b><button onClick={()=>remove(member.id)}>{lang==='es'?'Eliminar':'Delete'}</button></header>
            <Field label={lang==='es'?'Nombre':'Name'} value={member.name} onChange={(v)=>update(member.id,{name:v})}/>
            <div className="wf-bilingual-grid">
              <Field label="Role · English" value={member.roleEn ?? member.role} onChange={(v)=>update(member.id,{role:v,roleEn:v})}/>
              <Field label="Rol · Español" value={member.roleEs ?? ''} onChange={(v)=>update(member.id,{roleEs:v})}/>
            </div>
            {grouped&&<Toggle label={lang==='es'?'Usar horario del negocio':'Use business hours'} checked={!member.schedule} onChange={value=>update(member.id,{schedule:value?undefined:structuredClone(state.hours)})}/>}
            {grouped&&member.schedule&&<details className="wf-builder-disclosure"><summary>{lang==='es'?'Horario personalizado':'Custom schedule'}</summary><GroupedHours hours={member.schedule} onChange={schedule=>update(member.id,{schedule})} lang={lang}/></details>}
            <div className="wf-service-assignment">
              <span>{lang==='es'?'Servicios que puede brindar':'Services this person can provide'}</span>
              {services.length===0?<small>{lang==='es'?'Añade un servicio que requiera cita en Catálogo.':'Add an appointment-based service in Catalog.'}</small>:services.map((service)=>(
                <label key={service.id}>
                  <input
                    type="checkbox"
                    checked={member.serviceIds.includes(service.id)}
                    onChange={(e)=>update(member.id,{serviceIds:e.target.checked?[...member.serviceIds,service.id]:member.serviceIds.filter((id)=>id!==service.id)})}
                  />
                  <b>{serviceName(service)}</b>
                </label>
              ))}
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}

function HoursStep({state,setState,lang}:{state:BuilderState;setState:Dispatch<SetStateAction<BuilderState>>;lang:Language}) {
  const editing=useContext(EditingContext),practice=usePractice()
  if(editing||practice)return <LegacyHoursStep state={state} setState={setState} lang={lang}/>
  return <div className="wf-step-content"><div className="wf-step-intro"><h3>{lang==='es'?'Horarios del negocio':'Business hours'}</h3><p>{lang==='es'?'Aplica un horario a varios días a la vez.':'Apply one schedule to several days at once.'}</p></div><GroupedHours hours={state.hours} lang={lang} onChange={hours=>setState(current=>({...current,hours}))}/></div>
}

function LegacyHoursStep({state,setState,lang}:{state:BuilderState;setState:Dispatch<SetStateAction<BuilderState>>;lang:Language}) {
  const update = (day:string,patch:Partial<DayHours>) =>
    setState((current)=>({...current,hours:{...current.hours,[day]:{...current.hours[day],...patch}}}))

  return (
    <div className="wf-step-content">
      <div className="wf-step-intro"><small>{lang==='es'?'PASO 6':'STEP 6'}</small><h3>{lang==='es'?'Define los horarios generales.':'Set general business hours.'}</h3><p>{lang==='es'?'Cada empleado podrá usar estos horarios o tener un horario individual desde el portal.':'Each team member can use these hours or have an individual schedule in the portal.'}</p></div>
      <div className="wf-hours-editor">
        {Object.entries(state.hours).map(([day,hours])=>(
          <article key={day}>
            <label><input type="checkbox" checked={hours.enabled} onChange={(e)=>update(day,{enabled:e.target.checked})}/><strong>{lang==='es'?day:({Lunes:'Monday',Martes:'Tuesday','Miércoles':'Wednesday',Jueves:'Thursday',Viernes:'Friday','Sábado':'Saturday',Domingo:'Sunday'} as Record<string,string>)[day]}</strong></label>
            {hours.enabled?<div><input type="time" value={hours.open} onChange={(e)=>update(day,{open:e.target.value})}/><span>{lang==='es'?'hasta':'to'}</span><input type="time" value={hours.close} onChange={(e)=>update(day,{close:e.target.value})}/></div>:<em>{lang==='es'?'Cerrado':'Closed'}</em>}
          </article>
        ))}
      </div>
      <div className="wf-hours-note"><strong>{lang==='es'?'Regla de disponibilidad':'Availability rule'}</strong><span>{lang==='es'?'Una cita tendrá que caber completamente dentro del horario antes de poder ofrecerse al cliente.':'An appointment must fit completely within business hours before it can be offered.'}</span></div>
    </div>
  )
}

function PaymentsStep({state,setState,lang}:{state:BuilderState;setState:Dispatch<SetStateAction<BuilderState>>;lang:Language}) {
  const editing=useContext(EditingContext)
  const payments = state.payments
  const setMethod = (method:keyof PaymentConfiguration['methods'], value:boolean) => {
    setState((current)=>({
      ...current,
      features:{
        ...current.features,
        ...(method==='stripe'?{stripe:value}:{}),
        ...(method==='ath'?{ath:value}:{}),
        ...(method==='inPerson'?{inPersonPayments:value}:{}),
      },
      payments:{...current.payments,methods:{...current.payments.methods,[method]:value}},
    }))
  }
  const patchPayments = (patch:Partial<PaymentConfiguration>) =>
    setState((current)=>({...current,payments:{...current.payments,...patch}}))

  return (
    <div className="wf-step-content">
      <div className="wf-step-intro"><small>{lang==='es'?'PASO 7':'STEP 7'}</small><h3>{lang==='es'?'Configura cómo cobrará el negocio.':'Configure how the business gets paid.'}</h3><p>{lang==='es'?'El dinero de las ventas irá directamente a las cuentas del cliente. Nunca introduzcas contraseñas ni claves secretas aquí.':'Sales funds go directly to the business accounts. Never enter passwords or secret keys here.'}</p></div>

      {editing&&<p>{lang==='es'?'Las conexiones de Stripe y ATH Móvil se administran desde Integraciones en tu portal. Aquí puedes guardar los métodos y las reglas de cobro.':'Manage Stripe and ATH Móvil connections in your portal’s Integrations section. Save payment methods and rules here.'} <a href="/client-admin">{lang==='es'?'Abrir portal':'Open portal'}</a></p>}
      <div className="wf-payment-methods">
        <article className={payments.methods.stripe?'selected':''}>
          <Toggle label="Stripe Connect" checked={payments.methods.stripe} onChange={(value)=>setMethod('stripe',value)} />
          <p>{lang==='es'?'Tarjetas y métodos elegibles se mostrarán dinámicamente mediante Stripe Checkout.':'Cards and eligible payment methods appear dynamically through Stripe Checkout.'}</p>
          {payments.methods.stripe && <>
            <label className="wf-field"><span>{lang==='es'?'Cuenta Stripe':'Stripe account'}</span><select disabled={Boolean(editing)} value={payments.stripe.accountStatus} onChange={(event)=>patchPayments({stripe:{...payments.stripe,accountStatus:event.target.value as 'new'|'existing'}})}><option value="new">{lang==='es'?'Necesito crear una cuenta':'I need to create an account'}</option><option value="existing">{lang==='es'?'Ya tengo una cuenta Stripe':'I already have a Stripe account'}</option></select></label>
            <small className="wf-secure-note">{lang==='es'?'Desde tu portal recibirás un enlace privado para conectar o crear la cuenta directamente con Stripe.':'Your portal will provide a private link to connect or create the account directly with Stripe.'}</small>
          </>}
        </article>

        <article className={payments.methods.ath?'selected':''}>
          <Toggle label="ATH Móvil Business" checked={payments.methods.ath} onChange={(value)=>setMethod('ath',value)} />
          <p>{lang==='es'?'Para clientes en Puerto Rico con una cuenta ATH Móvil Business administrada por el negocio.':'For Puerto Rico businesses that manage their own ATH Móvil Business account.'}</p>
          {payments.methods.ath && <>
            <label className="wf-field"><span>{lang==='es'?'Estado de la cuenta':'Account status'}</span><select disabled={Boolean(editing)} value={payments.ath.accountStatus} onChange={(event)=>patchPayments({ath:{...payments.ath,accountStatus:event.target.value as 'needs_account'|'active'}})}><option value="needs_account">{lang==='es'?'Necesito crear/configurarla':'I need to create or configure it'}</option><option value="active">{lang==='es'?'Ya está activa':'It is already active'}</option></select></label>
            <Field label={lang==='es'?'pATH público del negocio (opcional)':'Business public pATH (optional)'} value={payments.ath.publicPath} onChange={(value)=>patchPayments({ath:{...payments.ath,publicPath:value}})} placeholder={lang==='es'?'Ej. /MiNegocio':'E.g. /MyBusiness'} />
            <small className="wf-secure-note">{lang==='es'?'Configura los tokens de ATH Business después en tu portal → Integraciones. Este pATH no conecta la API.':'Configure ATH Business tokens later in your portal → Integrations. This pATH does not connect the API.'}</small>
          </>}
        </article>

        <article className={payments.methods.inPerson?'selected':''}>
          <Toggle label={lang==='es'?'Pago presencial':'In-person payment'} checked={payments.methods.inPerson} onChange={(value)=>setMethod('inPerson',value)} />
          <p>{lang==='es'?'Permite reservar o realizar una orden y pagar directamente en el establecimiento.':'Allow customers to book or place an order and pay at the business.'}</p>
          {payments.methods.inPerson && <label className="wf-field"><span>{lang==='es'?'Instrucciones para el cliente':'Customer instructions'}</span><textarea rows={3} value={payments.inPerson.instructions} onChange={(event)=>patchPayments({inPerson:{instructions:event.target.value}})} /></label>}
        </article>
      </div>

      <div className="wf-payment-rules">
        <label className="wf-field"><span>{lang==='es'?'Pago de productos':'Product payments'}</span><select value={payments.productPayment} onChange={(event)=>patchPayments({productPayment:event.target.value as 'online'|'in_person'})}><option value="online">{lang==='es'?'Pago online requerido':'Online payment required'}</option><option value="in_person" disabled={!payments.methods.inPerson}>{lang==='es'?'Pagar al recoger / presencial':'Pay at pickup / in person'}</option></select></label>
        <label className="wf-field"><span>{lang==='es'?'Pago de reservaciones':'Booking payments'}</span><select value={payments.bookingPayment} onChange={(event)=>patchPayments({bookingPayment:event.target.value as 'full'|'deposit'|'in_person'})}><option value="full">{lang==='es'?'Pago completo para confirmar':'Full payment to confirm'}</option><option value="deposit">{lang==='es'?'Depósito para confirmar':'Deposit to confirm'}</option><option value="in_person" disabled={!payments.methods.inPerson}>{lang==='es'?'Reservar y pagar presencial':'Book and pay in person'}</option></select></label>
        {payments.bookingPayment==='deposit' && <label className="wf-field"><span>{lang==='es'?'Depósito requerido':'Required deposit'}</span><select value={payments.bookingDepositPercent} onChange={(event)=>patchPayments({bookingDepositPercent:Number(event.target.value)})}>{[10,20,25,30,50].map((value)=><option key={value} value={value}>{value}%</option>)}</select></label>}
      </div>

      <div className="wf-payment-extras">
        <Toggle label={lang==='es'?'Enviar recibo al comprador':'Send customer receipt'} checked={payments.sendCustomerReceipt} onChange={(value)=>patchPayments({sendCustomerReceipt:value})} />
        <Toggle label={lang==='es'?'Permitir propinas':'Allow tips'} checked={payments.allowTips} onChange={(value)=>patchPayments({allowTips:value})} />
      </div>

      {!payments.methods.stripe && !payments.methods.ath && !payments.methods.inPerson && <div className="wf-checkout-warning">{lang==='es'?'Selecciona al menos un método de pago para el website del negocio.':'Select at least one payment method for the business website.'}</div>}
      <div className="wf-hours-note"><strong>{lang==='es'?'Configuración segura':'Secure setup'}</strong><span>{lang==='es'?'Stripe Connect recopilará identidad, banco y datos fiscales en sus propias pantallas. ATH Móvil se completa desde el portal. WebFactory nunca guarda contraseñas ni llaves bancarias.':'Stripe Connect collects identity, banking, and tax details on Stripe screens. ATH Móvil setup is completed through the portal. WebFactory never stores passwords or banking keys.'}</span></div>
    </div>
  )
}

function FinalStep({state,setStep,lang,complimentaryInviteToken,trialInviteToken,onPoliciesChange,onCatalogChange,invitationBlocked=false,temporary}:{state:BuilderState;setStep:(step:number)=>void;lang:Language;complimentaryInviteToken:string;trialInviteToken:string;onPoliciesChange:(value:{privacy:string;terms:string;refund:string})=>void;onCatalogChange:(catalog:CatalogItem[])=>void;invitationBlocked?:boolean;temporary?:{draftId:string;prepareAssets:()=>Promise<BuilderState>;onCreated:()=>void;onFinalizing:(value:boolean)=>void}}) {
  const practice=usePractice(),fetch=useWorkspaceFetch()
  const policies=state.business.policies||{privacy:'',terms:'',refund:''}
  const setPolicies=onPoliciesChange
  const [review,setReview]=useState({termsAccepted:false,contentReviewed:false,policiesReviewed:false})
  useEffect(()=>{setReview({termsAccepted:false,contentReviewed:false,policiesReviewed:false})},[state])
  const commerceEnabled=state.features.cart!==false||state.features.bookings
  const policiesReady=(!(commerceEnabled||state.features.form)||Boolean(policies.privacy.trim()))&&(!commerceEnabled||Boolean(policies.terms.trim()&&policies.refund.trim()))
  const reviewReady=Object.values(review).every(Boolean)&&policiesReady
  const [checkoutError,setCheckoutError] = useState('')
  const [checkingOut,setCheckingOut] = useState(false)
  const [created,setCreated] = useState<{portalUrl:string;publicUrl:string}|null>(null)
  const appointmentServices = state.catalog.filter((item)=>item.requiresAppointment)
  const bookingSetupReady = !state.features.bookings || appointmentServices.every(service=>state.team.some(employee=>employee.serviceIds.includes(service.id)))
  const hoursReady=Object.values(state.hours).every(day=>!day.enabled||Boolean(day.open&&day.close&&day.open<day.close))&&state.team.every(member=>!member.schedule||Object.entries(member.schedule).every(([day,work])=>!work.enabled||Boolean(work.open&&work.close&&work.open<work.close&&state.hours[day]?.enabled&&work.open>=state.hours[day].open&&work.close<=state.hours[day].close)))
  const enabledFeatures = Object.values(state.features).filter(Boolean).length
  const missingUpload = !temporary&&(Boolean(state.business.logo && !state.business.logoAssetKey) ||
    state.catalog.some((item)=>Boolean(item.image && !item.imageAssetKey)))
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(state.business.email.trim())
  const customerReady = Boolean(state.business.name.trim() && state.business.contactName.trim() && emailValid)
  const paymentReady = Object.values(state.payments.methods).some(Boolean)
  const selectedTemplate = templateConfigs.find((template)=>template.slug===state.design.templateSlug)
  const coverageReady=!missingServiceArea(state.business)
  const canCheckout = Boolean(coverageReady && !practice && !invitationBlocked && customerReady && paymentReady && state.business.slug.trim() && !missingUpload && !checkingOut && reviewReady && bookingSetupReady && hoursReady && extrasReady(state.catalog))

  const startCheckout = async () => {
    if (practice || !canCheckout) return
    setCheckingOut(true)
    temporary?.onFinalizing(true)
    setCheckoutError('')
    try {
      const finalState=temporary?await temporary.prepareAssets():state
      const {logo,hero,gallery,...business} = finalState.business
      const catalog = finalState.catalog.map(({image,...item})=>item)
      const draftId=temporary?.draftId||getDraftId()
      const result = await requestJson('/.netlify/functions/request-saas-site',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
          draftId,
          slug:state.business.slug,
          locale:lang,
          complimentaryInviteToken,
          trialInviteToken,
          publicationReview:{...review,version:'2026-10-02'},
          orderData:{
            client:{
              name:state.business.contactName,
              email:state.business.email,
              phone:state.business.phone,
            },
            business:{...business,policies},
            design:state.design,
            features:state.features,
            catalog,
            team:finalState.team.map(({photoUrl,...member})=>member),
            music:finalState.musicDraftAssets,
            hours:state.hours,
            payments:state.payments,
          },
        }),
      },{fetcher:fetch,requireOk:true})
      if(!result.siteId||!result.portalUrl)throw Error(lang==='es'?'Falta confirmar la creación. Intenta de nuevo.':'Creation could not be confirmed. Try again.')
      setCreated({portalUrl:result.portalUrl,publicUrl:result.publicUrl})
      await temporary?.onCreated()
      feedback.success()
      try{const context=JSON.stringify({siteId:result.siteId,draftId,name:state.business.contactName,email:state.business.email,registrationRequired:result.registrationRequired!==false,expiresAt:Date.now()+86400000});sessionStorage.setItem('wf-business-onboarding',context);localStorage.setItem('wf-business-onboarding',context)}catch{}
      window.location.assign(result.portalUrl)
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : (lang==='es'?'No se pudo crear tu acceso.':'Your access could not be created.'))
      feedback.error()
      setCheckingOut(false)
      temporary?.onFinalizing(false)
    }
  }

  return (
    <div className="wf-step-content">
      <div className="wf-step-intro">{practice&&<small>{lang==='es'?'PASO 8':'STEP 8'}</small>}<h3>{lang==='es'?'Tu configuración está lista para activar.':'Your setup is ready to activate.'}</h3><p>{complimentaryInviteToken?(lang==='es'?'Tu invitación gratuita está activa. Completa el Builder para crear tu website con acceso complimentary.':'Your complimentary invitation is active. Complete the Builder to create your website with complimentary access.'):(lang==='es'?`Recibirás acceso privado para iniciar tu prueba gratuita de ${trialDays} días. No se solicita tarjeta.`:`You will receive private access to start your free ${trialDays}-day trial. No card is required.`)}</p></div>
      <div className="wf-review-grid">
        <article><span>{lang==='es'?'Negocio':'Business'}</span><strong>{state.business.name}</strong><small>{state.business.category}</small><button onClick={()=>setStep(0)}>{lang==='es'?'Editar':'Edit'}</button></article>
        <article><span>{lang==='es'?'Diseño':'Design'}</span><strong>{selectedTemplate ? `${selectedTemplate.category} — ${selectedTemplate.name}` : (lang==='es'?'Personalizado por WebFactory':'Custom by WebFactory')}</strong><small>{state.design.style}</small><div><i style={{background:state.design.primary}}/><i style={{background:state.design.secondary}}/></div><button onClick={()=>setStep(1)}>{lang==='es'?'Editar':'Edit'}</button></article>
        <article><span>{lang==='es'?'Funciones':'Features'}</span><strong>{enabledFeatures} {lang==='es'?'activas':'active'}</strong><small>{lang==='es'?'Premium durante la prueba':'Premium during the trial'}</small><button onClick={()=>setStep(2)}>{lang==='es'?'Editar':'Edit'}</button></article>
        <article><span>{lang==='es'?'Catálogo':'Catalog'}</span><strong>{state.catalog.length} {lang==='es'?'elementos':'items'}</strong><small>{appointmentServices.length} {lang==='es'?'con reservación':'with booking'}</small><button onClick={()=>setStep(3)}>{lang==='es'?'Editar':'Edit'}</button></article>
        <article><span>{lang==='es'?'Equipo':'Team'}</span><strong>{state.team.length} {lang==='es'?'empleados':'team members'}</strong><small>Service + Employee</small><button onClick={()=>setStep(4)}>{lang==='es'?'Editar':'Edit'}</button></article>
        <article><span>{lang==='es'?'Horarios':'Hours'}</span><strong>{Object.values(state.hours).filter((day)=>day.enabled).length} {lang==='es'?'días abiertos':'open days'}</strong><small>{lang==='es'?'Disponibilidad general':'General availability'}</small><button onClick={()=>setStep(5)}>{lang==='es'?'Editar':'Edit'}</button></article>
        <article><span>{lang==='es'?'Pagos del website':'Website payments'}</span><strong>{Object.values(state.payments.methods).filter(Boolean).length} {lang==='es'?'métodos':'methods'}</strong><small>{state.payments.bookingPayment==='deposit'?`${state.payments.bookingDepositPercent}% ${lang==='es'?'depósito para citas':'booking deposit'}`:state.payments.bookingPayment}</small><button onClick={()=>setStep(6)}>{lang==='es'?'Editar':'Edit'}</button></article>
      </div>
      <FoodExtras state={state} lang={lang} start={!extrasReady(state.catalog)} busy={checkingOut} onChange={onCatalogChange}/>
      <section className="wf-publication-review">
        <h4>{lang==='es'?'Revisión antes de publicar':'Review before publication'}</h4>
        <p>{lang==='es'?'Añade las políticas de tu negocio. Se mostrarán a tus clientes en tu página y junto a los formularios y pagos. Define tus reglas reales de cancelación, devolución y tratamiento de datos.':'Add your business policies. Customers will see them on your website and beside forms and payments. Describe your actual cancellation, return, and data handling rules.'}</p>
        {(['privacy','terms','refund'] as const).map(key=><label className="wf-field" key={key}><span>{key==='privacy'?(lang==='es'?'Privacidad del negocio':'Business privacy notice'):key==='terms'?(lang==='es'?'Términos de compra y servicio':'Purchase and service terms'):(lang==='es'?'Devoluciones, cancelaciones y depósitos':'Returns, cancellations and deposits')}</span><textarea rows={4} maxLength={12000} value={policies[key]} readOnly={Boolean(temporary)} onChange={e=>setPolicies({...policies,[key]:e.target.value})}/></label>)}
        <label className="wf-review-check"><input type="checkbox" checked={review.contentReviewed} onChange={e=>setReview({...review,contentReviewed:e.target.checked})}/><span>{lang==='es'?'Revisé los datos, precios y afirmaciones; tengo derechos sobre las fotos, el logo y la música adjunta. No publiqué reseñas ficticias como reales.':'I reviewed the details, prices, and claims; I have rights to the photos, logo and attached music. I have not presented fictional reviews as real.'}</span></label>
        <label className="wf-review-check"><input type="checkbox" checked={review.policiesReviewed} onChange={e=>setReview({...review,policiesReviewed:e.target.checked})}/><span>{lang==='es'?'Las políticas corresponden a mi negocio y revisé su uso de datos, pagos y cancelaciones.':'The policies apply to my business and I reviewed its data use, payments, and cancellation rules.'}</span></label>
        <label className="wf-review-check"><input type="checkbox" checked={review.termsAccepted} onChange={e=>setReview({...review,termsAccepted:e.target.checked})}/><span>{lang==='es'?'Acepto los':'I accept the'} <a href="/terms" target="_blank" rel="noreferrer">{lang==='es'?'Términos de WebFactory':'WebFactory Terms'}</a> {lang==='es'?'y soy un adulto autorizado para representar este negocio.':'and am an adult authorized to represent this business.'} <a href="/privacy" target="_blank" rel="noreferrer">{lang==='es'?'Privacidad':'Privacy'}</a> · <a href="/refund-policy" target="_blank" rel="noreferrer">{lang==='es'?'Reembolsos':'Refunds'}</a></span></label>
        {!policiesReady&&<p>{lang==='es'?'Completa privacidad para formularios; añade términos y cancelaciones para ventas o reservaciones.':'Complete privacy for forms; add terms and cancellation rules for sales or bookings.'}</p>}
      </section>
      {!customerReady && <div className="wf-checkout-warning">{lang==='es'?'Completa el nombre del cliente, nombre del negocio y un email válido.':'Enter the customer name, business name, and a valid email.'}</div>}
      {!state.business.slug.trim() && <div className="wf-checkout-warning">{lang==='es'?'Escoge el enlace preferido de tu website.':'Choose your preferred website link.'}</div>}
      {!paymentReady && <div className="wf-checkout-warning">{lang==='es'?'Selecciona al menos un método de pago para la página del negocio.':'Select at least one payment method for the business page.'}</div>}
      {!coverageReady&&<div className="wf-checkout-warning" role="alert">{lang==='es'?'Selecciona al menos un municipio en la cobertura del negocio.':'Select at least one municipality in the business service area.'}</div>}
      {!bookingSetupReady && <div className="wf-checkout-warning" role="alert">{lang==='es'?'Asigna un profesional a cada servicio con cita en Equipo antes de activar las reservaciones.':'Assign a professional to each appointment service in Team before activating bookings.'}</div>}
      {!hoursReady&&<div className="wf-checkout-warning" role="alert">{lang==='es'?'Revisa los horarios: el cierre debe ser posterior a la apertura y cada empleado debe trabajar dentro del horario del negocio.':'Review the schedules: closing must follow opening, and employee hours must fit within business hours.'}</div>}
      {!extrasReady(state.catalog)&&<div className="wf-checkout-warning" role="alert">{lang==='es'?'Confirma el precio de cada extra en «Ingredientes y extras», o quítalo.':'Confirm the price of each extra under “Ingredients and extras”, or remove it.'}</div>}
      {missingUpload && <div className="wf-checkout-warning">{lang==='es'?'Hay imágenes todavía sin guardar. Vuelve a cargarlas antes de crear tu acceso.':'Some images are not saved yet. Upload them again before creating your access.'}</div>}
      <section className="wf-after-payment" aria-labelledby="wf-after-payment-title">
        <header>
          <small>{lang==='es'?'INCLUIDO CON TU CUENTA':'INCLUDED WITH YOUR ACCOUNT'}</small>
          <h4 id="wf-after-payment-title">{lang==='es'?'Tu portal y las integraciones están incluidos.':'Your portal and integrations are included.'}</h4>
          <p>{complimentaryInviteToken?(lang==='es'?'El acceso complimentary se activa automáticamente cuando terminas de crear tu website.':'Complimentary access is activated automatically when you finish creating your website.'):(lang==='es'?'El trial comienza solamente cuando entras a tu portal y lo activas.':'Your trial starts only when you enter your portal and activate it.')}</p>
        </header>
        <div>
          <article><em>01</em><strong>{lang==='es'?'Acceso seguro':'Secure access'}</strong><span>{lang==='es'?'Completarás tu registro con una contraseña y confirmarás tu correo. Si ya tienes cuenta, inicia sesión.':'Complete registration with a password and verify your email. If you already have an account, sign in.'}</span></article>
          <article><em>02</em><strong>{lang==='es'?'Conecta tus cuentas':'Connect your accounts'}</strong><span>{lang==='es'?'Desde tu acceso privado podrás conectar Stripe y autorizar Google Calendar en sus pantallas oficiales.':'From your private portal, connect Stripe and authorize Google Calendar on their official screens.'}</span></article>
          <article><em>03</em><strong>{lang==='es'?'Administra tu página':'Manage your page'}</strong><span>{lang==='es'?'Podrás cambiar productos, servicios, precios, empleados, horarios y reglas sin solicitar otro deployment.':'Change products, services, prices, team members, hours, and rules without requesting another deployment.'}</span></article>
        </div>
        <p className="wf-after-payment-security">{lang==='es'?'WebFactory nunca te pedirá contraseñas, códigos de seguridad, datos bancarios ni llaves secretas.':'WebFactory will never ask for passwords, security codes, bank details, or secret keys.'}</p>
      </section>
      {created ? <div className="wf-checkout-placeholder success"><div><small>{lang==='es'?'ACCESO PREPARADO':'ACCESS READY'}</small><strong>{lang==='es'?'Completa tu registro':'Complete registration'}</strong><span>{lang==='es'?`Completa tu registro o inicia sesión y activa los ${trialDays} días gratis cuando estés listo.`:`Complete registration or sign in and activate the free ${trialDays} days when you are ready.`}</span></div><a className="wf-builder-access-link" href={created.portalUrl}>{lang==='es'?'Abrir portal administrativo':'Open administrative portal'}</a></div> : <div className="wf-checkout-placeholder">
        <div><small>{lang==='es'?'SIGUIENTE ETAPA':'NEXT STEP'}</small><strong>{complimentaryInviteToken?(lang==='es'?'Crear website con acceso gratuito':'Create website with complimentary access'):(lang==='es'?`Crear acceso · ${trialDays} días gratis`:`Create access · ${trialDays} days free`)}</strong><span>{complimentaryInviteToken?(lang==='es'?'No se requiere suscripción mientras el acceso complimentary permanezca activo.':'No subscription is required while complimentary access remains active.'):(lang==='es'?'Activa la prueba desde tu portal. Al terminar, elige Básico, Standard o Premium.':'Activate the trial from your portal. When it ends, choose Basic, Standard or Premium.')}</span></div>
        <button disabled={!canCheckout} onClick={startCheckout}>{checkingOut?(lang==='es'?'Preparando acceso…':'Preparing access…'):(lang==='es'?'Crear mi cuenta':'Create my account')}</button>
      </div>}
      {checkoutError && <div className="wf-checkout-warning error">{checkoutError}</div>}
    </div>
  )
}

export default function WebFactoryBuilder({lang,editing}:{lang:Language;editing?:BuilderEditing}) {
  const practice=usePractice(),fetch=useWorkspaceFetch()
  const [pendingUploads,setPendingUploads]=useState(0)
  const activeUploads=useRef(new Set<AbortController>())
  useEffect(()=>()=>{for(const controller of activeUploads.current)controller.abort();activeUploads.current.clear()},[])
  const uploadScope:PendingUploads={
    busy:pendingUploads>0,
    begin:()=>{const controller=new AbortController();activeUploads.current.add(controller);setPendingUploads(activeUploads.current.size);return controller},
    finish:controller=>{if(activeUploads.current.delete(controller))setPendingUploads(activeUploads.current.size)}
  }
  const [publishError,setPublishError]=useState('')
  const [published,setPublished]=useState(false)
  const [state,setState] = useState<BuilderState>(() => {
    if(editing)return structuredClone(editing.initialState)
    if(practice){
      const saved=practice.ui.builder
      return saved ? {...structuredClone(initialState),...saved} : {...structuredClone(initialState),business:{...structuredClone(initialState.business),name:'Practice business',nameEn:'Practice business',nameEs:'Negocio de práctica',slug:'practice-business',contactName:'Practice / Práctica',email:'practice@example.invalid',logo:'',hero:'',gallery:[],logoAssetKey:'',heroAssetKey:'',galleryAssets:[]},design:{...initialState.design,primary:practice.site.design.primary,secondary:practice.site.design.secondary},catalog:practice.site.catalog,team:practice.site.employees}
    }
    const draft=structuredClone(initialState)
    // The owner has not confirmed operating hours or payment preferences yet.
    draft.hours=Object.fromEntries(Object.entries(draft.hours).map(([day,value])=>[day,{...value,enabled:false}]))
    draft.payments={...draft.payments,methods:{stripe:false,ath:false,inPerson:false},inPerson:{instructions:''},bookingPayment:'in_person',productPayment:'in_person'}
    draft.features={...draft.features,stripe:false,ath:false,inPersonPayments:false}
    return draft
  })
  const simplified=!editing&&!practice
  const temporaryDraftId=useRef(crypto.randomUUID())
  const [reviewSection,setReviewSection]=useState('')
  const [step,setStep] = useState<number>(()=>{if(editing)return 0;if(practice)return practice.ui.builderStep||0;return 0})
  useEffect(()=>{if(editing)return;if(practice){practice.setUi('builderStep',step);return}},[practice,step])
  const [mobileView,setMobileView] = useState<'edit'|'preview'>('edit')
  const [device,setDevice] = useState<Device>(() => ['desktop','tablet','mobile'].includes(practice?.ui['builder-device']?.device)?practice!.ui['builder-device'].device:window.matchMedia('(max-width: 767px)').matches ? 'mobile' : window.matchMedia('(max-width: 1023px)').matches ? 'tablet' : 'desktop')
  const [deviceSelection,setDeviceSelection]=useState(0)
  useEffect(()=>{if(deviceSelection>0)practice?.setUi('builder-device',{device})},[practice,device,deviceSelection])
  const [onboardingResume]=useState(()=>{if(editing||practice)return false;try{const pending=JSON.parse(localStorage.getItem('wf-business-onboarding')||'null');return Boolean(pending?.expiresAt>Date.now()&&pending.siteId)}catch{return false}})
  const [saved,setSaved] = useState(false)
  const draftError=false
  const [complimentaryInviteToken,setComplimentaryInviteToken] = useState('')
  const [complimentaryInviteError,setComplimentaryInviteError] = useState('')
  const [trialInviteToken,setTrialInviteToken] = useState('')
  const [invitationPending,setInvitationPending]=useState(()=>!editing&&!practice&&(new URLSearchParams(location.search).has('complimentary_invite')||new URLSearchParams(location.search).has('trial_invite')))

  useEffect(()=>{
    if(practice||editing)return
    const params = new URLSearchParams(window.location.search)
    const templateSlug = params.get('template') || ''
    const template = templateConfigs.find((entry)=>entry.slug===templateSlug)
    if (template) {
      setState(current=>startFromTemplate(current,template.slug,params.get('estilo')||undefined))
      setStep(0)
    }
    const inviteToken = params.get('complimentary_invite') || ''
    if (inviteToken) {
      fetch('/.netlify/functions/complimentary-invite-status?token='+encodeURIComponent(inviteToken),{cache:'no-store'})
        .then(async(response)=>{const result=await response.json();if(!response.ok||!result.valid)throw new Error(lang==='es'?'La invitación gratuita es inválida o expiró.':'The complimentary invitation is invalid or expired.');setComplimentaryInviteToken(inviteToken);setState((current)=>({...current,business:{...current.business,email:result.email}}))})
        .catch((error)=>setComplimentaryInviteError(error instanceof Error?error.message:String(error))).finally(()=>setInvitationPending(false))
      return
    }
    const trialToken = params.get('trial_invite') || ''
    if (!trialToken) return
    fetch('/.netlify/functions/trial-invite-status?token='+encodeURIComponent(trialToken),{cache:'no-store'})
      .then(async(response)=>{const result=await response.json();if(!response.ok||!result.valid)throw new Error(lang==='es'?'La invitación de prueba es inválida o expiró.':'The trial invitation is invalid or expired.');setTrialInviteToken(trialToken);setState((current)=>({...current,business:{...current.business,email:result.email}}))})
      .catch((error)=>setComplimentaryInviteError(error instanceof Error?error.message:String(error))).finally(()=>setInvitationPending(false))
  },[])

  useLayoutEffect(()=>{if(editing)return;if(practice){practice.setUi('builder',state);setSaved(true)}},[state])
  useEffect(()=>{if(!simplified)return;try{localStorage.removeItem(STORAGE_KEY);localStorage.removeItem(DRAFT_ID_KEY);sessionStorage.removeItem('wf-builder-step')}catch{}},[simplified])

  const dirty=useUnsavedChanges(editing?state:undefined,editing?.revision,original=>setState(original),lang,editing?.initialState)
  const publish=async()=>{
    if(!editing||practice||pendingUploads||editing.saving)return
    setPublishError('');setPublished(false)
    try{const next=await editing.publish(state);setState(next);setPublished(true)}
    catch(error){setPublishError(error instanceof Error?error.message:String(error))}
  }

  const labels = lang==='es'
    ? ['Negocio','Diseño','Funciones','Catálogo','Equipo','Horarios','Pagos','Preview']
    : ['Business','Design','Features','Catalog','Team','Hours','Payments','Preview']

  const visibleSteps=simplified?[{index:0,label:lang==='es'?'Tu negocio':'Your business'},{index:7,label:lang==='es'?'Revisar y crear':'Review and create'}]:labels.map((label,index)=>({index,label}))
  const visibleIndex=simplified?(step===0?0:1):step
  const completion=Math.round(((visibleIndex+1)/visibleSteps.length)*100)
  const openSection=(index:number)=>{if(!simplified){setStep(index);return}setStep(7);setReviewSection(String(index))}
  const moveStep=(direction:number)=>{setStep(simplified?(direction>0?7:0):Math.min(labels.length-1,Math.max(0,step+direction)));setReviewSection('')}


  const reset = () => {
    if (!window.confirm(lang==='es'?'¿Reiniciar la configuración del Builder?':'Reset Builder configuration?')) return
    if(editing){setState(structuredClone(editing.initialState));setStep(0);setPublished(false);return}
    if(practice){setState({...structuredClone(initialState),business:{...initialState.business,name:'Practice business',nameEn:'Practice business',nameEs:'Negocio de práctica',email:'practice@example.invalid'}});setStep(0);return}
    setState(initialState)
    localStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem(DRAFT_ID_KEY)
    localStorage.removeItem('wf-business-onboarding')
    sessionStorage.removeItem('wf-business-onboarding')
    setStep(0)
  }

  const chosenTemplate=simplified&&templateConfigs.some(entry=>entry.slug===new URLSearchParams(location.search).get('template'))
  if(simplified)return <FactoryConversation chosenTemplate={chosenTemplate?{change:startFromTemplate}:undefined} draftId={temporaryDraftId} state={state} setState={setState} lang={lang} lockedEmail={Boolean(complimentaryInviteToken||trialInviteToken)} blocked={invitationPending||Boolean(complimentaryInviteError)} upload={(file,id)=>uploadOrderAsset(file,id,false,temporaryDraftId.current)}
    notice={<>{complimentaryInviteError&&<p role="alert">{complimentaryInviteError}</p>}{onboardingResume&&<a href="/client-admin?onboarding=1">{lang==='es'?'Continuar registro existente':'Continue existing registration'}</a>}{(complimentaryInviteToken||trialInviteToken)&&<p className="wf-invite-banner">{lang==='es'?'Invitación activa.':'Invitation active.'}</p>}</>}
    preview={<Preview state={chosenTemplate&&!state.business.name?{...state,business:{...state.business,name:lang==='es'?'Tu negocio':'Your business',nameEs:'Tu negocio',nameEn:'Your business'}}:state} device={device} lang={lang}/>}
    previewControls={<FactoryDeviceControls lang={lang} device={device} onDevice={setDevice}/>}
    renderReview={({language,prepareAssets,onBack,onCreated,onFinalizing})=><FinalStep state={state} setStep={onBack} lang={language} complimentaryInviteToken={complimentaryInviteToken} trialInviteToken={trialInviteToken} invitationBlocked={invitationPending||Boolean(complimentaryInviteError)} onPoliciesChange={()=>{}} onCatalogChange={catalog=>setState(current=>({...current,catalog}))} temporary={{draftId:temporaryDraftId.current,prepareAssets,onCreated,onFinalizing}}/>}/>
  const stepContents = [
    <BusinessStep key="business" state={state} setState={setState} lang={lang} lockedEmail={complimentaryInviteToken||trialInviteToken?state.business.email:undefined}/>,
    <DesignStep key="design" state={state} setState={setState} lang={lang}/>,
    <FeaturesStep key="features" state={state} setState={setState} lang={lang}/>,
    <CatalogStep key="catalog" state={state} setState={setState} lang={lang}/>,
    <TeamStep key="team" state={state} setState={setState} lang={lang}/>,
    <HoursStep key="hours" state={state} setState={setState} lang={lang}/>,
    <PaymentsStep key="payments" state={state} setState={setState} lang={lang}/>,
    editing?<div className="wf-step-content" key="publish">
      <h3>{lang==='es'?'Revisa y publica tus cambios':'Review and publish your changes'}</h3>
      <p>{lang==='es'?'Revisa la vista previa. Guardar actualizará este mismo negocio; no creará una cuenta ni una suscripción.':'Review the preview. Saving updates this business without creating an account or subscription.'}</p>
      <p>{state.business.name} · {state.catalog.length} {lang==='es'?'productos y servicios':'products and services'} · {state.team.length} {lang==='es'?'profesionales':'professionals'}</p>
      <label className="wf-field"><span>{lang==='es'?'Política de privacidad':'Privacy policy'}</span><textarea value={state.business.policies?.privacy||''} onChange={e=>setState(current=>({...current,business:{...current.business,policies:{privacy:e.target.value,terms:current.business.policies?.terms||'',refund:current.business.policies?.refund||''}}}))}/></label>
      <label className="wf-field"><span>{lang==='es'?'Términos y condiciones':'Terms and conditions'}</span><textarea value={state.business.policies?.terms||''} onChange={e=>setState(current=>({...current,business:{...current.business,policies:{privacy:current.business.policies?.privacy||'',terms:e.target.value,refund:current.business.policies?.refund||''}}}))}/></label>
      <label className="wf-field"><span>{lang==='es'?'Política de reembolso':'Refund policy'}</span><textarea value={state.business.policies?.refund||''} onChange={e=>setState(current=>({...current,business:{...current.business,policies:{privacy:current.business.policies?.privacy||'',terms:current.business.policies?.terms||'',refund:e.target.value}}}))}/></label>
      <FoodExtras state={state} lang={lang} start={!extrasReady(state.catalog)} busy={editing.saving} onChange={catalog=>setState(current=>({...current,catalog}))}/>
      <button className="btn primary wf-builder-publish" disabled={!extrasReady(state.catalog)||Boolean(practice)||pendingUploads>0||editing.saving||!dirty} onClick={()=>void publish()}>{editing.saving?(lang==='es'?'Publicando…':'Publishing…'):pendingUploads?(lang==='es'?'Subiendo imágenes…':'Uploading images…'):(lang==='es'?'Guardar y publicar':'Save and publish')}</button>
      {publishError&&<p role="alert">{publishError}</p>}{published&&<p role="status">{lang==='es'?'Cambios publicados.':'Changes published.'}</p>}
      <a href={editing.publicUrl} target="_blank" rel="noreferrer">{lang==='es'?'Ver website publicado':'View published website'}</a>
    </div>:<FinalStep key="preview" state={state} setStep={openSection} lang={lang} complimentaryInviteToken={complimentaryInviteToken} trialInviteToken={trialInviteToken} invitationBlocked={invitationPending||Boolean(complimentaryInviteError)} onCatalogChange={catalog=>setState(current=>({...current,catalog}))} onPoliciesChange={policies=>setState(current=>({...current,business:{...current.business,policies}}))}/>,
  ]
  const stepContent=simplified?(step===0?<BusinessBasics state={state} setState={setState} lang={lang} lockedEmail={Boolean(complimentaryInviteToken||trialInviteToken)}/>:<div className="wf-simplified-review">
    <h3>{lang==='es'?'Revisa y crea tu página':'Review and create your website'}</h3>
    <p>{lang==='es'?'Abre solo las secciones que necesites modificar. La vista previa usa tu plantilla real.':'Open only the sections you need to edit. The preview uses your actual template.'}</p>
    {[0,1,2,3,4,5,6].map(index=><details key={index} className="wf-builder-disclosure" open={reviewSection===String(index)} onToggle={e=>{if(e.currentTarget.open)setReviewSection(String(index));else setReviewSection(current=>current===String(index)?'':current)}}><summary>{labels[index]}</summary>{stepContents[index]}</details>)}
    {stepContents[7]}
  </div>):stepContents[step]

  return (
    <EditingContext.Provider value={editing}><PendingUploadsContext.Provider value={uploadScope}><div className={"wf-builder-app wf-experience"+(simplified?" wf-simplified-builder":"")} data-mobile-view={mobileView}>
      <div className="wf-builder-topbar">
        <div>
          <span>WEBFACTORY BUILDER</span>
          <strong>{editing?(lang==='es'?'REDISEÑO — VISTA PREVIA':'REDESIGN — PREVIEW'):(lang==='es'?'PREVIEW — NO PUBLICADO':'PREVIEW — NOT PUBLISHED')}</strong>
        </div>
        <div className="wf-builder-status">
          <span role="status" className={saved?'saved':''}>{editing?(dirty?(lang==='es'?'Cambios sin publicar':'Unpublished changes'):(lang==='es'?'Sin cambios pendientes':'No pending changes')):saved?(lang==='es'?'✓ Borrador guardado':'✓ Draft saved'):draftError?(lang==='es'?'No se pudo guardar el borrador en este dispositivo. Mantén esta página abierta.':'Could not save this draft on this device. Keep this page open.'):(lang==='es'?'Guardando borrador…':'Saving draft…')}</span>
          <button disabled={editing?.saving||pendingUploads>0} onClick={reset}>{lang==='es'?'Reiniciar':'Reset'}</button>
        </div>
      </div>

      <div className="wf-builder-progress" role="progressbar" aria-label={lang==='es'?'Progreso de configuración':'Setup progress'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={completion}><i style={{transform:`scaleX(${completion/100})`}} /></div>

      <div className="wf-builder-view-switch" role="group" aria-label={lang==='es'?'Vista de trabajo':'Workspace view'}>
        <button type="button" aria-pressed={mobileView==='edit'} onClick={()=>setMobileView('edit')}>{lang==='es'?'Editar':'Edit'}</button>
        <button type="button" aria-pressed={mobileView==='preview'} onClick={()=>setMobileView('preview')}>{lang==='es'?'Vista previa':'Preview'}</button>
      </div>
      <div className="wf-builder-workspace" inert={editing?.saving||undefined}>
        <aside className="wf-builder-nav" aria-label={lang==='es'?'Pasos de configuración':'Setup steps'}>
          {visibleSteps.map(({label,index},position)=>(
            <button key={label} aria-current={step===index?'step':undefined} className={step===index?'selected':''} onClick={()=>setStep(index)}>
              <b>{position+1}</b><span>{label}</span>{index<step&&<em>✓</em>}
            </button>
          ))}
        </aside>

        <section className="wf-builder-panel">
          <div className="wf-setup-guidance">
            <div><small>{lang==='es'?'CONFIGURACIÓN GUIADA':'GUIDED SETUP'}</small><strong>{visibleSteps[visibleIndex].label}</strong></div>
            <span>{completion}%</span>
          </div>
          {(complimentaryInviteToken||trialInviteToken)&&<div className="wf-invite-banner"><strong>{complimentaryInviteToken?(lang==='es'?'Acceso complimentary activo':'Complimentary access active'):(lang==='es'?'Invitación de prueba activa':'Trial invitation active')}</strong><span>{complimentaryInviteToken?(lang==='es'?'Completa el Builder usando el email invitado. No se cobrará suscripción mientras este acceso permanezca activo.':'Complete the Builder using the invited email. No subscription will be charged while this access remains active.'):(lang==='es'?'Completa el Builder con el email invitado. Puedes activar la prueba sin tarjeta desde tu portal.':'Complete the Builder with the invited email. Activate your trial from the portal without a card.')}</span></div>}{complimentaryInviteError&&<div className="wf-checkout-warning error">{complimentaryInviteError}</div>}{onboardingResume&&<a className="wf-builder-access-link" href="/client-admin?onboarding=1">{lang==='es'?'Continuar el registro de tu negocio':'Continue your business registration'}</a>}<BuilderAiAssistant preserveExisting={Boolean(editing)} defaultOpen={simplified&&step===0} lockedEmail={Boolean(complimentaryInviteToken||trialInviteToken)} state={state} setState={setState} lang={lang}/>
          {stepContent}
          <div className="wf-builder-navigation">
            <button className="secondary" disabled={step===0} onClick={()=>moveStep(-1)}>← {lang==='es'?'Atrás':'Back'}</button>
            <span>{lang==='es'?'Paso':'Step'} {visibleIndex+1} {lang==='es'?'de':'of'} {visibleSteps.length}</span>
            <button className="primary" disabled={step===labels.length-1} onClick={()=>moveStep(1)}>{lang==='es'?'Continuar':'Continue'} →</button>
          </div>
        </section>

        <section className="wf-live-panel">
          <header>
            <div className="wf-device-switcher" role="group" aria-label={lang==='es'?'Dispositivo del preview':'Preview device'}>
              {(['desktop','tablet','mobile'] as Device[]).map((value)=>(
                <button key={value} className={device===value?'selected':''} aria-pressed={device===value} onClick={()=>{setDevice(value);if(practice)setDeviceSelection(current=>current+1)}}>
                  {value==='desktop'?'▱':value==='tablet'?'▯':'▯'} <span>{lang==='es'?({desktop:'escritorio',tablet:'tableta',mobile:'móvil'} as Record<Device,string>)[value]:value}</span>
                </button>
              ))}
            </div>
            {!editing&&<strong>{lang==='es'?'Desde ':'From '}{PRICE} / {lang==='es'?'mes':'month'}</strong>}
          </header>
          <div className="wf-preview-context"><span>{templateConfigs.find(template=>template.slug===state.design.templateSlug)?.name || (lang==='es'?'Diseño personalizado':'Custom design')}</span><small>{device==='mobile'?'390':device==='tablet'?'768':'1280'} px · {lang==='es'?'Vista previa':'Preview'}</small></div>
          <div className="wf-live-stage">
            <Preview state={state} device={device} lang={lang}/>
          </div>
        </section>
      </div>
    </div></PendingUploadsContext.Provider></EditingContext.Provider>
  )
}

