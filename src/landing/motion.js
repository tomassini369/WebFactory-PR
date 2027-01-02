// Los cinco principios de movimiento. Cada animación dura entre 200 y 500 ms;
// la única excepción son los 80 ms de anticipación al presionar.
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'
import { CustomEase } from 'gsap/CustomEase'

gsap.registerPlugin(ScrollTrigger, SplitText, CustomEase)
const q = matchMedia('(prefers-reduced-motion: reduce)')
export const reduced = () => q.matches
export { gsap, ScrollTrigger, SplitText }

// 1. Easing: una sola curva para entradas.
CustomEase.create('enter', '0.22,1,0.36,1')
gsap.defaults({ ease: 'enter', duration: 0.4 })

// 2. Stagger entre tarjetas y elementos de lista.
export const STAGGER = 0.06

// 4. Follow-through: el panel se detiene y su contenido recorre 8px más en 200 ms.
export function panelIn(panel, { delay = 0, y = 28, inner = panel.querySelector(':scope > [data-in], :scope > :not([data-panel]) [data-in]') } = {}) {
  if (reduced()) return
  const tl = gsap.timeline({ delay })
  if (inner) tl.set(inner, { y: 8 }, 0)
  tl.fromTo(panel, { y, opacity: 0 }, { y: 0, opacity: 1, clearProps: 'transform,opacity' }, 0)
  if (inner) tl.to(inner, { y: 0, duration: 0.2, clearProps: 'transform' }, 0.4)
  return tl
}

export function groupIn(items) {
  items.forEach((el, i) => panelIn(el, { delay: i * STAGGER, y: 22, inner: el.querySelector('[data-in]') }))
}

// 5. Overshoot: resorte real (rigidez 300, amortiguación 20, masa 1).
// Desde escala 0.63 su pico natural es 1.04, y se asienta en 1 a los 500 ms.
const W = Math.sqrt(300), Z = 20 / (2 * W), WD = W * Math.sqrt(1 - Z * Z)
const raw = t => 1 - Math.exp(-Z * W * t) * (Math.cos(WD * t) + (Z * W / WD) * Math.sin(WD * t))
const spring = p => (p >= 1 ? 1 : raw(p * 0.5))
export function popIn(el) {
  gsap.killTweensOf(el)
  if (reduced()) return gsap.fromTo(el, { opacity: 0 }, { opacity: 1, scale: 1, duration: 0.2 })
  gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.2 })
  return gsap.fromTo(el, { scale: 0.63 }, { scale: 1, duration: 0.5, ease: spring, clearProps: 'transform' })
}
export const popOut = el => { gsap.killTweensOf(el); return gsap.to(el, { opacity: 0, scale: reduced() ? 1 : 0.96, duration: 0.2 }) }

// 3. Anticipación: la acción espera a que se completen los 80 ms del gesto.
const PRESS = 80, SEL = 'a[href],button'
export function anticipation(scope) {
  let el, at = 0
  const release = () => { const e = el; el = null; if (e) setTimeout(() => e.classList.remove('pressed'), Math.max(0, PRESS - (performance.now() - at))) }
  const press = e => { el?.classList.remove('pressed'); el = e; at = performance.now(); e.classList.add('pressed') }
  addEventListener('pointerdown', e => { const t = e.target.closest?.(SEL); if (t && scope.contains(t) && !e.button && !reduced()) press(t) })
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, release)
  addEventListener('click', e => {
    const t = e.target.closest?.(SEL)
    if (!t || !scope.contains(t) || !e.isTrusted || reduced() || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    if (!e.detail) { press(t); release() } // teclado
    // React owns plan navigation and touch gestures; keep the visual press
    // but never replay a click after the active card may have changed.
    if (t.closest('#planes')) return
    const left = PRESS - (performance.now() - at)
    if (left <= 0) return
    e.preventDefault(); e.stopImmediatePropagation()
    setTimeout(() => t.click(), left)
  }, true)
}
