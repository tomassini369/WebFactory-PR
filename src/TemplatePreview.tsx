import {CheckoutFrame,CheckoutSection,CheckoutPaymentChoices} from './CheckoutPresentation'
import {ShoppingCart,CreditCard,CalendarDays,UserRound,Utensils} from 'lucide-react'
import {templateButtonInk} from './templateVisual'
import BuyerReceipt, { demoReceipt } from './BuyerReceipt'
import type { ReceiptRecord } from './ReceiptPaper'
import ReturnToPage from './ReturnToPage'
import {usePortalLanguage} from './portal-language'
import { useFlyToCart } from './useFlyToCart'
import AnimatedOverlay from './AnimatedOverlay'
import {templateAppearance} from './template-appearance'
import {usePageMode,usePageRoot} from './page-mode'
import './page-custom.css'
import CatalogCard from './TemplateCatalogCard'
import TemplateLayout from './TemplateLayout'
import StyleCover from './trade-styles/StyleCover'
import {tradeConfig,trades} from './trade-styles/trades'
import GenrePicker from './artist-genres/GenrePicker'
import {genreConfig,genreMusic,genres} from './artist-genres/genres'
import {defaultPageStyle,isFoodStyle,isMusicStyle,normalizePageStyle,pageStylesFor,tradeBody} from '../shared/page-styles.mjs'
import {hasModifiers,lineKey,lineUnitCents,missingGroup,modifierName,modifierText,modifiersValid,withModifiers} from '../shared/modifiers.mjs'
import {ModifierPicker} from './ModifierPicker'
import {withFoodExtras} from './food-extras'
import {tableName} from '../shared/tables.mjs'
import {TemplateMusic,TemplateSocialLinks,type SocialLink} from './TemplateMedia'
import {siteCanPublishMusic} from '../shared/site-music.mjs'
import demoAudioUrl from './demo-media/bright-melodic-edm.mp3?url'
import TemplateMap from './TemplateMap'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { templateBySlug, type TemplateItem } from './templateData'
import { templateUi, localizeTemplate, type TemplateLanguage, type TemplateUi } from './templateI18n'
import MonthCalendar from './MonthCalendar'
import './template-preview.css'

const demoSocialLinks: SocialLink[] = [
  {id:'instagram',url:'https://www.instagram.com/'},
  {id:'facebook',url:'https://www.facebook.com/'},
  {id:'youtube',url:'https://www.youtube.com/'},
]

type CartLine = { item: TemplateItem; quantity: number; modifiers?: string[] }
const keyOf = (line: CartLine) => lineKey({ id: line.item.id, modifiers: line.modifiers })
const unitOf = (line: CartLine) => lineUnitCents(line.item, line) / 100

const money = (value: number, language: TemplateLanguage) =>
  new Intl.NumberFormat(language === 'es' ? 'es-US' : 'en-US', { style: 'currency', currency: 'USD' }).format(value)

/** Starts a website with this template and the style being looked at. */
const startHref = (slug: string, look: string) =>
  `/builder?template=${encodeURIComponent(slug)}${pageStylesFor(slug).length ? '&estilo='+(look || 'clasico') : ''}`

function TemplateNotice({ ui, slug, look, language }: { ui: TemplateUi; slug: string; look: string; language: TemplateLanguage }) {
  return (
    <div className="wf-template-notice">
      <ReturnToPage lang={language} href="/templates"/>
      <span className="wf-template-demo-label">{ui.templateNotice}</span>
      <a href={startHref(slug, look)}>{ui.createWebsite}</a>
    </div>
  )
}


function TemplateSite({ slug }: { slug: string }) {
  const flyToCart = useFlyToCart()
  const baseConfig = templateBySlug(slug)
  const [language, setLanguage] = usePortalLanguage()
  const [pageMode,setPageMode]=usePageMode(),pageRoot=usePageRoot()
  const [genre, setGenre] = useState(() => {
    const asked = new URLSearchParams(location.search).get('estilo')
    return asked === 'clasico' ? '' : normalizePageStyle(asked, slug) || defaultPageStyle(slug)
  })
  const config = useMemo(() => {
    const localized = baseConfig ? localizeTemplate(baseConfig, language) : undefined
    if (!localized) return localized
    if (!genre) return withFoodExtras(localized, '')
    return isMusicStyle(genre) ? genreConfig(localized, genre, language === 'es') : withFoodExtras(tradeConfig(localized, genre, language === 'es'), genre)
  }, [baseConfig, language, genre])
  // ?mesa=5 shows what a guest sees after scanning the QR of a table.
  const [seat, setSeat] = useState(() => Number(new URLSearchParams(location.search).get('mesa')))
  const servesTables = Boolean(config?.cartEnabled) && isFoodStyle(defaultPageStyle(slug))
  const visit = servesTables && Number.isSafeInteger(seat) && seat > 0 && seat <= 200 ? tableName(seat, language) : ''
  const words = genre && (isMusicStyle(genre) ? genres[genre] : trades[genre])[language]
  const ui = words ? {...templateUi[language], servicesHeading:words.packages, commerceHeading:words.packages, catalogIntro:words.packagesText, teamHeading:words.team, teamIntro:words.teamText} as unknown as TemplateUi : templateUi[language]
  const [selectedItem, setSelectedItem] = useState<TemplateItem | null>(null)
  const [extras, setExtras] = useState<string[]>([])
  useEffect(() => setExtras([]), [selectedItem?.id, genre])
  const [bookingItem, setBookingItem] = useState<TemplateItem | null>(null)
  const [cart, setCart] = useState<CartLine[]>([])
  const [removed, setRemoved] = useState<CartLine | null>(null)
  useEffect(()=>{if(!removed)return;const timer=window.setTimeout(()=>setRemoved(null),8000);return()=>window.clearTimeout(timer)},[removed])
  const [cartOpen, setCartOpen] = useState(false)
  const [catalogOpen, setCatalogOpen] = useState(false)
  const [selectedEmployee, setSelectedEmployee] = useState('')
  const [selectedDate, setSelectedDate] = useState('')
  const [calendarView, setCalendarView] = useState(true)
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Puerto_Rico', year: 'numeric', month: '2-digit' }).formatToParts(new Date()).reduce((acc, part) => ({ ...acc, [part.type]: part.value }), {} as Record<string, string>)
    return `${parts.year}-${parts.month}`
  })
  const [selectedTime, setSelectedTime] = useState('')
  const [bookingStage, setBookingStage] = useState<'selection' | 'checkout' | 'verified' | 'confirmed'>('selection')
  const [bookingPaymentMethod, setBookingPaymentMethod] = useState<'stripe' | 'ath'>('stripe')
  const [bookingCustomerName, setBookingCustomerName] = useState<string>(ui.defaultCustomer)
  const [bookingCustomerEmail, setBookingCustomerEmail] = useState('template@example.com')
  const [buyerReceipt, setBuyerReceipt] = useState<ReceiptRecord | null>(null)
  const [checkoutComplete, setCheckoutComplete] = useState(false)
  const [cartPaymentMethod,setCartPaymentMethod]=useState<'stripe'|'ath'>('stripe')

  const subtotal = useMemo(
    () => cart.reduce((sum, line) => sum + unitOf(line) * line.quantity, 0),
    [cart],
  )

  useEffect(() => {
    document.body.classList.toggle('template-overlay-open', Boolean(selectedItem || bookingItem || cartOpen || catalogOpen))
    return () => document.body.classList.remove('template-overlay-open')
  }, [selectedItem, bookingItem, cartOpen, catalogOpen])


  useEffect(() => {
    if (!config) return
    setCart((current) => current.map((line) => ({
      ...line,
      item: config.items.find((item) => item.id === line.item.id) ?? line.item,
    })))
    setSelectedItem((current) => current ? config.items.find((item) => item.id === current.id) ?? current : null)
    setBookingItem((current) => current ? config.items.find((item) => item.id === current.id) ?? current : null)
  }, [config])

  useEffect(() => {
    if (!config) return
    document.title = `${config.name} — WebFactory Template`
  }, [config])

  if (!config) {
    return (
      <main className="template-not-found">
        <h1>{ui.notFound}</h1>
        <ReturnToPage lang={language} href="/templates"/>
      </main>
    )
  }


  const {styles,visualStyle,cream,attributes,theme}=templateAppearance(baseConfig,{pageStyle:genre,custom:{mode:'auto'}},pageMode)
  const musicDemo=siteCanPublishMusic({design:{templateSlug:config.slug}}) ? {
    autoplay:false,
    welcomeId:'bright-melodic-edm',
    tracks:[{id:'bright-melodic-edm',title:'Bright Melodic EDM',audioUrl:demoAudioUrl,coverUrl:config.heroImage}],
  } : null

  const addToCart = (item: TemplateItem, source?: HTMLElement, modifiers: string[] = []) => {
    if (!config.cartEnabled || item.appointment || item.purchasable===false) return
    flyToCart(source)
    const added: CartLine = { item, quantity: 1, ...(modifiers.length ? { modifiers } : {}) }, key = keyOf(added)
    setCart((current) => {
      const existing = current.find((line) => keyOf(line) === key)
      if (existing) {
        return current.map((line) =>
          line === existing ? { ...line, quantity: line.quantity + 1 } : line,
        )
      }
      return [...current, added]
    })
    setSelectedItem(null)
    setCartOpen(true)
    setCheckoutComplete(false)
  }

  const removeFromCart = (key: string) => {
    setRemoved(cart.find(line=>keyOf(line)===key)||null)
    setCart((current) => current.filter((line) => keyOf(line) !== key))
  }
  const undoRemove = () => {
    if(!removed)return
    setCart(current=>current.some(line=>keyOf(line)===keyOf(removed))?current.map(line=>keyOf(line)===keyOf(removed)?{...line,quantity:line.quantity+removed.quantity}:line):[...current,removed])
    setRemoved(null)
  }

  const startBooking = (item?: TemplateItem, employeeId?: string) => {
    if (!config.bookingEnabled) return
    const target = item ?? config.items.find((entry) => entry.appointment)
    if (!target) return
    setSelectedItem(null)
    setBookingItem(target)
    const employee=config.employees.find(entry=>entry.id===employeeId && (!target.employees?.length || target.employees.some(name=>entry.name.startsWith(name))))
    setSelectedEmployee(employee?.name || '')
    setSelectedDate('')
    setCalendarView(true)
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Puerto_Rico', year: 'numeric', month: '2-digit' }).formatToParts(new Date()).reduce((acc, part) => ({ ...acc, [part.type]: part.value }), {} as Record<string, string>)
    setSelectedMonth(`${parts.year}-${parts.month}`)
    setSelectedTime('')
    setBookingStage('selection')
    setBookingPaymentMethod('stripe')
    setBookingCustomerName(ui.defaultCustomer)
    setBookingCustomerEmail('template@example.com')
  }

  const employeesForBooking = bookingItem?.employees?.length
    ? config.employees.filter((employee) =>
        bookingItem.employees?.some((name) => employee.name.startsWith(name)),
      )
    : config.employees

  const bookingCharge = bookingItem ? (bookingItem.deposit ?? bookingItem.price) : 0
  const bookingRequiresPayment = bookingCharge > 0
  const bookingPaymentLabel = bookingItem?.deposit
    ? `${ui.deposit} · ${money(bookingCharge, language)}`
    : bookingRequiresPayment
      ? `${ui.fullPayment} · ${money(bookingCharge, language)}`
      : ui.noPayment

  const demoAvailability = useMemo(() => {
    const [year, month] = selectedMonth.split('-').map(Number)
    const dayCount = new Date(Date.UTC(year, month, 0)).getUTCDate()
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Puerto_Rico', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
    const available: Record<string, number> = {}
    for (let day = 1; day <= dayCount; day += 1) {
      const date = `${selectedMonth}-${String(day).padStart(2, '0')}`
      const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
      if (date >= today && weekday !== 0) available[date] = 4
    }
    return available
  }, [selectedMonth])
  const formattedSelectedDate = selectedDate
    ? new Intl.DateTimeFormat(language === 'es' ? 'es-PR' : 'en-US', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(`${selectedDate}T12:00:00Z`))
    : ''
  const quickDates = Object.keys(demoAvailability).slice(0, 4)

  const continueTemplateBooking = () => {
    if (!selectedDate || !selectedTime || (employeesForBooking.length > 0 && !selectedEmployee)) return
    setBookingStage(bookingRequiresPayment ? 'checkout' : 'verified')
  }

  const verifyTemplatePayment = () => {
    if (!bookingCustomerName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(bookingCustomerEmail.trim())) return
    setBookingStage('verified')
  }

  return (
    <div ref={pageRoot} {...attributes} className={`template-site template-${config.slug} visual-${visualStyle}${genre ? ` ag ag-${genre}` : ''}`} style={styles}>
      <TemplateNotice ui={ui} slug={slug} look={genre} language={language} />
      {buyerReceipt && <BuyerReceipt receipt={buyerReceipt} lang={language} colors={{primary:config.dark,secondary:config.accent}} onClose={()=>setBuyerReceipt(null)}/>}

      {pageStylesFor(slug).length>0&&<GenrePicker slug={slug} value={genre} es={language==='es'} change={setGenre} table={visit?seat:0} setTable={servesTables?setSeat:undefined}/>}
      {visit&&<div className="cs-tracking-banner cs-table-banner" role="status"><Utensils size={18} aria-hidden="true"/><span>{visit} · {language==='es'?'Pide aquí y te lo llevamos.':'Order here and we bring it to you.'}</span></div>}
      <TemplateLayout appearance={theme&&{theme:theme.mode,setTheme:setPageMode}} trade={genre?tradeBody(genre):undefined} viewItem={setSelectedItem} startHref={startHref(slug,genre)} cleanHighlights={Boolean(genre)} aboutUrls={genre?[config.items[1].image,config.items[2].image]:undefined} cover={genre?<StyleCover key={genre} look={genre} config={config} es={language==='es'} music={isMusicStyle(genre)?genreMusic(genre):undefined} social={<TemplateSocialLinks links={demoSocialLinks} lang={language}/>} book={startBooking} view={setSelectedItem} phoneHref={genre==='urgencia'?'#contact':undefined} table={visit} catalog={()=>setCatalogOpen(true)}/>:undefined} allowFullscreen config={config} ui={ui} language={language} setLanguage={setLanguage} startBooking={startBooking} setCatalogOpen={setCatalogOpen} setCartOpen={setCartOpen} cart={cart} map={<TemplateMap location={config.location} language={language} sample/>} contact={<></>}
        social={<TemplateSocialLinks links={demoSocialLinks} lang={language}/>}
        music={!genre&&musicDemo&&<TemplateMusic music={musicDemo} artist={language==='es'?'Fupi · Pista de demostración':'Fupi · Demo track'} lang={language} allowAutoplay={false}/>} />

      <AnimatedOverlay open={Boolean(catalogOpen)}>{catalogOpen && (
        <div className="template-modal-backdrop" role="presentation" style={{visibility:selectedItem || bookingItem || cartOpen ? 'hidden' : undefined}} aria-hidden={Boolean(selectedItem || bookingItem || cartOpen)} onMouseDown={() => setCatalogOpen(false)}>
          <section className="template-catalog-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <header>
              <div><small>{ui.catalog}</small><h2>{ui.catalogTitle}</h2><p>{ui.catalogSelect}</p></div>
              <button className="template-modal-close catalog-close" onClick={() => setCatalogOpen(false)}>×</button>
            </header>
            <div className="template-catalog-modal-grid">
              {config.items.map((item) => (
                <CatalogCard
                  key={item.id}
                  item={item}
                  accent={config.accent}
                  onView={() => setSelectedItem(item)}
                  choose={hasModifiers(item)}
                  onAdd={source => hasModifiers(item) ? setSelectedItem(item) : addToCart(item, source)}
                  onBook={() => { setCatalogOpen(false); startBooking(item) }}
                  language={language}
                  ui={ui}
                />
              ))}
            </div>
          </section>
        </div>
      )}</AnimatedOverlay>

      <AnimatedOverlay open={Boolean(selectedItem)}>{selectedItem && (
        <div className="template-modal-backdrop" role="presentation" onMouseDown={() => setSelectedItem(null)}>
          <article className="template-detail-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <button className="template-modal-close" onClick={() => setSelectedItem(null)}>×</button>
            <div className="template-detail-image"><img src={selectedItem.image} alt="" /></div>
            <div className="template-detail-copy">
              <small>{({ product: ui.product, service: ui.serviceType, listing: ui.listing, class: ui.classType }[selectedItem.type]).toUpperCase()} · {ui.detail}</small>
              <h2>{selectedItem.name}</h2>
              <strong aria-live="polite">{selectedItem.displayPrice ?? money(lineUnitCents(selectedItem, {modifiers:extras})/100, language)}</strong>
              <p>{selectedItem.description}</p>
              {config.cartEnabled && hasModifiers(selectedItem) && <ModifierPicker item={selectedItem} lang={language} picked={extras} onPick={setExtras} price={cents => money(cents/100, language)}/>}
              {selectedItem.duration && <span>{ui.duration} · {selectedItem.duration} min</span>}
              {selectedItem.deposit ? <span>{ui.deposit} · {money(selectedItem.deposit, language)}</span> : null}
              {selectedItem.groupCapacity ? <span>{ui.groupCapacity} · {selectedItem.groupCapacity}</span> : null}
              {selectedItem.employees?.length ? <span>{ui.availableWith} · {selectedItem.employees.join(', ')}</span> : null}
              <div className="template-detail-actions">
                {selectedItem.appointment && config.bookingEnabled ? (
                  <button className="template-solid" onClick={() => startBooking(selectedItem)}>{ui.reserve}</button>
                ) : !selectedItem.appointment && selectedItem.purchasable !== false && config.cartEnabled ? (
                  <button className="template-solid" disabled={!modifiersValid(selectedItem, extras)} onClick={event => addToCart(selectedItem, event.currentTarget, extras)}>{missingGroup(selectedItem, extras) ? (language==='es'?'Elige: ':'Choose: ')+modifierName(missingGroup(selectedItem, extras)!, language) : ui.addToCart}</button>
                ) : null}
                <button className="template-outline" onClick={() => setSelectedItem(null)}>{ui.close}</button>
              </div>
            </div>
          </article>
        </div>
      )}</AnimatedOverlay>

      <AnimatedOverlay open={Boolean(cartOpen)}>{cartOpen && (
        <div className="cs-modal cs-checkout-overlay">
          <CheckoutFrame brand={{name:config.name}} lang={language} booking={false} busy={false} dark={templateButtonInk(cream)==='#fff'} onClose={()=>setCartOpen(false)}>
            <p className="wf-checkout-note">{ui.templateNotice}</p>
            <form onSubmit={event=>{event.preventDefault();if(!cart.length)return;setCheckoutComplete(true);setCartOpen(false);setBuyerReceipt(demoReceipt(config.name,cart.map(line=>({name:withModifiers(line.item.name,modifierText(line.item,line.modifiers,language)),quantity:line.quantity,unitAmount:lineUnitCents(line.item,line),amount:lineUnitCents(line.item,line)*line.quantity})),cartPaymentMethod));setCart([]);setRemoved(null)}}>
              <CheckoutSection title={ui.selections} icon={ShoppingCart}>
                <div className="cs-cart-lines" aria-live="polite">
                  {cart.length===0?<p role="status">{ui.emptyCart} · {ui.emptyCartHint}</p>:cart.map(line=>{const {item,quantity}=line,chosen=modifierText(item,line.modifiers,language);return <div className="cs-cart-line" key={keyOf(line)}>
                    <div className="wf-checkout-item"><img src={item.image} alt="" loading="lazy"/><span>{item.name}{chosen&&<small>{chosen}</small>}<small>{ui.qty} {quantity}</small></span></div>
                    <b>{money(unitOf(line)*quantity,language)}</b><button type="button" className="cs-cart-remove" aria-label={ui.remove+' '+withModifiers(item.name,chosen)} onClick={()=>removeFromCart(keyOf(line))}>{ui.remove}</button>
                  </div>})}
                  {removed&&<div className="cs-cart-notice" role="status"><span>{language==='es'?'Producto eliminado':'Item removed'}</span><button type="button" onClick={undoRemove}>{language==='es'?'Deshacer':'Undo'}</button></div>}
                  <div className="wf-checkout-summary"><span>{ui.subtotal}</span><b>{money(subtotal,language)}</b></div>
                  <div className="wf-checkout-summary"><span>{ui.taxes}</span><span>{ui.calculatedCheckout}</span></div>
                  <div className="wf-checkout-summary"><strong>{ui.totalPreview}</strong><strong>{money(subtotal,language)}</strong></div>
                </div>
              </CheckoutSection>
              <CheckoutSection title={ui.choosePayment} icon={CreditCard}>
                <CheckoutPaymentChoices stripe ath lang={language} value={cartPaymentMethod==='ath'?'ath_movil':'stripe'} onChange={method=>setCartPaymentMethod(method==='ath_movil'?'ath':'stripe')} disabled={false}/>
              </CheckoutSection>
              <button type="submit" disabled={!cart.length}>{ui.templateCheckout}</button>
            </form>
            {checkoutComplete&&<p role="status">{ui.checkoutSuccess}</p>}
            <p className="wf-checkout-note">{ui.backendPricing}</p>
          </CheckoutFrame>
        </div>
      )}</AnimatedOverlay>

      <AnimatedOverlay open={Boolean(bookingItem)}>{bookingItem && (
        <div className="template-modal-backdrop" role="presentation" onMouseDown={() => setBookingItem(null)}>
          <article className="template-booking-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <button className="template-modal-close" onClick={() => setBookingItem(null)}>×</button>

            <div className="template-booking-progress" aria-label={ui.bookingProgress}>
              {[
                ['selection',ui.select],
                ['checkout',ui.checkout],
                ['verified',ui.verify],
                ['confirmed',ui.confirmed],
              ].map(([stage,label],index) => {
                const order = ['selection','checkout','verified','confirmed']
                const current = order.indexOf(bookingStage)
                return <span key={stage} className={index <= current ? 'active' : ''}><b>{index + 1}</b>{label}</span>
              })}
            </div>

            {bookingStage === 'selection' && (
              <>
                <header>
                  <small>{ui.templateBooking}</small>
                  <h2>{bookingItem.name}</h2>
                  <p>{bookingItem.duration ? `${bookingItem.duration} min` : ui.appointment} · {bookingPaymentLabel}</p>
                </header>

                <section>
                  <label>{language === 'es' ? 'Selecciona un servicio' : 'Choose a service'}
                    <select value={bookingItem.id} onChange={event => {
                      const service = config.items.find(item => item.id === event.target.value && item.appointment)
                      if (service) startBooking(service)
                    }}>
                      {config.items.filter(item => item.appointment).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                    </select>
                  </label>
                </section>

                {employeesForBooking.length > 0 && (
                  <section>
                    <strong>1 · {ui.chooseProfessional}</strong>
                    <div className="template-choice-grid">
                      <button className={selectedEmployee === 'any' ? 'selected' : ''} onClick={() => { setSelectedEmployee('any'); setSelectedDate(''); setSelectedTime('') }}>{ui.anyAvailable}</button>
                      {employeesForBooking.map((employee) => (
                        <button key={employee.id} className={selectedEmployee === employee.name ? 'selected' : ''} onClick={() => { setSelectedEmployee(employee.name); setSelectedDate(''); setSelectedTime('') }}>
                          {employee.name}<small>{employee.role}</small>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                <section>
                  <strong>{employeesForBooking.length > 0 ? '2' : '1'} · {ui.chooseDate}</strong>
                  <div className="template-booking-date-controls" role="group" aria-label={language === 'es' ? 'Vista de fechas' : 'Date view'}>
                    <button type="button" className={calendarView ? 'selected' : ''} aria-pressed={calendarView} onClick={() => setCalendarView(true)}>{language === 'es' ? 'Mes completo' : 'Full month'}</button>
                    <button type="button" className={!calendarView ? 'selected' : ''} aria-pressed={!calendarView} onClick={() => setCalendarView(false)}>{language === 'es' ? 'Fechas próximas' : 'Upcoming dates'}</button>
                  </div>
                  {calendarView
                    ? <MonthCalendar month={selectedMonth} locale={language} selectedDate={selectedDate} availability={demoAvailability} onMonthChange={(month) => { setSelectedMonth(month); setSelectedDate(''); setSelectedTime('') }} onSelectDate={(date) => { setSelectedDate(date); setSelectedTime('') }} />
                    : <div className="template-date-row">{quickDates.map((date) => <button type="button" key={date} className={selectedDate === date ? 'selected' : ''} onClick={() => { setSelectedDate(date); setSelectedTime('') }}>{new Intl.DateTimeFormat(language === 'es' ? 'es-PR' : 'en-US', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))}</button>)}</div>}
                  <small className="template-calendar-demo-note">{language === 'es' ? 'Disponibilidad de ejemplo. En una página publicada, se calcula con el horario del negocio.' : 'Sample availability. Published pages calculate this from the business schedule.'}</small>
                </section>

                <section>
                  <strong>{employeesForBooking.length > 0 ? '3' : '2'} · {ui.chooseTime}</strong>
                  <div className="template-time-grid">
                    {['9:00 AM','10:30 AM','1:00 PM','3:30 PM','5:00 PM'].map((time, index) => (
                      <button key={time} disabled={index === 1} className={selectedTime === time ? 'selected' : ''} onClick={() => setSelectedTime(time)}>
                        {time}{index === 1 && <small>{ui.busy}</small>}
                      </button>
                    ))}
                  </div>
                </section>

                {selectedTime && (
                  <div className="template-hold">
                    <span>{ui.bookingHold}</span>
                    <strong>10:00</strong>
                  </div>
                )}

                <button
                  className="template-solid template-confirm-booking"
                  disabled={!selectedDate || !selectedTime || (employeesForBooking.length > 0 && !selectedEmployee)}
                  onClick={continueTemplateBooking}
                >
                  {bookingRequiresPayment ? ui.continueCheckout : ui.continueNoPayment}
                </button>
                <small className="template-safe-note">{ui.holdSafe}</small>
              </>
            )}

            {bookingStage === 'checkout' && (
              <div className="template-booking-checkout wf-demo-booking-checkout" data-checkout-theme={templateButtonInk(cream)==='#fff'?'dark':'light'}>
                <header><strong>{config.name}</strong>
                  <small>{ui.templateCheckoutLabel}</small>
                  <h2>{ui.completeFlow}</h2>
                  <p>{ui.noPaymentInfo}</p>
                </header>

                <CheckoutSection title={language==='es'?'Detalles de la cita':'Appointment details'} icon={CalendarDays}><div className="template-booking-order">
                  <span><b>{ui.service}</b><strong>{bookingItem.name}</strong></span>
                  <span><b>{ui.professional}</b><strong>{selectedEmployee === 'any' ? ui.anyAvailable : selectedEmployee || config.shortName}</strong></span>
                  <span><b>{ui.dateTime}</b><strong>{formattedSelectedDate} · {selectedTime}</strong></span>
                  <span><b>{bookingItem.deposit ? ui.depositDue : ui.amountDue}</b><strong>{money(bookingCharge, language)}</strong></span>
                </div></CheckoutSection>

                <CheckoutSection title={language==='es'?'Tus datos':'Your details'} icon={UserRound}><div className="template-customer-grid">
                  <label><span>{ui.name}</span><input autoComplete="name" value={bookingCustomerName} onChange={(event)=>setBookingCustomerName(event.target.value)} /></label>
                  <label><span>{ui.email}</span><input type="email" autoComplete="email" value={bookingCustomerEmail} onChange={(event)=>setBookingCustomerEmail(event.target.value)} /></label>
                </div></CheckoutSection>

                {bookingRequiresPayment && <CheckoutSection title={ui.choosePayment} icon={CreditCard}>
                  <CheckoutPaymentChoices stripe ath lang={language} value={bookingPaymentMethod==='ath'?'ath_movil':'stripe'} onChange={method=>setBookingPaymentMethod(method==='ath_movil'?'ath':'stripe')} disabled={false}/>
                </CheckoutSection>}

                <div className="template-hold">
                  <span>{ui.bookingHold}</span>
                  <strong>10:00</strong>
                </div>

                <div className="template-booking-actions">
                  <button className="template-outline" onClick={() => setBookingStage('selection')}>{ui.back}</button>
                  <button className="template-solid" disabled={!bookingCustomerName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(bookingCustomerEmail.trim())} onClick={verifyTemplatePayment}>{bookingRequiresPayment?ui.simulatePayment:ui.continueNoPayment}</button>
                </div>
                <small className="template-safe-note">{ui.noExternalRecord}</small>
              </div>
            )}

            {bookingStage === 'verified' && (
              <div className="template-booking-verified">
                <span>✓</span>
                <small>{bookingRequiresPayment ? ui.paymentVerified : ui.noPaymentRequired}</small>
                <h2>{ui.readyConfirm}</h2>
                <p>{ui.verifiedIntro}</p>
                <div>
                  <b>{ui.revalidated}</b>
                  <b>{ui.holdActive}</b>
                  {bookingRequiresPayment ? <b>✓ {bookingPaymentMethod === 'stripe' ? 'Stripe' : 'ATH Móvil'} {ui.paymentVerifiedLine}</b> : <b>{ui.paymentSkipped}</b>}
                  <b>{ui.calendarPassed}</b>
                </div>
                <button className="template-solid" onClick={() => { setBookingStage('confirmed'); if(bookingRequiresPayment) { setBookingItem(null); setBuyerReceipt(demoReceipt(config.name,[{name:bookingItem.name,quantity:1,unitAmount:Math.round(bookingCharge*100),amount:Math.round(bookingCharge*100)}],bookingPaymentMethod,{name:bookingCustomerName,email:bookingCustomerEmail})) } }}>{ui.confirmBooking}</button>
                <small className="template-safe-note">{ui.checksVisual}</small>
              </div>
            )}

            {bookingStage === 'confirmed' && (
              <div className="template-booking-confirmed">
                <span>✓</span>
                <small>{ui.templateConfirmed}</small>
                <h2>{ui.bookingComplete}</h2>
                <p>{bookingItem.name} · {formattedSelectedDate} · {selectedTime}</p>
                <b>{selectedEmployee && selectedEmployee !== 'any' ? selectedEmployee : ui.anyAvailable}</b>
                <div className="template-confirmation-receipt">
                  <span>{ui.bookingStatus} <b>{ui.confirmedTemplate}</b></span>
                  <span>{ui.payment} <b>{bookingRequiresPayment ? ui.verifiedTemplate : ui.notRequired}</b></span>
                  <span>{ui.calendar} <b>{ui.eventReady}</b></span>
                </div>
                <button className="template-outline" onClick={() => setBookingItem(null)}>{ui.done}</button>
                <small className="template-safe-note">{ui.nothingCreated}</small>
              </div>
            )}
          </article>
        </div>
      )}</AnimatedOverlay>

    </div>
  )
}

export default TemplateSite
