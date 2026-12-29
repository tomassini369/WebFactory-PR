import Lenis from 'lenis'
import EN from './en.js'
import { createFilm } from './film.js'
import { gsap, ScrollTrigger, SplitText, STAGGER, reduced, panelIn, groupIn, popIn, popOut, anticipation } from './motion.js'

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)]
const root = document.documentElement
const content = document.querySelector('.wf-landing-content')
root.classList.add('js')
const canAnimate = matchMedia('(prefers-reduced-motion:no-preference) and (min-height:561px),(prefers-reduced-motion:no-preference) and (orientation:portrait) and (min-height:500px)').matches
root.classList.toggle('scrolly', canAnimate)
anticipation(content)

/* ---------- Scroll: Lenis y ScrollTrigger en un solo bucle ---------- */
let lenis
if (!reduced()) {
  lenis = new Lenis({ anchors: false })
  lenis.on('scroll', ScrollTrigger.update)
  gsap.ticker.add(t => lenis.raf(t * 1000))
  gsap.ticker.lagSmoothing(0)
}



/* ---------- Demostración: la petición en ChatGPT cambia el panel ---------- */
let queue = []
const demo = $('[data-demo]')
const say = el => gsap.fromTo(el, { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, overwrite: true, clearProps: 'transform,opacity' })
function chat(n) {
  $$('[data-ask]', demo).forEach(b => b.setAttribute('aria-pressed', +b.dataset.ask === n))
  $$('[data-chat]', demo).forEach(c => { c.hidden = +c.dataset.chat !== n })
  const who = n === 4 ? 'web' : n === 5 ? 'qr' : n === 6 ? 'tel' : 'gpt'
  $$('[data-who]', demo).forEach(e => { e.hidden = e.dataset.who !== who }); $('.phone', demo).classList.toggle('paying', n > 3)
  return $$(`[data-chat="${n}"] p`, demo)
}
function view(n) {
  $$('[data-okt]', demo).forEach(e => { e.hidden = e.dataset.okt !== (n > 3 ? 'pay' : n ? 'gpt' : 'ai') })
  if (n > 3) n = 0 // el cobro ocurre sobre la web del negocio
  $('[data-board]', demo).classList.toggle('web', n === 0)
  $$('[data-nav]', demo).forEach(e => e.classList.toggle('on', +e.dataset.nav === n))
  $$('[data-view]', demo).forEach(v => { v.hidden = +v.dataset.view !== n })
  if (!scrolly) { const late = n === 2; $('.stats [data-nav="1"] b', demo).textContent = late ? '13' : '12'; $('.stats [data-nav="2"] b', demo).textContent = late ? '$315' : '$285' }
  if (reduced()) return
  const items = [...$(`[data-view="${n}"]`, demo).children]
  if (n !== 2 || !scrolly) gsap.fromTo(items, { y: 22, x: 30, opacity: 0 }, { y: 0, x: 0, opacity: 1, duration: 0.4, stagger: STAGGER, overwrite: true, clearProps: 'transform,opacity' })
}
const okEl = $('[data-ok]', demo), hide = el => { gsap.killTweensOf(el); gsap.to(el, { opacity: 0, duration: 0.2 }) }
function ask(n) { // con botones: la secuencia corre sola
  queue.forEach(c => c.kill()); queue = []
  const [q, a] = chat(n)
  if (reduced()) return view(n)
  const at = (s, f) => queue.push(gsap.delayedCall(s, f))
  hide(okEl); gsap.killTweensOf([q, a]); gsap.set(a, { opacity: 0 }); say(q)
  at(0.4, () => view(n)); at(0.65, () => say(a)); at(1, () => popIn(okEl))
}
let an = -1, ak = -1
function act(n, k) { // con scroll: 0 pregunta, 1 cambia el panel, 2 responde, 3 confirma
  if (n === an && k === ak) return
  if (n !== an) { const [q, a] = chat(n); gsap.killTweensOf([q, a]); gsap.set(a, { opacity: 0 }); say(q); if (ak > 2) hide(okEl); an = n; ak = 0 }
  const a = $$(`[data-chat="${n}"] p`, demo)[1]
  if (k > 0 && ak < 1) view(n)
  if (k > 1 && ak < 2) say(a); else if (k < 2 && ak > 1) hide(a)
  if (k > 2 && ak < 3) popIn(okEl); else if (k < 3 && ak > 2) hide(okEl)
  ak = k
}
$$('[data-nav="1"]', demo).forEach(e => e.classList.add('on'))

/* ---------- Historia: un día en el negocio. Portada y cuatro escenas; después, la página sigue con scroll normal ---------- */
const story = $('[data-story]'), pin = $('[data-pin]'), rail = $$('[data-rail]')
const chaps = $$('[data-chap]'), scenes = [$('.copy'), ...chaps]
const LEN = [0.9, 1.5, 1.5, 3.2, 1.5, 1.4], FIN = 5, SUM = LEN.reduce((a, b) => a + b) // pantallas de scroll por escena
const VIEW = [1, 0, 4, 2, 3], PAY = 3 // qué muestra la maqueta en cada escena: reservas, web, cobro (4 en línea, 5 con QR en caja, 6 kiosco y pago en el teléfono), ventas, horario
const START = LEN.map((_, i) => LEN.slice(0, i).reduce((a, b) => a + b, 0) / SUM)
const fits = matchMedia('(prefers-reduced-motion:no-preference) and (min-height:561px),(prefers-reduced-motion:no-preference) and (orientation:portrait) and (min-height:500px)')
let scrolly = root.classList.contains('scrolly'), now = null, jumping = false
const clamp = v => Math.min(1, Math.max(0, v))
const film = createFilm({ pin, demo, copy: scenes[0], chaps })
const REST = [0, 0.8, 0.85, 0.85, 0.85, 0.8] // dónde se detiene un salto a cada escena
const run = () => story.offsetHeight - pin.offsetHeight
const yOf = (s, x) => story.offsetTop + run() * (START[s] + x * LEN[s] / SUM)

/* Texto palabra por palabra: los títulos suben al entrar (60 ms entre palabras);
   los párrafos se iluminan con el scroll, en el tramo READ de su capítulo. */
const READ = [0.12, 0.55], READPAY = [0.05, 0.3] // el cobro dura más: su texto se lee en el primer tercio
const heads = $$('.chap h2'), paras = $$('.chap>p')
let texts, lit = {}
const span = (textContent, className = '') => Object.assign(document.createElement('span'), { textContent, className })
function splitWords() {
  texts ??= [...heads, ...paras].map(el => [el, [...el.childNodes].find(n => n.data?.trim())])
  lit = {}
  texts.forEach(([el, node]) => {
    el.replaceChildren(node); el.classList.toggle('split', scrolly)
    if (!scrolly) return
    const head = heads.includes(el), frag = document.createDocumentFragment()
    const spans = node.data.trim().split(' ').map((word, i) => {
      const s = span(word)
      if (i) frag.append(' ')
      if (head) { const mask = span('', 'w'); s.style.setProperty('--w', i); mask.append(s); frag.append(mask) } else frag.append(s)
      return s
    })
    if (!head) lit[scenes.findIndex(c => c.contains(el))] = spans
    el.replaceChildren(frag)
  })
}
const joinWords = () => texts?.forEach(([el, node]) => el.replaceChildren(node))
/* Zoom de texto de la app o del sistema que el CSS no puede quitar: se mide (--z) y la historia lo compensa en el teléfono */
const probe = Object.assign(document.createElement('i'), { textContent: 'mmmmmmmmmm', ariaHidden: 'true' })
probe.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;pointer-events:none;white-space:nowrap;font:20px/1 monospace'
const ink = document.createElement('canvas').getContext('2d')
function textZoom() {
  document.body.append(probe); probe.style.width = 'auto'
  const text = probe.getBoundingClientRect().width; probe.style.width = '10em'
  const em = probe.getBoundingClientRect().width / 200; probe.remove()
  if(!ink){root.style.setProperty('--z',1);return}
  ink.font = '20px monospace'
  const z = Math.max(em, text / ink.measureText(probe.textContent).width)
  root.style.setProperty('--z', z > 1.02 && z < 4 ? z.toFixed(3) : 1)
}
const layout = () => { textZoom(); scrolly ? film.measure() : film.clear() }
function tell() {
  if (!scrolly || !root.classList.contains('ready')) return
  const [s, x] = where()
  film.frame(s, x)
  chaps.forEach((e, i) => { const mine = i + 1 === s; e.classList.toggle('on', mine && x > (s === PAY ? 0.04 : 0.06) && (x < (s === PAY ? 0.95 : 0.92) || s === FIN)); e.classList.toggle('past', i + 1 < s || (mine && x > 0.5)) })
  next.classList.toggle('show', s === FIN && x > 0.6)
  if (lit[s]) { const [r0, r1] = s === PAY ? READPAY : READ, k = Math.ceil(clamp((x - r0) / (r1 - r0)) * lit[s].length); lit[s].forEach((e, i) => e.classList.toggle('lit', i < k)) }
  if (!jumping && s === PAY) x < 0.25 ? act(4, x < 0.09 ? 0 : x < 0.15 ? 2 : 3) : x < 0.55 ? act(5, x < 0.3 ? 1 : x < 0.35 ? 2 : 3) : act(6, x < 0.82 ? 0 : x < 0.84 ? 2 : 3)
  else if (!jumping && s > 0) act(VIEW[s - 1], x < 0.32 ? 0 : x < 0.5 ? 1 : x < 0.6 ? 2 : 3)
  if (s === now) return
  const first = now === null
  now = s; story.dataset.s = s; story.classList.toggle('run', s > 0)
  rail.forEach((b, i) => { b.classList.toggle('done', i <= s); i === s ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current') })
  if (s === 0) first ? gsap.delayedCall(0.6, () => { if (now === 0) act(1, 3) }) : act(1, 3)
}
const next = $('.next[data-next]') // señal al final de la historia: la página continúa
const inStory = () => scrollY < story.offsetTop + run()
// la maqueta sigue un poco al ratón
if (matchMedia('(hover:hover) and (pointer:fine)').matches) addEventListener('pointermove', e => {
  if (scrolly && inStory()) gsap.to(film.mouse, { x: e.clientX / innerWidth - 0.5, y: e.clientY / innerHeight - 0.5, duration: 0.5, overwrite: true, onUpdate: tell })
}, { passive: true })
function go(s, x = REST[s]) {
  if (!scrolly || !lenis) { (chaps[Math.max(0,s-1)] || story).scrollIntoView({block:'start'}); return }
  jumping = true
  lenis.scrollTo(yOf(s, x), { duration: 0.5, force: true, onComplete: () => { jumping = false; tell() } })
}
$$('[data-ask]').forEach(b => b.addEventListener('click', () => {
  if (scrolly) return go(VIEW.indexOf(+b.dataset.ask) + 1)
  $('.pho', demo).setAttribute('aria-live', 'polite'); ask(+b.dataset.ask)
}))
rail.forEach(b => b.addEventListener('click', () => go(+b.dataset.rail)))
$('[data-go]').addEventListener('click', () => go(1))
// con teclado: enfocar algo de un capítulo oculto lleva hasta él
scenes.forEach((c, i) => c.addEventListener('focusin', e => {
  if (!scrolly || !e.target.matches(':focus-visible')) return
  if (now !== i || !inStory()) go(i)
}))
demo.addEventListener('focusin', e => { if (scrolly && e.target.matches(':focus-visible') && now === 0 && innerWidth <= 960) go(1) })
/* Reproducción automática. Un gesto la detiene y, tras IDLE segundos sin gestos, sigue desde donde
   estés. El botón la apaga del todo; también se apaga al llegar al final. */
const SECS = [6, 13, 13, 34, 13, 12.5], WAIT = 3.5, IDLE = 3, END = 1 // SECS: segundos por escena, según lo que hay que leer
const autoBtn = $('[data-auto]'); let auto = scrolly && !location.hash, wanted = auto, playing = false, touching = false, pos = [0, 0], timer
function where() {
  const p = clamp((scrollY - story.offsetTop) / run())
  let s = LEN.length - 1; while (s && p < START[s]) s--
  return [s, clamp((p - START[s]) * SUM / LEN[s])]
}
const ended = () => scrollY > yOf(FIN, END) - 4
function advance(time, delta) {
  let [s, x] = pos
  x += Math.min(delta, 100) / 1000 / SECS[s]
  if (x >= 1 && s < FIN) { s++; x = 0 }
  const last = s === FIN && x >= END
  if (last) x = END
  pos = [s, x]
  lenis.scrollTo(yOf(s, x), { immediate: true, force: true })
  if (last) setAuto(wanted = false)
}
function label() { autoBtn.disabled=!scrolly; autoBtn.classList.toggle('playing', auto); autoBtn.setAttribute('aria-pressed', String(auto)); const value=t(auto ? 'Pausar la historia' : 'Reproducir la historia'); autoBtn.setAttribute('aria-label', value); autoBtn.querySelector('[data-auto-caption]').textContent=value }
function play() {
  if (playing) return
  timer?.kill(); pos = where(); jumping = false; playing = true; gsap.ticker.add(advance)
}
function pause() { if (playing) { playing = false; gsap.ticker.remove(advance) } }
function setAuto(on) { auto = on && scrolly; timer?.kill(); if (!auto) pause(); label() }
// no sigue si estás usando algo: un modal, un menú, el dedo en pantalla o el foco del teclado
const busy = () => touching || jumping || document.hidden || $('dialog[open],.wf-public-menu > button[aria-expanded=true]') || (document.activeElement !== autoBtn && document.activeElement?.matches('a:focus-visible,button:focus-visible'))
function arm(s = IDLE) {
  timer?.kill()
  if (auto && !playing) timer = gsap.delayedCall(s, () => { if (ended()) setAuto(wanted = false); else if (busy()) arm(); else play() })
}
const gesture = e => {
  if (e.type === 'touchstart') touching = true
  if (e.target.closest?.('[data-auto]') && (e.type !== 'keydown' || e.key === 'Enter' || e.key === ' ')) return
  pause(); arm()
  if (jumping && e.type !== 'pointerdown') { jumping = false; tell() } // un gesto corta el salto: el panel se pone al día
}
for (const n of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(n, gesture, { passive: true, capture: true })
for (const n of ['touchend', 'touchcancel']) addEventListener(n, e => { touching = e.touches.length > 0; arm() }, { passive: true })
for (const n of ['scroll', 'pointermove']) addEventListener(n, () => { if (!playing && auto) arm() }, { passive: true }) // la inercia y el ratón también cuentan
document.addEventListener('visibilitychange', () => { document.hidden ? pause() : arm() })
autoBtn.addEventListener('click', () => {
  if (!scrolly) return
  wanted = !auto; film.hold(auto)
  if (auto) return setAuto(false)
  if (ended()) lenis.scrollTo(0, { immediate: true, force: true }) // al final: vuelve a empezar
  setAuto(true); play()
})
addEventListener('scroll', tell, { passive: true })
const relayout = () => { jumping = false; layout(); tell() }
addEventListener('resize', relayout)
fits.addEventListener('change', () => { setAuto(false) // girar el teléfono cambia entre historia y página normal
  scrolly = fits.matches && !!lenis; root.classList.toggle('scrolly', scrolly); now = null
  film.clear(); an = -1; splitWords(); show(page); relayout(); setAuto(wanted); arm()
})

/* ---------- Hero ---------- */
let split
function words(delay = 0) {
  split?.revert(); split = null
  if (reduced()) return
  split = SplitText.create('[data-words]', { type: 'words', mask: 'words' })
  gsap.from(split.words, { yPercent: 115, duration: 0.5, stagger: STAGGER, delay })
}
function hero() {
  root.classList.add('ready')
  if (reduced()) return layout()
  words(0.1)
  $$('[data-hero]').forEach((el, i) => gsap.from(el, { y: 18, opacity: 0, delay: i ? 0.45 + i * STAGGER : 0, clearProps: 'all' }))
  $$('[data-dev]').forEach((el, i) => panelIn(el, { delay: 0.25 + i * 0.12, y: 40, inner: $('[data-in]', el) }))
  // el panel sube, el teléfono entra desde la derecha y empieza la demostración
  gsap.fromTo('[data-phone]', { x: 140, opacity: 0 }, { x: 0, opacity: 1, duration: 0.5, delay: 0.4, clearProps: 'transform,opacity' })
  gsap.set('[data-ok]', { opacity: 0 })
  layout(); tell()
  if (location.hash && location.hash !== '#planes') document.getElementById(location.hash.slice(1))?.scrollIntoView()
  label(); arm(WAIT)
}
Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1200))]).then(hero)

/* ---------- Entradas al hacer scroll ---------- */
if (!reduced()) {
  const once = (el, fn) => {
    if (el.getBoundingClientRect().bottom < 0) return // ya quedó atrás (recarga a mitad de página)
    gsap.set(el, { opacity: 0 })
    ScrollTrigger.create({ trigger: el, start: 'top 88%', once: true, onEnter: () => { gsap.set(el, { clearProps: 'opacity' }); fn() } })
  }
  const title = h => { const s = SplitText.create(h, { type: 'words', mask: 'words' }); gsap.from(s.words, { yPercent: 115, duration: 0.5, stagger: STAGGER, onComplete: () => s.revert() }) }
  $$('h2[data-panel]').forEach(el => once(el, () => title(el)))
  $$('[data-panel]:not(h2)').forEach(el => once(el, () => panelIn(el)))
  $$('[data-fly]').forEach(el => once(el, () => {
    gsap.fromTo(el, { x: 180 * el.dataset.fly, opacity: 0 }, { x: 0, opacity: 1, duration: 0.5, clearProps: 'transform,opacity' })
    gsap.fromTo($('[data-in]', el), { x: 8 * el.dataset.fly }, { x: 0, duration: 0.2, delay: 0.5, clearProps: 'transform' })
  }))
  // el banner nace como una línea vertical y se abre; su contenido llega 8px después
  $$('[data-banner]').forEach(w => once(w, () => {
    const b = $('.banner', w), t = $('[data-in]', w)
    gsap.fromTo(b, { clipPath: 'inset(0% 49% 0% 49% round 99px)' }, { clipPath: 'inset(0% 0% 0% 0% round 34px)', duration: 0.5, clearProps: 'clipPath' })
    gsap.set(t, { x: 8 }); gsap.to(t, { x: 0, duration: 0.2, delay: 0.5, clearProps: 'transform' })
  }))
  $$('[data-group]').forEach(el => once(el, () => groupIn($$('[data-item]', el))))
}

if (!reduced()) gsap.to('[data-spin]', { rotation: 360, transformOrigin: '50% 50%', ease: 'none', scrollTrigger: { trigger: '.story', start: 'top top', end: 'bottom top', scrub: true } })

/* ---------- Fondo: solo avanza cuando tú haces scroll ---------- */
const PAL = { light: ['#ffffff', '#dceaff', '#a9ccff', '#d9d8ff', '#ffffff'], dark: ['#030b1f', '#0a2f9e', '#1c6bff', '#5a2fc2', '#04113a'] }
const pal = P => PAL[root.dataset.wfTheme === 'dark' ? 'dark' : 'light'].map(P.getShaderColorFromString)
let repaint
const bg = () => import('@paper-design/shaders').then(P => {
  const el = $('[data-shader]')
  const m = new P.ShaderMount(el, P.meshGradientFragmentShader, {
    u_colors: pal(P), u_colorsCount: 5,
    u_distortion: 0.85, u_swirl: 0.35, u_grainMixer: 0, u_grainOverlay: 0, u_fit: 0, u_scale: 1.2, u_rotation: 0,
    u_originX: 0.5, u_originY: 0.5, u_offsetX: 0, u_offsetY: 0, u_worldWidth: 0, u_worldHeight: 0,
  }, undefined, 0, 42000, 0.5, 120000)
  repaint = () => m.setUniforms({ u_colors: pal(P) })
  if (!reduced()) ScrollTrigger.create({ trigger: '.story', start: 'top top', end: 'bottom top', onUpdate: s => m.setFrame(42000 + s.progress * 9000) })
}).catch(() => {}) // sin WebGL queda el degradado CSS
if (!reduced() && !navigator.connection?.saveData) (window.requestIdleCallback ?? setTimeout)(bg)

/* ---------- Modales ---------- */
let previousFocus
const closingDialogs=new WeakSet()
function openModal(d) {
  if (d.open) return
  pause(); timer?.kill()
  previousFocus=document.activeElement
  d.style.setProperty('--bd', 1); d.showModal(); lenis?.stop(); popIn($('.modal', d))
  d.querySelector('[data-close]')?.focus({preventScroll:true})
  if(d.id==='planes') d.querySelector('.pricing-wrapper')?.scrollTo({top:0,behavior:'instant'})
}
function revealHash(){if (location.hash === '#planes') openModal($('#planes'))}
addEventListener('hashchange', revealHash)
function closeModal(d) { if(!d.open||closingDialogs.has(d))return; closingDialogs.add(d); d.style.setProperty('--bd', 0); popOut($('.modal', d)).then(() => { d.close(); closingDialogs.delete(d); lenis?.start(); arm(); if(d.id==='planes'&&location.hash==='#planes') history.replaceState(history.state,'',location.pathname+location.search); if(previousFocus instanceof HTMLElement&&!previousFocus.closest('[inert]'))previousFocus.focus(); else document.querySelector('.wf-menu-trigger')?.focus() }) }
$$('dialog').forEach(d => {
  d.addEventListener('cancel', e => { e.preventDefault(); closeModal(d) })
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) closeModal(d) })
  if(d.id==='planes'){
    // A touch carousel gesture can cause browsers to omit the following
    // synthesized click. A deliberate tap on the close control remains usable.
    const close=d.querySelector('[data-close]')
    let start=null
    close?.addEventListener('pointerdown',e=>{
      start=e.isPrimary&&e.pointerType!=='mouse'?{id:e.pointerId,x:e.clientX,y:e.clientY}:null
    })
    close?.addEventListener('pointercancel',()=>{start=null})
    close?.addEventListener('pointerup',e=>{
      const tap=start;start=null
      if(tap&&tap.id===e.pointerId&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<12)closeModal(d)
    })
  }
})
const tabs = $$('#tour [role=tab]'), panes = $$('#tour [role=tabpanel]')
function step(n, animate) {
  tabs.forEach((t, i) => { t.setAttribute('aria-selected', i === n); t.tabIndex = i === n ? 0 : -1 })
  panes.forEach((p, i) => { p.hidden = i !== n })
  if (animate && !reduced()) gsap.fromTo($('.vis', panes[n]).children, { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, stagger: STAGGER, clearProps: 'all' })
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => step(i, true))
  t.addEventListener('keydown', e => {
    const n = { ArrowRight: i + 1, ArrowLeft: i + 3, Home: 0, End: 3 }[e.key]
    if (n !== undefined) { e.preventDefault(); step(n % 4, true); tabs[n % 4].focus() }
  })
})
$$('[data-tour]').forEach(b => b.addEventListener('click', () => { step(+b.dataset.tour); queueMicrotask(() => openModal($('#tour'))) }))
$$('[data-open]').forEach(b => b.addEventListener('click', () => openModal($('#' + b.dataset.open))))
$$('a[href="#planes"]').forEach(a=>a.addEventListener('click',event=>{event.preventDefault();queueMicrotask(()=>openModal($('#planes')))}))

const t = s => (lang === 'en' ? EN[s] ?? s : s)

/* ---------- Toast ---------- */
const toastEl = $('.toast'); let toastT
function toast(msg) {
  clearTimeout(toastT); toastEl.textContent = msg; toastEl.hidden = false; popIn(toastEl)
  toastT = setTimeout(() => popOut(toastEl).then(() => { toastEl.hidden = true }), 2400)
}

/* ---------- Plantillas: dos grupos de tres ---------- */
const cards = $$('[data-fan] article'), dots = $$('[data-dots] button'); let page = 0
function show(n, dir) {
  page = (n + 2) % 2
  cards.forEach((c, i) => { c.hidden = Math.floor(i / 3) !== page })
  dots.forEach((d, i) => (i === page ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')))
  if (dir && !reduced()) {
    const now = cards.filter(c => !c.hidden)
    gsap.fromTo(dir > 0 ? now : now.reverse(), { x: 36 * dir, opacity: 0 }, { x: 0, opacity: 1, stagger: STAGGER, clearProps: 'transform,opacity', overwrite: true })
  }
}
show(0)
$('[data-prev]').addEventListener('click', () => show(page - 1, -1))
$('[data-template-next]').addEventListener('click', () => show(page + 1, 1))
dots.forEach((d, i) => d.addEventListener('click', () => { if (i !== page) show(i, i > page ? 1 : -1) }))

/* ---------- Idioma ---------- */
let lang = 'es'
const nodes = [], attrs = []
const walk = document.createTreeWalker(content, NodeFilter.SHOW_TEXT)
while (walk.nextNode()) { const n = walk.currentNode, s = n.data.trim(); if (EN[s] && !n.parentElement.closest('script,[data-per],h1,#landing-plan-mount,#landing-feedback-mount')) nodes.push([n, n.data, s]) }
$$('[aria-label],[alt],[aria-roledescription]',content).filter(el=>!el.closest('#landing-plan-mount,#landing-feedback-mount')).forEach(el => ['aria-label', 'alt', 'aria-roledescription'].forEach(a => { const v = el.getAttribute(a); if (EN[v]) attrs.push([el, a, v]) }))
const lines = $$('.ln:not(.hi),.hi .tx').map(l => l.textContent)
export function setLandingLanguage(l) {
  if(lang===l){label();return}
  split?.revert(); split = null; joinWords()
  lang = l
  nodes.forEach(([n, full, s]) => { n.data = full.replace(s, t(s)) })
  $$('.ln:not(.hi),.hi .tx').forEach((el, i) => { el.textContent = t(lines[i]) }) // SplitText recrea estos nodos
  attrs.forEach(([el, a, v]) => el.setAttribute(a, t(v)))
  label(); splitWords(); relayout(); ScrollTrigger.refresh()
}
// The platform owns language and appearance. Sync the visual demo with it.
if (root.lang === 'en') setLandingLanguage('en')
else splitWords()
new MutationObserver(() => repaint?.()).observe(root,{attributeFilter:['data-wf-theme']})
relayout()
label()
revealHash()
