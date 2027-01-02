import {RestaurantMotion,useRestaurantMotion} from './RestaurantMotion'
import { motion } from 'framer-motion'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react'
import type { TemplateConfig, TemplateItem } from './templateData'
import type { TemplateLanguage, TemplateUi } from './templateI18n'
import './template-preview.css'
import './template-polish.css'
import './template-evolution.css'
import './template-glass.css'
import './template-team.css'
import './template-sonido-vivo.css'
import {mountAtlas} from './vendor/atlas-runtime.mjs'
import TemplateHighlights from './TemplateHighlights'
import {PlatformHeaderFrame} from './PlatformHeader'
import PublicHeaderMenu from './PublicHeaderMenu'
import {ThemeScope} from './theme'
import './storefront-header.css'
import type {TradeBodyKind} from '../shared/page-styles.mjs'
import {resolveTemplateComposition,type TemplateCompositionSlot} from '../shared/template-composition.mjs'

const TradeBody=lazy(()=>import('./trade-styles/TradeBody'))
const TradeVisit=lazy(()=>import('./trade-styles/TradeBody').then(body=>({default:body.TradeVisit})))

export type PageEdit=(field:string,itemId?:string)=>void
type Props = {
 /** Given when the page has both modes: shows the light and dark control in its menu. */
 appearance?:Appearance
 /** A cover that replaces the standard one. Only design samples use it. */
 cover?:ReactNode;
 /** A trade that sets out its page its own way under the cover. */
 trade?:TradeBodyKind;
 /** Clean highlight cards: their actions appear when a card is opened. */
 cleanHighlights?:boolean;
 /** Opens one product with its sizes and extras. Without it, the whole catalog opens. */
 viewItem?:(item:TemplateItem)=>void; startHref?:string; allowFullscreen?:boolean; storefront?:{siteId:string;slug:string}; featured?:string[]; musicAvailable?:boolean; aboutUrls?:string[]; onPageEdit?:PageEdit;
 config: TemplateConfig; ui: {[K in keyof TemplateUi]: TemplateUi[K] extends string ? string : TemplateUi[K]}; language: TemplateLanguage; setLanguage: (language: TemplateLanguage) => void;
 teamBooking?: boolean; startBooking: (item?: TemplateItem, employeeId?: string) => void; setCatalogOpen: (open: boolean) => void; setCartOpen: (open: boolean) => void;
 cart: Array<{quantity: number}>; contact?: ReactNode; map?: ReactNode; footer?: ReactNode; extraSections?: ReactNode; social?: ReactNode; music?: ReactNode;
 /** Exact data-only manifest: preview draft or server-projected publication. */
 compositionManifest?: unknown;
 catalogEnabled?: boolean; mainClass?: string; hideAbout?:boolean; sectionOrder?: string[]; logoUrl?: string; locationHref?: string; phoneHref?: string;
}
type Appearance={theme:'light'|'dark';setTheme:(theme:'light'|'dark')=>void}
const HeaderAppearance=({appearance,children}:{appearance?:Appearance;children:ReactNode})=>appearance?<ThemeScope {...appearance}>{children}</ThemeScope>:<>{children}</>
/** The product layout. Demo, Builder and live storefront all render this component. */
export default function TemplateLayout({appearance,cover,trade,cleanHighlights,viewItem,startHref,allowFullscreen=false,storefront,featured,musicAvailable,aboutUrls,onPageEdit,config,ui,language,setLanguage,startBooking,teamBooking=false,setCatalogOpen,setCartOpen,cart,contact,map,footer,extraSections,social,music,catalogEnabled=true,mainClass='',hideAbout=false,sectionOrder,logoUrl,locationHref,phoneHref,compositionManifest}: Props) {
 const layers=useRestaurantMotion()??config.motionUrls??(config.slug==='mesa-viva'?{}:null)
 const es=language==='es'
 const editable=(field:string,label:string)=>onPageEdit?{
   role:'button',tabIndex:0,'aria-label':(es?'Editar ':'Edit ')+label,title:label,
   'data-page-edit':field,
   onClick:(event:React.MouseEvent)=>{event.preventDefault();onPageEdit(field)},
   onKeyDown:(event:React.KeyboardEvent)=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onPageEdit(field)}}
 }:undefined
 const storyImage=(index:number)=>aboutUrls?.[index]||config.gallery[index]||config.heroImage
 const manage=(field:string,label:string)=>onPageEdit&&<button className="wf-edit-chip" type="button" onClick={()=>onPageEdit(field)}>{label}</button>
 // The renderer never trusts selector text, source content or executable input.
 // Invalid, stale and legacy manifests render the unchanged template base.
 let composition:ReturnType<typeof resolveTemplateComposition>=null
 try { composition=resolveTemplateComposition(compositionManifest,config.slug) } catch { /* keep native base */ }
 // A composition approved for this page keeps the sections it was made for.
 const body=composition?undefined:trade
 const resourceAttributes=(slot:TemplateCompositionSlot)=>{
   const resource=composition?.sections[slot]
   return resource?{'data-template-composition-style':resource.visualStyle,'data-template-composition-resource':resource.id,
     'data-template-composition-motion':resource.motionPreset}:{}
 }
 const sectionStyle = (key:string): CSSProperties | undefined => sectionOrder ? {order:sectionOrder.includes(key)?sectionOrder.indexOf(key)+2:99} : undefined
 return <>
      <PlatformHeaderFrame className="template-header wf-storefront-header">
        <a {...editable('logo','Logo')} className="template-brand wf-platform-brand" href="#template-top">{logoUrl ? <img className="cs-template-logo" src={logoUrl} alt={config.shortName}/> : config.shortName}</a>
        {config.cartEnabled && <div className="wf-platform-header-actions template-header-actions">
          <button className="template-cart-button" onClick={() => setCartOpen(true)}>{ui.cart} <b>{cart.reduce((sum, line) => sum + line.quantity, 0)}</b></button>
        </div>}
        <HeaderAppearance appearance={appearance}><PublicHeaderMenu lang={language} setLang={setLanguage} showTheme={Boolean(appearance)} allowFullscreen={allowFullscreen} menuLabel={ui.menu}>
          {catalogEnabled && <a href="#services">{ui.services}</a>}
          {config.employees.length > 0 && <a href="#team">{ui.team}</a>}
          {!hideAbout&&<a href="#about">{ui.about}</a>}
          <a href="#contact">{ui.contact}</a>
        </PublicHeaderMenu></HeaderAppearance>
      </PlatformHeaderFrame>

      <main id="template-top" className={cover?mainClass+' wf-new-cover':mainClass} data-restaurant={config.slug==='mesa-viva'&&!cleanHighlights?'mesa-viva':undefined}>
        {cover||<section className={layers?"template-hero wf-food-cover":"template-hero"}>
          {config.heroImage&&<img {...editable('hero',es?'Portada':'Cover')} src={config.heroImage} alt="" />}
          {layers?<RestaurantMotion layers={layers}/>:<div className="template-hero-overlay" />}
          <div className="template-hero-content">
            {onPageEdit&&<button type="button" className="wf-edit-chip" onClick={()=>onPageEdit('hero')}>{es?'Editar portada':'Edit cover'}</button>}
            <p {...editable('category',es?'Categoría':'Category')}>{config.kicker}</p>
            <h1 {...editable(es?'nameEs':'nameEn',es?'Nombre':'Name')}>{config.headline}</h1>
            <span {...editable(es?'descriptionEs':'descriptionEn',es?'Descripción':'Description')}>{config.description}</span>
            <div className="template-hero-actions">
              {config.bookingEnabled && <button className="template-solid large" onClick={() => startBooking()}>{config.bookingLabel}</button>}
              {catalogEnabled && <button className="template-glass large" onClick={() => setCatalogOpen(true)}>{config.cartEnabled ? ui.exploreCatalog : ui.viewServices}</button>}
            </div>
          </div>
          <aside className="template-hero-meta">
            {(config.location || locationHref) && <div><small>{ui.location}</small>{locationHref ? <a {...editable('address',es?'Dirección':'Address')} href={locationHref} target="_blank" rel="noreferrer">{config.location || 'Google Maps ↗'}</a> : <strong {...editable('address',es?'Dirección':'Address')}>{config.location}</strong>}</div>}
            {config.hours && <div><small>{ui.hours}</small><strong {...editable('hours',es?'Horario':'Hours')}>{config.hours}</strong></div>}
            {config.phone && <div><small>{ui.call}</small>{phoneHref ? <a {...editable('phone',es?'Teléfono':'Phone')} href={phoneHref}>{config.phone}</a> : <strong {...editable('phone',es?'Teléfono':'Phone')}>{config.phone}</strong>}</div>}
            {social}
            {manage('social',es?'Editar redes':'Edit social links')}
          </aside>
        </section>}

        {body?<><Suspense fallback={<div style={{minHeight:'100vh'}}/>}><TradeBody kind={body} config={config} es={es} words={{services:config.cartEnabled?ui.commerceHeading:ui.servicesHeading,intro:ui.catalogIntro,team:ui.teamHeading,teamIntro:ui.teamIntro}} featured={featured} storefront={storefront} aboutUrls={aboutUrls} hideAbout={hideAbout} catalogEnabled={catalogEnabled} teamBooking={teamBooking}
          team={onFront=><TeamCards onPageEdit={onPageEdit} key={config.slug} config={config} language={language} label={ui.viewAvailability} teamBooking={teamBooking} startBooking={startBooking} onFront={onFront}/>}
          book={startBooking} view={item=>viewItem?viewItem(item):setCatalogOpen(true)} openCatalog={()=>setCatalogOpen(true)} editing={Boolean(onPageEdit)} editItem={onPageEdit?id=>onPageEdit('catalog',id):undefined} editable={editable} manage={manage} order={sectionStyle}/></Suspense>{music}{musicAvailable&&manage('music',es?'Editar música':'Edit music')}</>:<>
        {catalogEnabled && <section className="template-section template-catalog" id="services" style={sectionStyle("catalog")}>
          <div className="template-section-heading">
            <div>
              <small>{config.category.toUpperCase()} · {ui.experience}</small>
              <h2>{config.cartEnabled ? ui.commerceHeading : ui.servicesHeading}</h2>
            </div>
            <p>{ui.catalogIntro}</p>
          </div>
          {manage('featured',(es?'Administrar destacados':'Manage highlights')+' · '+(Array.isArray(featured)?config.items.filter(item=>featured.includes(item.id)).length:Math.min(config.items.length,3))+'/10')}
          <TemplateHighlights key={storefront?.siteId} storefront={storefront} featured={featured} onEditItem={onPageEdit?id=>onPageEdit('catalog',id):undefined} items={config.items} language={language} clean={cleanHighlights} onChoose={cleanHighlights?item=>item.appointment&&config.bookingEnabled?startBooking(item):viewItem?viewItem(item):setCatalogOpen(true):undefined}/>
          {config.slug==='mesa-viva'&&!cleanHighlights&&<div className="wf-menu-banner">
            <img loading="lazy" src={aboutUrls?.[1]||config.gallery[1]||layers?.sushi||'/mesa-viva/banner.webp'} alt=""/>
            <div><strong>{config.name}</strong><p>{config.hours}</p></div>
          </div>}
          {music}
        </section>

        }
        {!catalogEnabled && music}
        {musicAvailable&&manage('music',es?'Editar música':'Edit music')}
        {!catalogEnabled&&manage('featured',es?'Administrar destacados':'Manage highlights')}
        {manage('members',(es?'Administrar equipo':'Manage team')+' · '+config.employees.length+(es && config.employees.length !== 1 ? ' visibles' : ' visible'))}
        {config.employees.length > 0 && (
          <section className="template-section template-team-section" id="team" style={sectionStyle("team")}>
            <div className="template-section-heading">
              <div>
                <small>{ui.teamLabel}</small>
                <h2>{ui.teamHeading}</h2>
              </div>
              <p>{ui.teamIntro}</p>
            </div>
            <TeamCards onPageEdit={onPageEdit} key={config.slug} config={config} language={language} label={ui.viewAvailability} teamBooking={teamBooking} startBooking={startBooking}/>
          </section>
        )}

        {manage('about',es?'Editar Acerca de':'Edit About')}
        {!hideAbout&&<section className="template-story" id="about" style={sectionStyle("about")} {...resourceAttributes("about")}>
          <div className="template-story-copy">
            <small>{ui.aboutTemplate}</small>
            <h2 {...editable(es?'nameEs':'nameEn',es?'Nombre':'Name')}>{config.aboutTitle}</h2>
            <p {...editable(es?'descriptionEs':'descriptionEn',es?'Descripción':'Description')}>{config.aboutText}</p>
            <div className="template-trust-row">
              {config.trust.map((item) => <span key={item}>✓ {item}</span>)}
            </div>
          </div>
          <div className="template-story-images">
            {[0,1].map(i=>storyImage(i)&&<img key={i} {...editable('about-'+i,es?(i?'Acerca de · derecha':'Acerca de · izquierda'):(i?'About · right':'About · left'))} src={storyImage(i)} alt="" loading="lazy" />)}
          </div>
        </section>}

        {manage('gallery',es?'Editar galería':'Edit gallery')}
        {config.gallery.length>0&&<section className="template-gallery" style={sectionStyle("gallery")} {...resourceAttributes("gallery")}>
          {config.gallery.map((image, index) => (
            <figure key={image} className={index === 0 ? 'wide' : ''}>
              <img {...editable('gallery-'+index,(es?'Galería ':'Gallery ')+(index+1))} src={image} alt="" loading="lazy" />
            </figure>
          ))}
        </section>}

        </>}
        {extraSections}
        {body?<section className="template-contact tb-visit" id="contact" style={sectionStyle("contact")}><Suspense fallback={null}><TradeVisit kind={body} config={config} es={es} phoneHref={phoneHref} editable={editable}>{map}</TradeVisit></Suspense>{contact}</section>:<section className="template-contact" id="contact" style={sectionStyle("contact")}>
          <div>
            <small>{ui.visitContact}</small>
            <h2>{config.name}</h2>
            <p {...editable('address',es?'Dirección':'Address')}>{config.location}</p>
          </div>
          <div className="template-contact-grid">
            <article><small>{ui.phone}</small><strong {...editable('phone',es?'Teléfono':'Phone')}>{config.phone}</strong></article>
            <article><small>{ui.hours}</small><strong {...editable('hours',es?'Horario':'Hours')}>{config.hours}</strong></article>
            {!contact && <article><small>{ui.status}</small><strong>{ui.fictionalBusiness}</strong></article>}
          </div>
          {contact || <><div className="template-map-faux">
            <span>{ui.mapPreview}</span>
            <i />
            <b>{config.location}</b>
          </div>
</>}
          {map}
        </section>}
      </main>

      {footer || <footer className="template-footer">
        <div><strong>{config.shortName}</strong><span>{config.category} · {ui.templateBy}</span></div>
        <nav><a href={startHref||`/builder?template=${config.slug}`}>{language==='es'?'Usar este Template':'Use this Template'} →</a><a href="/templates">{ui.moreTemplates}</a></nav>
      </footer>}

</>
}

function TeamCards({onPageEdit,config,language,label,teamBooking,startBooking,onFront}: Pick<Props,'onPageEdit'|'config'|'language'|'teamBooking'|'startBooking'> & {label:string;onFront?:(id:string)=>void}){
 const people=config.employees
 const count=people.length
 const [index,setIndex]=useState(config.slug==='sonido-vivo-artist'&&count===3?1:0)
 const current=Math.min(index,count-1)
 const stage=useRef<HTMLDivElement>(null)
 const engine=useRef<ReturnType<typeof mountAtlas>|null>(null)
 const gesture=useRef<'pending'|'horizontal'|'vertical'>('pending')
 const suppressClick=useRef(false)
 const membership=people.map(person=>person.id).join('|')
 const es=language==='es'
 useLayoutEffect(()=>{
  if(!stage.current||count<2)return
  const runtime=mountAtlas(stage.current,current,setIndex)
  engine.current=runtime
  return ()=>{runtime.destroy();engine.current=null}
 },[count,membership])
 useEffect(()=>{onFront?.(people[current]?.id||'')},[current,membership])
 const advance=(direction:number)=>engine.current?.advance(direction)
 return <div className="team-carousel" role="group" aria-label={es?'Integrantes del equipo':'Team members'} onKeyDown={event=>{
  if(count<2)return
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();advance(event.key==='ArrowLeft'?-1:1)}
 }}>
  <motion.div ref={stage} className="team-carousel-stage" data-count={count}
   onPointerDownCapture={()=>{gesture.current='pending';suppressClick.current=false}}
   onPan={(_,info)=>{
    if(count<2||gesture.current==='vertical')return
    const {x,y}=info.offset
    if(gesture.current==='pending'){
     if(Math.max(Math.abs(x),Math.abs(y))<8)return
     if(Math.abs(y)>=Math.abs(x)){gesture.current='vertical';return}
     gesture.current='horizontal'
     suppressClick.current=true
     engine.current?.beginDrag()
    }
    engine.current?.drag(x)
   }}
   onPanEnd={(event,info)=>{
    if(gesture.current!=='horizontal')return
    const x=info.offset.x
    engine.current?.endDrag(event.type==='pointercancel'||Math.abs(x)<=45?0:x<0?1:-1)
    gesture.current='pending'
   }}
   onClickCapture={event=>{
    if(suppressClick.current&&event.detail>0){event.preventDefault();event.stopPropagation()}
   }}
  >
   {people.map((person,member)=>{
    const active=member===current
    const matching=config.items.find(item=>item.appointment&&(item.employeeIds?.includes(person.id)??item.employees?.some(name=>person.name.startsWith(name))))
    const canBook=config.bookingEnabled&&(teamBooking||matching)
    return <article key={person.id} onClick={onPageEdit&&active?()=>onPageEdit('team',person.id):undefined} className="team-card" data-active={active} inert={!active&&count>3&&Math.min(Math.abs(member-current),count-Math.abs(member-current))>1}>
     <div className="team-card-portrait" aria-hidden="true">
      <span>{person.initials}</span>
      {person.photoUrl&&<img src={person.photoUrl} alt="" loading="lazy" draggable={false} decoding="async" onError={event=>{event.currentTarget.hidden=true}}/>}
      <div className="team-atlas-mono">{person.photoUrl&&<img src={person.photoUrl} alt="" loading="lazy" draggable={false} decoding="async" onError={event=>{event.currentTarget.hidden=true}}/>}</div>
     </div>
     <div className="team-card-copy">
      {person.role&&<small>{person.role}</small>}
      <h3>{person.name}</h3>
      {active&&person.services.length>0&&<ul className="team-card-services">{person.services.map(service=><li key={service}>{service}</li>)}</ul>}
      {active&&onPageEdit&&<button type="button" className="team-card-book" onClick={event=>{event.stopPropagation();onPageEdit('team',person.id)}}>{es?'Editar integrante':'Edit member'}</button>}
      {active&&!onPageEdit&&canBook&&<button className="team-card-book" type="button" onClick={()=>teamBooking?startBooking():startBooking(matching,person.id)}>{label}</button>}
     </div>
     {!active&&<button className="team-card-select" type="button" aria-label={person.name} onClick={()=>engine.current?.goTo(member)}/>}
    </article>
   })}
  </motion.div>
  {count>1&&<div className="team-card-controls">
   <button className="team-card-arrow" type="button" aria-label={es?'Integrante anterior':'Previous team member'} onClick={()=>advance(-1)}>‹</button>
   <div className="team-card-dots">
    {people.map((person,i)=><button key={person.id} type="button" aria-label={person.name} aria-current={i===current?'true':undefined} onClick={()=>engine.current?.goTo(i)}/>)}
   </div>
   <button className="team-card-arrow" type="button" aria-label={es?'Siguiente integrante':'Next team member'} onClick={()=>advance(1)}>›</button>
  </div>}
 </div>
}
