// Dispositivos 3D de la historia (abre, atiende, cobra, ventas, cierra) sobre un mismo counter.
// Se carga aparte cuando empieza la historia. Cada fotograma sale del avance de la escena (0 a 1).
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { gsap } from './motion.js'

export const LENGTH = 38, WAYS = [6, 19.6] // cobro: duración interna en segundos; cuándo empiezan la caja y el kiosco
const clamp = v => Math.min(1, Math.max(0, v)), smooth = v => { v = clamp(v); return v * v * v * (v * (v * 6 - 15) + 10) }
const V = (x, y, z) => new T.Vector3(x, y, z)

export async function createDevices(canvas) {
  const small = Math.min(innerWidth, innerHeight) < 600
  const R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }) // sin WebGL lanza un error y quedan las tarjetas
  R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.05
  const S = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 0.1, 100)
  S.environment = new T.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.03).texture; S.environmentIntensity = 0.55

  // luz de tarde, como en el video: sol cálido desde la puerta y relleno azul del otro lado
  const sun = new T.DirectionalLight('#ffbf78', 2.7); sun.position.set(-5, 6, -1.5); sun.castShadow = true
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 5, bottom: -4 }); sun.shadow.radius = 7; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02
  const key = new T.DirectionalLight('#fff1df', 1.5); key.position.set(3, 5, 7)
  const blue = new T.DirectionalLight('#6fa4ff', 1.1); blue.position.set(7, 2, -3); S.add(sun, sun.target, key, key.target, blue, blue.target)

  // ---------- materiales ----------
  const alu = new T.MeshStandardMaterial({ color: '#b9bec7', metalness: 0.95, roughness: 0.33 })
  const dark = new T.MeshStandardMaterial({ color: '#22252b', metalness: 0.75, roughness: 0.36 })
  const steel = new T.MeshStandardMaterial({ color: '#2f4a78', metalness: 0.9, roughness: 0.27 })
  const black = new T.MeshPhysicalMaterial({ color: '#050608', roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.04 })
  const keyM = new T.MeshStandardMaterial({ color: '#15171b', roughness: 0.6 })
  // con su propio envMap: así la intensidad del reflejo no depende de la escena y no lava el texto
  const glass = new T.MeshPhysicalMaterial({ color: '#000', specularIntensity: 0.025, roughness: 0.4, metalness: 0, transparent: true, blending: T.AdditiveBlending, depthWrite: false, envMap: S.environment, envMapIntensity: 0.6 })

  const mesh = (g, m, x = 0, y = 0, z = 0, o) => { const e = new T.Mesh(g, m); e.position.set(x, y, z); e.castShadow = e.receiveShadow = true; o?.add(e); return e }
  const box = (w, h, d, r, m, ...p) => mesh(new RoundedBoxGeometry(w, h, d, 5, r), m, ...p)
  function rr(w, h, r) {
    const s = new T.Shape(), x = -w / 2, y = -h / 2
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2)
    s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s
  }
  // losa de esquinas redondas con canto suave: cuerpo de teléfono, tableta, tapa y base
  function slab(w, h, d, r, b, m, ...p) {
    const g = new T.ExtrudeGeometry(rr(w - b * 2, h - b * 2, r - b), { depth: d - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 5, curveSegments: 20 }); g.translate(0, 0, -(d - b * 2) / 2)
    return mesh(g, m, ...p)
  }
  function flat(w, h, r) {
    const g = new T.ShapeGeometry(rr(w, h, r), 18), a = g.attributes.position, uv = g.attributes.uv
    for (let i = 0; i < a.count; i++) uv.setXY(i, a.getX(i) / w + 0.5, a.getY(i) / h + 0.5)
    return g
  }
  const loader = new T.TextureLoader(), cache = {}
  const lang = () => (document.documentElement.lang === 'en' ? 'en' : 'es')
  const tex = (n, l = lang()) => (cache[l + n] ??= new Promise((ok, no) => loader.load(`/landing/dispositivos/${l}/${n}.webp`, t => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = R.capabilities.getMaxAnisotropy(); ok(t) }, undefined, no)))
  // lectura más nítida de la imagen al reducirse: sin esto el texto sale suave
  const crisp = m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', T.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'texture2D( map, vMapUv, -0.9 )')) }; return m }
  const screens = []
  // pantalla: dos capas que se funden entre estados, el toque y el cristal
  class Screen {
    constructor(parent, w, h, r, z, names) {
      this.names = names; this.n = 0; this.w = w; this.h = h; const g = flat(w, h, r)
      const layer = (dz, o) => { const m = mesh(g, crisp(new T.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: o })), 0, 0, z + dz, parent); m.castShadow = m.receiveShadow = false; return m }
      this.a = layer(0, 1); this.b = layer(0.0015, 0); this.b.renderOrder = 1
      const c = mesh(g, glass, 0, 0, z + 0.003, parent); c.castShadow = false; c.renderOrder = 3
      this.tap = new T.Mesh(new T.CircleGeometry(0.075, 32), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0, toneMapped: false, depthWrite: false })); this.tap.position.z = z + 0.006; this.tap.renderOrder = 4; parent.add(this.tap); screens.push(this)
    }
    // carga las pantallas pedidas; las demás llegan cuando se acerca su escena
    async load(wanted, l) {
      const maps = await Promise.all(this.names.map(n => wanted.has(n) ? tex(n, l) : undefined))
      if (l !== lang()) return
      if (this.locale !== l) { this.maps = []; this.locale = l }
      maps.forEach((map, i) => { if (map) this.maps[i] = map })
      if (this.maps[this.n] && this.a.material.map !== this.maps[this.n]) this.snap(this.n)
    }
    snap(n) { gsap.killTweensOf(this.b.material); this.n = n; this.b.material.opacity = 0; const m = this.a.material, first = !m.map; m.map = this.maps[n]; if (first) m.needsUpdate = true }
    set(n) {
      if (n === this.n || !this.maps?.[n]) return; if (cut) return this.snap(n); this.n = n; const { a, b } = this; gsap.killTweensOf(b.material)
      const first = !b.material.map; b.material.map = this.maps[n]; b.material.opacity = 0; if (first) b.material.needsUpdate = true
      gsap.to(b.material, { opacity: 1, duration: 0.28, ease: 'power2.out', onComplete: () => { a.material.map = this.maps[this.n]; b.material.opacity = 0 } })
    }
    // estados y toques según el tiempo t: [[segundo, estado], ...] y [[segundo, u, v], ...]
    play(t, states, taps) {
      let n = 0; for (const [s, k] of states) if (t >= s) n = k
      this.set(n)
      const hit = taps.find(([s]) => t > s - 0.35 && t < s + 0.45), m = this.tap
      if (!hit) { m.material.opacity = 0; return }
      const [s, u, v] = hit, q = t - s, pressed = clamp(1 - Math.abs(q) / 0.35)
      m.position.x = (u - 0.5) * this.w; m.position.y = (0.5 - v) * this.h; m.scale.setScalar(q < 0 ? 1.7 - 0.9 * smooth((q + 0.35) / 0.35) : 0.8 + 1.4 * smooth(q / 0.45)); m.material.opacity = 0.6 * (q < 0 ? pressed : 1 - q / 0.45)
    }
  }

  // ---------- counter de madera ----------
  function wood() {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const x = c.getContext('2d'); x.fillStyle = '#94653c'; x.fillRect(0, 0, 2048, 1024)
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 700; i++) { x.strokeStyle = `rgba(${rnd() > 0.5 ? '66,38,18' : '196,146,98'},${0.05 + rnd() * 0.12})`; x.lineWidth = 0.6 + rnd() * 3; const y = rnd() * 1024, a = rnd() * 14, f = 0.001 + rnd() * 0.002, q = rnd() * 6; x.beginPath(); for (let u = 0; u <= 2048; u += 32) x.lineTo(u, y + Math.sin(u * f + q) * a); x.stroke() }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.wrapS = T.MirroredRepeatWrapping; t.repeat.x = 2.6; return t
  }
  const top = mesh(new RoundedBoxGeometry(44, 0.3, 5.6, 4, 0.06), new T.MeshPhysicalMaterial({ map: wood(), roughness: 0.48, clearcoat: 0.25, clearcoatRoughness: 0.4 }), 4, -0.15, 0.7, S); top.castShadow = false

  // ---------- laptop ----------
  const laptop = new T.Group(); laptop.position.set(0, 0, -0.35); laptop.rotation.y = 0.3; S.add(laptop)
  const base = slab(3.2, 2.2, 0.13, 0.13, 0.035, alu, 0, 0.075, 0, laptop); base.rotation.x = -Math.PI / 2
  {
    const well = mesh(flat(2.86, 1.12, 0.05), new T.MeshStandardMaterial({ color: '#8d929b', metalness: 0.8, roughness: 0.5 }), 0, 0.1415, -0.36, laptop); well.rotation.x = -Math.PI / 2; well.castShadow = false
    const rows = [14, 14, 13, 12], kg = new RoundedBoxGeometry(1, 0.03, 0.185, 2, 0.012), ks = []
    rows.forEach((n, r) => { const w = 2.78 / n; for (let i = 0; i < n; i++) ks.push([(i + 0.5) * w - 1.39, -0.8 + r * 0.215, w * 0.88]) })
    for (const [x, w] of [[-1.2, 0.32], [-0.86, 0.32], [0, 1.3], [0.87, 0.36], [1.22, 0.3]]) ks.push([x, 0.06, w])
    const keys = new T.InstancedMesh(kg, keyM, ks.length), m = new T.Matrix4(); ks.forEach(([x, z, w], i) => keys.setMatrixAt(i, m.makeScale(w, 1, 1).setPosition(x, 0.153, z))); laptop.add(keys)
    const pad = mesh(flat(1.15, 0.68, 0.05), new T.MeshStandardMaterial({ color: '#a4a9b2', metalness: 0.85, roughness: 0.28 }), 0, 0.1416, 0.66, laptop); pad.rotation.x = -Math.PI / 2; pad.castShadow = false
  }
  const lid = new T.Group(); lid.position.set(0, 0.15, -1.07); laptop.add(lid)
  slab(3.2, 2.08, 0.07, 0.12, 0.025, alu, 0, 1.05, 0, lid); mesh(flat(3.14, 2.02, 0.1), black, 0, 1.05, 0.0365, lid).castShadow = false
  const lapS = (() => { const g = new T.Group(); g.position.set(0, 1.06, 0.038); lid.add(g); return new Screen(g, 3.0, 1.875, 0.05, 0, ['pos-1', 'pos-2', 'citas-1', 'citas-2', 'citas-4', 'ventas-0', 'ventas-1', 'ventas-2', 'ventas-3', 'ventas-4', 'ventas-5', 'sitio-1', 'sitio-2']) })()
  mesh(new T.CylinderGeometry(0.045, 0.045, 2.6, 20), dark, 0, 0.13, -1.09, laptop).rotation.z = Math.PI / 2

  // ---------- kiosco ----------
  const kiosk = new T.Group(); kiosk.position.set(12.5, 0, -0.35); S.add(kiosk)
  mesh(new T.CylinderGeometry(0.78, 0.82, 0.07, 72), alu, 0, 0.035, 0, kiosk)
  {
    const neck = new T.CatmullRomCurve3([[0, 0.05, -0.3], [0, 0.55, -0.36], [0, 1.0, -0.3], [0, 1.32, -0.12]].map(p => new T.Vector3(...p)))
    mesh(new T.TubeGeometry(neck, 40, 0.1, 24), alu, 0, 0, 0, kiosk)
  }
  const head = new T.Group(); head.position.set(0, 1.42, 0); head.rotation.x = -0.2; kiosk.add(head)
  slab(2.72, 2.08, 0.1, 0.16, 0.035, dark, 0, 0, 0, head); mesh(flat(2.66, 2.02, 0.14), black, 0, 0, 0.051, head).castShadow = false
  mesh(new T.CylinderGeometry(0.26, 0.26, 0.06, 40), alu, 0, 0, -0.075, head).rotation.x = Math.PI / 2
  const kioS = new Screen(head, 2.48, 1.86, 0.05, 0.053, ['kiosco-1', 'kiosco-2', 'kiosco-3', 'kiosco-4'])

  // ---------- monitor del cliente ----------
  const mon = new T.Group(); mon.position.set(5.2, 0, -0.45); mon.rotation.y = -0.2; S.add(mon)
  slab(1.25, 0.82, 0.05, 0.12, 0.02, alu, 0, 0.026, 0, mon).rotation.x = -Math.PI / 2
  { const leg = box(0.34, 1.15, 0.07, 0.03, alu, 0, 0.6, -0.2, mon); leg.rotation.x = 0.06 }
  const face = new T.Group(); face.position.set(0, 1.42, 0); face.rotation.x = -0.07; mon.add(face)
  slab(2.92, 1.88, 0.09, 0.09, 0.03, dark, 0, 0, 0, face); mesh(flat(2.87, 1.83, 0.07), black, 0, 0, 0.046, face).castShadow = false
  box(1.1, 0.9, 0.1, 0.045, dark, 0, -0.1, -0.08, face)
  const cliS = new Screen(face, 2.784, 1.74, 0.03, 0.048, ['cliente-3', 'cliente-1', 'cliente-2'])

  // ---------- teléfonos: uno por cada forma de cobro ----------
  function makePhone(names) {
    const phone = new T.Group(); S.add(phone)
    slab(0.78, 1.62, 0.085, 0.13, 0.022, steel, 0, 0, 0, phone); mesh(flat(0.755, 1.595, 0.12), black, 0, 0, 0.0432, phone).castShadow = false
    {
      const back = mesh(flat(0.75, 1.59, 0.118), new T.MeshPhysicalMaterial({ color: '#1d3f78', roughness: 0.35, metalness: 0.3, clearcoat: 0.6 }), 0, 0, -0.0432, phone); back.rotation.y = Math.PI; back.castShadow = false
      slab(0.33, 0.36, 0.035, 0.08, 0.012, steel, 0.17, 0.57, -0.055, phone)
      for (const [x, y] of [[0.1, 0.65], [0.24, 0.65], [0.17, 0.5]]) { mesh(new T.CylinderGeometry(0.058, 0.058, 0.03, 32), dark, x, y, -0.078, phone).rotation.x = Math.PI / 2; mesh(new T.CylinderGeometry(0.04, 0.04, 0.034, 32), black, x, y, -0.079, phone).rotation.x = Math.PI / 2 }
      box(0.014, 0.2, 0.034, 0.006, steel, 0.392, 0.28, 0, phone); box(0.014, 0.13, 0.034, 0.006, steel, -0.392, 0.36, 0, phone); box(0.014, 0.13, 0.034, 0.006, steel, -0.392, 0.19, 0, phone)
    }
    const scr = new Screen(phone, 0.725, 1.571, 0.1, 0.0445, names)
    { const isle = mesh(flat(0.19, 0.05, 0.025), new T.MeshBasicMaterial({ color: '#000' }), 0, 0.735, 0.047, phone); isle.castShadow = false; isle.renderOrder = 2 }
    return { phone, scr }
  }
  const web = makePhone(['web', 'tel-2', 'tel-4', 'tel-5', 'reserva-1', 'reserva-2', 'reserva-3']), gpt = makePhone(['chat-a1', 'chat-a2', 'chat-v1', 'chat-v2', 'chat-c1', 'chat-c2']), box2 = makePhone(['tel-1', 'tel-2', 'tel-4', 'tel-5']), self = makePhone(['tel-1', 'tel-2', 'tel-3', 'tel-7', 'tel-5', 'tel-6'])
  const receipt = (() => { // recibo digital: baja por la pantalla desde la ranura
    const w = 0.6, g = new T.PlaneGeometry(w, w * 1.45); g.translate(0, -w * 1.45 / 2, 0)
    const m = mesh(g, crisp(new T.MeshBasicMaterial({ toneMapped: false, transparent: true })), 0, 0.443, 0.047, self.phone); m.castShadow = m.receiveShadow = false; m.renderOrder = 2; return m
  })()
  // cada escena carga y ocupa memoria solo cuando está cerca
  const NEED = [[], ['citas-1', 'citas-2', 'chat-a1', 'chat-a2'], ['web', 'reserva-1', 'reserva-2', 'reserva-3', 'citas-1', 'citas-4'],
    ['web', 'tel-1', 'tel-2', 'tel-3', 'tel-4', 'tel-5', 'tel-6', 'tel-7', 'recibo-ath', 'pos-1', 'pos-2', 'cliente-1', 'cliente-2', 'cliente-3', 'kiosco-1', 'kiosco-2', 'kiosco-3', 'kiosco-4'],
    ['ventas-0', 'ventas-1', 'ventas-2', 'ventas-3', 'ventas-4', 'ventas-5', 'chat-v1', 'chat-v2'], ['chat-c1', 'chat-c2', 'sitio-1', 'sitio-2']]
  const ready = new Map(), queue = []; let cut = true
  async function load(s) {
    const l = lang(), wanted = new Set(NEED[s])
    const receiptMap = wanted.has('recibo-ath') ? await tex('recibo-ath', l) : null
    await Promise.all(screens.map(e => e.load(wanted, l)))
    if (l !== lang()) return load(s)
    if (receiptMap) { const first = !receipt.material.map; receipt.material.map = receiptMap; if (first) receipt.material.needsUpdate = true }
    ready.set(s, l); if (Math.abs(s - scene) < 2) upload(s)
    api.onready?.(s)
  }
  const upload = async s => { for (const n of NEED[s]) { const t = await tex(n); if (!queue.includes(t)) queue.push(t) } } // se suben de una en una para no trabar el movimiento
  async function near(s) { // conserva la escena actual y sus vecinas; suelta la memoria de las demás
    const keep = new Set([s - 1, s, s + 1].flatMap(i => NEED[i] ?? [])), l = lang()
    for (const k in cache) if (!k.startsWith(l) || !keep.has(k.slice(2))) cache[k].then(t => { const q = queue.indexOf(t); if (q > -1) queue.splice(q, 1); t.dispose() }, () => {})
    for (const i of [s, s + 1, s - 1]) if (ready.get(i) === l) upload(i)
  }

  // ---------- recorrido ----------
  // un camino: se queda en cada punto y viaja al siguiente entre los segundos [de, a]
  const FLAT = -Math.PI / 2, pose = (x, y, z, rx, ry, rz) => [x, y, z, rx, ry, rz]
  function path(t, first, moves) {
    let at = first
    for (const [a, b, to] of moves) { if (t <= a) break; const k = smooth((t - a) / (b - a)); at = at.map((v, i) => v + (to[i] - v) * k) }
    return at
  }
  const place = (g, p, t) => { g.position.set(p[0], p[1] + (p[1] > 0.5 ? Math.sin(t * 1.5) * 0.012 : 0), p[2]); g.rotation.set(p[3], p[4], p[5]) }
  // cámara: [mira x y z, dirección x y z, ancho y alto que deben caber]
  const cam3 = (tx, ty, tz, dx, dy, dz, w, h) => [tx, ty, tz, dx, dy, dz, w, h]
  const onLap = (u, v, w, h) => { const x = (u - 0.5) * 3, y = (0.5 - v) * 1.875; return cam3(-0.42 + x * 0.955, 1.15 + y * 0.945, -1.7 - x * 0.296 - y * 0.32, 1.5, 0.95, 5.4, w, h) }
  const SHOT = {
    wide: { web: cam3(-6, 1.1, 0.8, -1.6, 0.7, 7, 1.6, 2), grid: onLap(0.5, 0.54, 3.35, 2.4), sale: onLap(0.54, 0.53, 3.15, 2.25), qr: cam3(5.85, 1.2, 0, -1.1, 1, 6.6, 4.3, 2.5), pay: cam3(6.5, 1.2, 0.5, -0.7, 0.6, 7, 3.1, 2.1), done: cam3(6, 1.2, 0, -0.9, 0.9, 6.8, 4, 2.4), kiosk: cam3(12.6, 1.22, -0.2, -0.9, 1, 6, 3.1, 2.5), scan: cam3(12.9, 1.22, 0, -0.8, 0.9, 6.2, 3.7, 2.5), ath: cam3(13.35, 1.2, 0.4, -0.5, 0.6, 7, 3, 2.1), both: cam3(12.95, 1.22, 0, -0.7, 0.8, 6.6, 3.7, 2.5) },
    tall: { web: cam3(-6, 1.18, 0.8, -1.2, 0.6, 7, 1.15, 1.75), grid: onLap(0.44, 0.52, 2.45, 1.7), sale: onLap(0.72, 0.52, 1.8, 1.8), qr: cam3(6.2, 1.2, 0.4, -0.7, 0.9, 7, 2.7, 1.9), pay: cam3(7.1, 1.2, 0.85, -0.5, 0.5, 7, 1.2, 1.72), done: cam3(6.35, 1.2, 0.4, -0.7, 0.8, 7, 2.6, 1.9), kiosk: cam3(12.5, 1.24, -0.2, -0.8, 1, 6, 2.9, 1.9), scan: cam3(12.85, 1.2, 0, -0.7, 0.9, 6.4, 3.2, 1.9), ath: cam3(14.1, 1.2, 0.8, -0.4, 0.5, 7, 1.2, 1.72), both: cam3(12.95, 1.2, 0, -0.6, 0.8, 6.6, 3.3, 1.9) },
  }
  const PHONE = pose(1.95, 1.22, 1.35, -0.08, -0.2, 0.02), DOWN = pose(1.95, 0.055, 1.6, FLAT, 0, -0.25)
  const HOLD = pose(-6, 1.18, 0.8, -0.06, -0.12, 0), HELD = pose(-6, 1.18, 0.8, -0.06, 0.1, 0)
  Object.assign(SHOT.wide, { open: onLap(0.5, 0.52, 3.5, 2.5), list: onLap(0.54, 0.54, 3.25, 2.3), row: onLap(0.55, 0.54, 3.15, 2.25), chat: cam3(1.5, 1.2, 1, -0.45, 0.55, 7, 2.8, 2), hours: onLap(0.55, 0.52, 3.2, 2.25) })
  Object.assign(SHOT.tall, { open: onLap(0.52, 0.52, 3.2, 2), list: onLap(0.63, 0.53, 2.2, 1.85), row: onLap(0.63, 0.55, 2.15, 1.8), chat: cam3(1.95, 1.2, 1.35, -0.4, 0.5, 7, 1.2, 1.72), hours: onLap(0.68, 0.52, 2.05, 1.9) })
  // luz de cada escena: [sol, intensidad, relleno, contraluz, reflejos]
  const LIGHT = [null, ['#fff0d6', 2.4, 1.6, 0.9, 0.6], ['#fff0d6', 2.4, 1.6, 0.9, 0.6], ['#ffbf78', 2.7, 1.5, 1.1, 0.55], ['#ffb066', 2.6, 1.4, 1.2, 0.5], ['#86a8ff', 1.1, 0.75, 1.7, 0.32]]
  // escenas: duración interna, plano inicial, viajes de cámara y qué ocurre en el segundo t
  const chatIn = (t, a, b) => { place(gpt.phone, path(t, DOWN, [[5.2, 6.4, PHONE]]), performance.now() / 1000); gpt.scr.play(t, [[0, a], [8, b]], []) }
  const SCENES = [null,
    { len: 12, from: 'open', objs: [laptop, gpt.phone], moves: [[1, 2.4, 'list'], [2.9, 4, 'row'], [5.1, 6.6, 'chat']], run(t) { lapS.play(t, [[0, 2], [3.2, 3]], []); chatIn(t, 0, 1) } },
    { len: 12, from: 'web', objs: [web.phone, laptop], moves: [[6.9, 8.6, 'list'], [9.4, 10.6, 'row']], run(t, now) {
      web.scr.play(t, [[0, 0], [1.9, 4], [3.6, 5], [5.3, 6]], [[1.7, 0.5, 0.487], [3.4, 0.83, 0.532], [5.1, 0.5, 0.936]]); place(web.phone, path(t, HOLD, [[0, 7, HELD]]), now); lapS.play(t, [[0, 2], [9, 4]], []) } },
    { len: LENGTH, from: 'web', objs: [web.phone, laptop, mon, box2.phone, kiosk, self.phone], moves: [[5.4, 7.2, 'grid'], [8.9, 10, 'sale'], [11.3, 13, 'qr'], [14.7, 15.9, 'pay'], [17.7, 18.7, 'done'], [19.4, 21.2, 'kiosk'], [23.8, 24.8, 'scan'], [26, 27.2, 'ath'], [29.7, 30.8, 'both'], [32, 33, 'ath']], run(t, now) {
        // página web: elige, paga y confirma
        web.scr.play(t, [[1.5, 1], [2.9, 2], [4.3, 3]], [[1.3, 0.5, 0.487], [2.7, 0.5, 0.835], [4.1, 0.5, 0.77]])
        place(web.phone, path(t, pose(-6, 1.18, 0.8, -0.06, -0.12, 0), [[0, 5.4, pose(-6, 1.18, 0.8, -0.06, 0.1, 0)]]), now)
        // caja: la venta se crea en la laptop, el QR sale en el monitor y se paga desde el teléfono
        lapS.play(t, [[8.6, 1]], [[8.4, 0.17, 0.33], [10.8, 0.82, 0.92]])
        cliS.play(t, [[11, 1], [18, 2]], [])
        box2.scr.play(t, [[14.8, 1], [16.3, 2], [17.7, 3]], [[16.1, 0.5, 0.835], [17.5, 0.5, 0.77]])
        place(box2.phone, path(t, pose(6.75, 0.055, 1.35, FLAT, 0, -0.25), [[12.7, 13.8, pose(6.45, 1.3, 1.25, -0.1, -0.05, 0)], [14.6, 15.5, pose(7.1, 1.22, 0.85, -0.08, -0.2, 0.02)]]), now)
        // kiosco: autoservicio, ATH Móvil y recibo
        kioS.play(t, [[22.3, 1], [23.7, 2], [30, 3]], [[22.1, 0.11, 0.565], [23.5, 0.84, 0.91]])
        self.scr.play(t, [[26.2, 1], [27.7, 2], [28.7, 3], [29.8, 4], [32.2, 5]], [[27.5, 0.8, 0.47], [28.5, 0.3, 0.6], [29.6, 0.5, 0.835]])
        place(self.phone, path(t, pose(14.1, 0.055, 1.35, FLAT, 0, -0.25), [[23.9, 25, pose(13.35, 1.3, 1.3, -0.1, -0.05, 0)], [26, 26.9, pose(14.1, 1.22, 0.8, -0.08, -0.2, 0.02)]]), now)
        const rec = smooth((t - 32.5) / 1.5); receipt.visible = rec > 0.01 && self.scr.n === 5; receipt.scale.y = Math.max(0.001, rec); receipt.material.map.repeat.y = Math.max(0.001, rec) } },
    { len: 12, from: 'open', objs: [laptop, gpt.phone], moves: [[0.4, 1.7, 'list'], [6.9, 8.2, 'chat']], run(t, now) {
      lapS.play(t, [[0, 5], [1.7, 6], [2.5, 7], [3.3, 8], [4.1, 9], [4.9, 10]], []); place(gpt.phone, path(t, DOWN, [[6.8, 8, PHONE]]), now); gpt.scr.play(t, [[0, 2], [9.2, 3]], []) } },
    { len: 12, from: 'web', objs: [gpt.phone, laptop], moves: [[5.6, 7.3, 'hours']], run(t, now) {
      gpt.scr.play(t, [[0, 4], [3, 5]], []); place(gpt.phone, path(t, HOLD, [[0, 6, HELD]]), now); lapS.play(t, [[0, 11], [8, 12]], []) } }]
  const movers = [laptop, kiosk, mon, web.phone, gpt.phone, box2.phone, self.phone]
  let scene = 1, seen = 0
  let away = false, W = 1, H = 1, area = { cx: 0.5, cy: 0.5, w: 1, h: 1, cut: { x: 0, y: 0, w: 1, h: 1 } }, tall = false, time = 0, on = false, slow = 0, stuck = 0, frames = 0, count = 0, ratio = Math.min(devicePixelRatio, small ? 2.5 : 2) // a 3 un iPhone real bajó de 60 a 30 cuadros por segundo
  const least = Math.min(ratio, small ? 2 : 1.25)
  const mouse = { x: 0, y: 0 }, tgt = V(0, 0, 0), dir = V(0, 0, 0)
  function draw() {
    const t = time, now = performance.now() / 1000
    if (scene !== seen) { // cambio de escena: entra ya puesta, sin fundidos
      seen = scene; cut = true; const o = SCENES[scene].objs; for (const m of movers) m.visible = o.includes(m)
      const [c, a, b, e, r] = LIGHT[scene]; sun.color.set(c); sun.intensity = a; key.intensity = b; blue.intensity = e; S.environmentIntensity = r; near(scene)
    }
    SCENES[scene].run(t, now); cut = false
    lid.rotation.x = Math.PI / 2 - 1.9; paint()
  }
  function paint() {
    const set = tall ? SHOT.tall : SHOT.wide, { from, moves } = SCENES[scene], c = path(time, set[from], moves.map(([a, b, k]) => [a, b, set[k]])), now = performance.now() / 1000
    tgt.set(c[0], c[1], c[2]); dir.set(c[3], c[4], c[5]).normalize()
    dir.applyAxisAngle(cam.up, Math.sin(now * 0.4) * 0.03 - mouse.x * 0.12); dir.y += mouse.y * 0.05; dir.normalize()
    const half = Math.tan(T.MathUtils.degToRad(cam.fov / 2)), d = Math.max(c[6] / (2 * half * cam.aspect * area.w), c[7] / (2 * half * area.h))
    cam.position.copy(tgt).addScaledVector(dir, d); cam.lookAt(tgt)
    for (const [l, x, y, z] of [[sun, -5, 6, -1.5], [key, 3, 5, 7], [blue, 7, 2, -3]]) { l.position.set(tgt.x + x, y, z); l.target.position.set(tgt.x, 0, 0) }
    R.render(S, cam)
  }
  // si el equipo va justo, baja la resolución; si aun así no llega, avisa para volver a las tarjetas
  function tick(_, dt) {
    if (!on || away || api.lost || document.hidden) return
    // cuenta cuántos fotogramas llegan tarde, para que un tirón suelto no baje la nitidez
    if (dt > 21) slow++; if (dt > 120) stuck++
    if (++frames === 60) { if (stuck > 40) api.weak = true; else if (slow > 27 && ratio > least) { ratio = Math.max(least, ratio * 0.82); fit() } slow = stuck = frames = 0 }
    if (queue.length && ++count % 2) R.initTexture(queue.shift())
    draw()
  }
  function fit() { R.setPixelRatio(ratio); const c = area.cut; R.setSize(c.w, c.h, false); cam.aspect = W / H; cam.setViewOffset(W, H, (0.5 - area.cx) * W + c.x, (0.5 - area.cy) * H + c.y, c.w, c.h); cam.updateProjectionMatrix() } // solo se dibuja el recorte visible
  const api = {
    weak: false, mouse,
    size(w, h, box, vertical) { W = w; H = h; area = box; tall = vertical; fit(); if (on) draw() },
    ready: s => ready.get(s) === lang(),
    at(s, x) { scene = s; time = x * SCENES[s].len }, // solo guarda el momento; se dibuja en el siguiente fotograma
    show(v) { if (v !== on) { on = v; slow = stuck = frames = 0; if (on) draw() } },
  }
  await load(1); (async () => { for (const s of [2, 3, 4, 5]) await load(s) })().catch(() => {}) // si una no llega, esa escena se cuenta con las tarjetas
  new MutationObserver(async () => {
    // Never present textures from the previous language while the new ones load.
    ready.clear(); queue.length = 0
    for (const s of new Set([scene, 1, 2, 3, 4, 5])) await load(s).catch(() => {})
    near(scene)
  }).observe(document.documentElement, { attributeFilter: ['lang'] })
  canvas.addEventListener('webglcontextlost', () => { api.weak = api.lost = true; api.onlost?.() })
  for (const m of movers) m.visible = true
  R.compile(S, cam); draw() // deja listos los materiales antes de que hagan falta
  new IntersectionObserver(e => { away = !e[0].isIntersecting }).observe(canvas) // al salir de la historia deja de dibujar
  gsap.ticker.add(tick)
  return api
}
