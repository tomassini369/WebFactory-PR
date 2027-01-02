// Un día en tu negocio: cada fotograma se calcula a partir del scroll (capítulo s, avance x).
// Capítulos: 0 portada, 1 abre, 2 atiende, 3 cobra (web, QR y kiosco), 4 ventas, 5 cierra. Las entradas con tiempo viven en main.js.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const lerp = (a, b, t) => a + (b - a) * t
const seg = (x, a, b) => clamp((x - a) / (b - a))
const ease = (x, a, b) => { const t = seg(x, a, b); return t * t * (3 - 2 * t) }

const TIMES = [[7 * 60 + 45, 7 * 60 + 58], [11 * 60 + 30, 11 * 60 + 47], [16 * 60 + 40, 17 * 60 + 5], [18 * 60, 18 * 60 + 12], [20 * 60 + 15, 20 * 60 + 30]] // hora al entrar y al salir de cada escena
// movimiento de cámara de cada escena: [escala, x%, y%] al entrar y al salir. src: foto o, más adelante, video
const PLAY = [[0.3, 2.12], [1.86, 3.12], [2.86, 5.12], [4.86, 6]] // cuándo entra y sale cada escena filmada; cobro y ventas comparten la tercera
const CUE = [0.75, 1.86, 3.5, 5.25] // cuándo arranca cada video; el escaneo espera al QR del kiosco. Los que no se repiten quedan en su último cuadro
const SHOTS = [ // [escala, x %, y %]: el rostro queda entre el texto y el panel
  { from: [1.08, 0, 0], to: [1.24, -5, -10] },
  { from: [1.2, -4, -4], to: [1.14, -7, 0] },
  { from: [1.34, -14, -8], to: [1.24, -11, -9] },
  { from: [1.24, 8, -9], to: [1.1, 5, -4] },
]

export function createFilm({ pin, demo, copy, chaps }) {
  const $ = (s, r = pin) => r.querySelector(s), $$ = (s, r = pin) => [...r.querySelectorAll(s)]
  const dv = $('.devices'), pan = $('.pan'), pho = $('.pho'), tilt = $('.pan3d'), beam = $('.beam'), day = $('.day'), shots = $$('.shot'), badge = $('.badge'), clock = $('.clock'), time = $('.clock b')
  const rest = [$('.made'), $('.lead'), $('.cta'), $('.ticks')], bars = $$('.chart p'), booked = $('.stats [data-nav="1"] b'), sold = $('.stats [data-nav="2"] b')
  const kio = $('.kio'), tap = $('.tap'), ok = $('.ok'), kItem = $('.kio-o .it'), kScan = $('.kio-q'), kQr = $('[data-qrpay]'), pick = $('[data-pick]'), kOne = $('.kio li em i'), sums = $$('[data-k]'), ways = $$('[data-ways] li')
  // los videos se descargan al empezar la historia; mientras tanto, o si fallan, queda la foto
  const films = $$('.shot video')
  let asked = false, last
  async function load() {
    if (asked || navigator.connection?.saveData) return
    asked = true
    for (const v of films) {
      v.addEventListener('loadeddata', () => { v.classList.add('lista'); if (last) frame(...last) }, { once: true })
      v.preload = 'auto'
      try {
        v.src = v.dataset.src
        v.onerror = () => { v.onerror = null; v.src = v.dataset.src }
      } catch { v.src = v.dataset.src }
      v.load()
    }
  }
  // los dispositivos 3D también llegan después de la portada
  const canvas = $('[data-d3]'), PAID = 0.93 // avance en que termina el recorrido 3D
  let d3 = null, use = false, chosen = 0, chosenLanguage = document.documentElement.lang, waitingForLanguage = false, marks, box
  async function load3d() {
    try {
      const m = await import('./dispositivos.js')
      marks = m.WAYS.map(s => (s / m.LENGTH) * PAID)
      d3 = await m.createDevices(canvas); Object.assign(d3, { onlost: () => { use = false; if (last) frame(...last) }, onready: () => { if (waitingForLanguage && last) frame(...last) } })
      if (box) d3.size(...box)
      if (last) frame(...last)
    } catch { d3 = null }
  }
  let begun = false
  const start3d = () => { if (begun || navigator.connection?.saveData) return; begun = true; load3d() }
  let held = false // pausado con el botón
  const run = (v, on) => { if (on && !held) { if (v.paused) v.play()?.catch(() => {}) } else if (!v.paused) v.pause() }
  const hold = on => { held = on; if (last) frame(...last) }
  const touched = new Set(), mouse = { x: 0, y: 0 }
  const css = (el, o) => { touched.add(el); for (const k in o) if (el.style[k] !== o[k]) el.style[k] = o[k] }
  let W, H, wide, base, em, poses, hole, spots

  const off = el => { let x = 0, y = 0, e = el; while (e && e !== pin) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent } return { x, y, w: el.offsetWidth, h: el.offsetHeight, cx: x + el.offsetWidth / 2, cy: y + el.offsetHeight / 2 } }

  function measure() {
    W = pin.offsetWidth; H = pin.offsetHeight; wide = innerWidth > 960
    const top = off($('.hero-grid')).y, zero = { x: 0, y: 0, s: 1, rx: 0, ry: 0 }
    const tag = $('.tag'); tag.style.translate = ''
    if (wide) { const b = off(tag); css(tag, { translate: `${W * 0.72 - b.cx}px ${H - 26 - b.cy}px` }) }
    base = off(dv); em = parseFloat(getComputedStyle(dv).fontSize)
    const text = Math.max(...chaps.map(c => c.offsetHeight)) + clock.offsetHeight + 12
    const P = (cx, cy, s, rx, ry) => ({ x: cx - base.cx, y: cy - base.cy, s, rx, ry })
    if (wide) {
      const s = Math.min(0.9, (W * 0.46) / base.w), cx = W * 0.72
      poses = [zero, P(cx, H * 0.55, s, 4, -13), P(cx + W * 0.01, H * 0.54, s, 3, -8), P(cx, H * 0.55, s, 4, -11), P(cx - W * 0.01, H * 0.55, s * 1.04, 6, -14), P(cx, H * 0.56, s, 4, -9)]
    } else { // en vertical el texto va arriba y la maqueta apoya abajo; entre ambos queda la escena
      const free = H - top - text - 40, used = parseFloat(getComputedStyle(demo).getPropertyValue('--used')) || 300, [ew, eh] = demo.offsetWidth > 480 ? [56, 42] : [36, 44],
        design = Math.min(demo.offsetWidth / ew, (H - used) / eh) * eh, // alto previsto; el real puede venir agrandado por el zoom de texto
        s = Math.min(0.92 * design, free) / base.h, cy = H - 22 - (base.h * s) / 2
      poses = [zero, P(W * 0.52, cy, s, 2, -7), P(W * 0.48, cy, s, 2, 7), P(W * 0.5, cy, s, 2, -5), P(W * 0.52, cy, s, 4, -5), P(W * 0.5, cy, s, 2, 6)]
    }
    const from = top + text + 22, low = from + (H - from) * 0.37 // los dispositivos quedan abajo; arriba se ve el local
    box = wide ? [W, H, { cx: 0.775, cy: 0.69, w: 0.35, h: 0.5 }, false] : [W, H, { cx: 0.5, cy: (low + H - 14) / 2 / H, w: 0.78, h: (H - 14 - low) / H }, true]
    const cut = wide ? { x: Math.round(W * 0.41), y: 0 } : { x: 0, y: Math.round(from + (low - from) * 0.4) }
    Object.assign(cut, { w: W - cut.x, h: H - cut.y }); box[2].cut = cut
    Object.assign(canvas.style, { left: cut.x + 'px', top: cut.y + 'px', width: cut.w + 'px', height: cut.h + 'px' }); d3?.size(...box)
    const spot = el => { let x = el.offsetWidth / 2, y = el.offsetHeight / 2; for (let e = el; e && e !== kio; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop } return { x, y } }
    spots = [spot($('.kio li em')), spot(kQr)]
    hole = { l: base.x + base.w * 0.06, t: base.y + base.h * 0.12, r: W - base.x - base.w * 0.94, b: H - base.y - base.h * 0.88 }
    const room = $('.hero-grid').offsetHeight - copy.offsetHeight - 14, z = clamp(room / base.h, 0.3, 1)
    demo.style.setProperty('--zs', z.toFixed(3)); demo.style.setProperty('--zy', Math.round((demo.offsetHeight - base.h) * z) + 'px')
  }

  function camera(g) { // reposa en cada escena y viaja a la siguiente mientras la luz cambia
    let i = 0; while (i < 5 && g >= i + 1.22) i++
    if (i === 5) return poses[5]
    const a = poses[i], b = poses[i + 1], raw = seg(g, i ? i + 0.8 : 0.3, i + 1.22), t = raw * raw * (3 - 2 * raw), arc = Math.sin(Math.PI * raw), m = k => lerp(a[k], b[k], t)
    return { x: m('x'), y: m('y') + arc * (i ? H * 0.05 : -16), s: m('s') * (1 - arc * 0.07), rx: m('rx') + arc * 7, ry: m('ry') + (i ? arc * 16 : 0) }
  }

  const lang = () => document.documentElement.lang === 'en'
  function setClock(g) {
    const i = clamp(Math.floor(g) - 1, 0, 4), x = g - 1 - i, [a, b] = TIMES[i], next = TIMES[i + 1]
    const m = Math.round(next && x > 0.8 ? lerp(b, next[0], ease(x, 0.8, 1)) : lerp(a, b, seg(x, 0, 0.8))), h = Math.floor(m / 60), pm = h > 11
    const txt = `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${lang() ? (pm ? 'PM' : 'AM') : pm ? 'p. m.' : 'a. m.'}`
    if (time.textContent !== txt) time.textContent = txt
  }

  function frame(s, x) {
    if (!base) return
    last = [s, x]
    const g = s + x
    // portada: el texto se aparta y la foto del panel se abre hasta ser el local
    const p = ease(g, 0.28, 0.78)
    rest.forEach((e, i) => css(e, { transform: p ? `translateY(${-p * (40 + i * 30)}px)` : '' }))
    css(badge, { opacity: p ? String(1 - seg(p, 0, 0.5)) : '' })
    css(copy, { opacity: p ? String(1 - seg(p, 0, 0.75)) : '' })
    const m = 1 - ease(g, 0.25, 1)
    tilt.style.setProperty('--t', m.toFixed(3)); demo.style.setProperty('--m', m.toFixed(3)); touched.add(tilt)
    const o = ease(g, 0.36, 0.98), k = 1 - o
    css(day, { visibility: o ? 'visible' : 'hidden', clipPath: k ? `inset(${hole.t * k}px ${hole.r * k}px ${hole.b * k}px ${hole.l * k}px round ${26 * k}px)` : 'none' })

    // escenas: cada una entra fundida sobre la anterior y la cámara nunca se detiene
    shots.forEach((el, i) => {
      const [t0, t1] = PLAY[i], u = seg(g, t0, t1), a = i ? ease(g, t0, t0 + 0.26) : 1, gone = i < 3 && g > t1 + 0.01
      css(el, { visibility: a && !gone && o ? 'inherit' : 'hidden', opacity: a.toFixed(3) })
      const vid = el.querySelector('video') // corre a su ritmo mientras la escena se ve
      if (vid?.classList.contains('lista')) {
        run(vid, a && !gone && o && g >= CUE[i] && !vid.ended)
        if (g < CUE[i] - 0.06 && vid.currentTime && !vid.seeking) vid.currentTime = 0 // al volver atrás, desde el principio
      }
      if (!a || gone) return
      const { from, to } = SHOTS[i], v = j => lerp(from[j], to[j], u)
      const move = { transform: `translate(${(v(1) * (wide ? 1 : 0.2)).toFixed(2)}%,${(v(2) * (wide ? 1 : 0.2)).toFixed(2)}%) scale(${v(0).toFixed(4)})` }
      for (const e of el.children) css(e, move)
    })
    if (g > 0.02) start3d()
    if (g > 0.5) load()
    css(clock, { opacity: ease(g, 0.9, 1.06).toFixed(3) })
    if (g >= 0.9) setClock(Math.max(1, g))

    // dispositivos 3D: cada escena decide al entrar si está lista; si no, se cuenta con las tarjetas
    const sc = Math.max(1, s)
    if (chosenLanguage !== document.documentElement.lang) {
      chosenLanguage = document.documentElement.lang; waitingForLanguage = true; use = false
    }
    if (sc !== chosen || (s === 0 ? g < 0.8 : x < 0.01) || waitingForLanguage) {
      chosen = sc; use = !!d3 && !d3.weak && d3.ready(sc)
      if (use) waitingForLanguage = false
    }
    if (use && !d3.ready(sc)) use = false
    const seen = !use ? 0 : s === 0 ? ease(g, 0.88, 1) : (s === 1 ? 1 : ease(x, 0, 0.07)) * (s === 5 ? 1 : 1 - ease(x, 0.94, 0.995))
    css(canvas, { opacity: seen.toFixed(3), visibility: seen ? 'visible' : 'hidden', transform: seen < 1 ? `translateY(${((1 - seen) * (s && x > 0.5 ? -4 : 5)).toFixed(2)}%)` : '' })
    if (d3) { if (s) d3.at(s, clamp(x / PAID)); else d3.at(1, 0); d3.show(seen > 0) }
    const cards = !use ? 1 : s === 0 ? 1 - ease(g, 0.8, 0.94) : 0
    css(dv, { opacity: cards < 1 ? cards.toFixed(3) : '', visibility: cards ? '' : 'hidden' })

    // maqueta
    const c = camera(g), live = Math.min(1, g * 2)
    const rx = c.rx + Math.cos(g * 2.3) * 1.6 * live - mouse.y * 5, ry = c.ry + Math.sin(g * 2.1) * 2.4 * live + mouse.x * 7, y = c.y + (wide ? Math.cos(g * 3.1) * 8 * live : 0)
    css(dv, { transform: `translate(${c.x.toFixed(1)}px,${y.toFixed(1)}px) perspective(1300px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(${c.s.toFixed(4)})` })
    // en el cobro el teléfono se aparta y el panel pasa a ser el kiosco
    const f = ease(g, 4.9, 5.2), away = use ? 0 : ease(g, 3.42, 3.48) * (1 - ease(g, 3.7, 3.76)), K = use ? 0 : ease(g, 3.44, 3.49) * (1 - ease(g, 3.96, 4.03)), kx = seg(g, 3.49, 3.7)
    css(pho, { translate: `${wide ? (1.2 * f + 16 * away) * em : 0}px ${wide ? 0 : 20 * away * em}px`, scale: String(1 + f * 0.05), rotate: away ? `${away * 14}deg` : '', opacity: away ? String(1 - away) : '' })
    css(pan, { translate: `${wide ? 5 * away * em : 0}px ${wide ? 0 : 8 * away * em}px`, scale: String(1 + away * (wide ? 0.1 : 0)) })
    css(kio, { opacity: K.toFixed(3) }); css(ok, { visibility: away > 0.1 || (!wide && s === 4) ? 'hidden' : '' })
    if (K) { // un toque en «Añadir», la orden se llena, otro toque elige QR y el pago sigue en el teléfono
      const added = ease(kx, 0.22, 0.45), [ka, kb] = [spots[0], spots[1]], mv = ease(kx, 0.45, 0.68), scan = ease(kx, 0.78, 0.95), press = 1 - 0.3 * (Math.exp(-(((kx - 0.2) / 0.035) ** 2)) + Math.exp(-(((kx - 0.74) / 0.035) ** 2)))
      css(tap, { opacity: String(seg(kx, 0.04, 0.12) * (1 - scan)), transform: `translate(${lerp(ka.x, kb.x, mv).toFixed(1)}px,${lerp(ka.y, kb.y, mv).toFixed(1)}px) scale(${press.toFixed(3)})` })
      css(kScan, { opacity: scan.toFixed(2) }); css(kQr, { background: kx > 0.74 ? 'var(--blue)' : '' })
      css(kItem, { opacity: added.toFixed(2) }); css(kOne, { opacity: added.toFixed(2) })
      sums.forEach(e => { const v = '$' + (+e.dataset.k * added).toFixed(2); if (e.textContent !== v) e.textContent = v })
    }
    if (s === 3) ways.forEach((e, i) => e.classList.toggle('lit', i === (x < (use ? marks[0] : 0.25) ? 0 : x < (use ? marks[1] : 0.45) ? 1 : 2))), pick.classList.toggle('sel', x > 0.79)
    const t = s > 0 && s !== 3 ? seg(x, 0.2, 0.36) : 0, tt = t * t * (3 - 2 * t), [ax, ay, bx, by] = wide || dv.offsetWidth > 480 ? [47, 13, 20, 17] : [22, 30, 18, 12], hop = Math.sin(Math.PI * t)
    css(beam, { opacity: t > 0 && t < 1 ? String(hop ** 0.5) : '0', transform: `translate(${lerp(ax, bx, tt)}em,${lerp(ay, by, tt) - hop * 9}em) scale(${1 + hop * 0.7})` })
    if (s === 4) bars.forEach((b, i) => css(b, { transform: `translateX(${((1 - ease(x, 0.3 + i * 0.05, 0.42 + i * 0.05)) * 1.4).toFixed(2)}em)`, opacity: ease(x, 0.3 + i * 0.05, 0.42 + i * 0.05).toFixed(2) }))
    const before = s === 0 ? 285 : s === 1 ? 0 : s < 4 ? 115 : 315, cash = '$' + Math.round(s === 4 ? lerp(115, 315, ease(x, 0.3, 0.62)) : before).toLocaleString('en-US'), n = String(s < 2 || (s === 2 && x < 0.42) ? 12 : 13)
    if (sold.textContent !== cash) sold.textContent = cash
    if (booked.textContent !== n) booked.textContent = n
    chaps.forEach((ch, i) => { const d = i + 1.5 - g; if (Math.abs(d) < 0.8) css(ch, { transform: `translateY(${(Math.max(0, d + 0.5) * H * (wide ? 0.04 : 0.012)).toFixed(1)}px)` }) })
  }

  function clear() {
    touched.forEach(e => ['transform', 'translate', 'scale', 'rotate', 'opacity', 'visibility', 'clipPath'].forEach(k => { e.style[k] = '' }))
    tilt.style.removeProperty('--t'); for (const v of ['--m', '--zs', '--zy']) demo.style.removeProperty(v)
    booked.textContent = '12'; sold.textContent = '$285'; films.forEach(v => v.pause()); d3?.show(false); last = null; touched.clear(); base = null
  }
  return { measure, frame, clear, mouse, hold }
}
