/* Adapted from user-supplied CodeXr UI · Upload Button v2 (© 2026 CodeXr UI). */
/* Everything that moves.

   The React component only lays out the parts. This class owns them from then on: it listens to
   the pointer and to files dragged in from the desktop, runs the upload, and redraws the button
   on every animation frame. Sizes are in CSS pixels, measured from the pill's top-left corner. */

import { makeField, roundCut, trace } from './shape.mjs'
import { Value, ease } from './motion.mjs'
import { UploadPace } from './upload.mjs'

export const W = 424 // the pill, rim included
export const H = 117
export const M = 110 // room around the pill for the bumps and the shadow

const RIM = 9
const CX = W / 2
const CY = H / 2
const SLOT = 55.5 // middle of the icon slot
const LAND = 62 // where a dropped file lands
const END = W - 55.5 // where the file is at 100%
const GAP_AT = 107.25 // the white line between the icon slot and the label
const GAP = 8.5
const CORNER = 12
const INSIDE = 0.87 // the file's size inside the pill
const PAGE = 0.95 // the sample file's size while it is outside the pill
const HOME = { x: CX - 18, y: -100, r: -5 } // where the sample file waits
const REACH = 82 // how close the file has to be for the pill to reach for it
const CARRY = { bw: 57.5, bh: 72, br: 30, k: 55 } // the blob around the file while it uploads
const GREY = [236, 235, 231]
const MINT = [223, 239, 228]
const CHECK = 31.9 // length of the tick's stroke

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const mix = (a, b, t) => a + (b - a) * t
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

// badge colour by file type
const KINDS = [
  [/^pdf$/, '#cc2c25'],
  [/^(png|jpe?g|gif|webp|avif|svg|heic|bmp|tiff?)$/, '#8a4fd8'],
  [/^(zip|rar|7z|gz|tgz|tar)$/, '#c28813'],
  [/^(xlsx?|csv|numbers|ods)$/, '#1f8a55'],
  [/^(mp4|mov|webm|mkv|avi|mp3|wav|m4a)$/, '#d2502b'],
]
export function describe(name) {
  const dot = name.lastIndexOf('.')
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
  const colour = KINDS.find(([re]) => re.test(ext))?.[1] ?? '#45423d'
  return { label: (ext || 'file').slice(0, 4).toUpperCase(), colour }
}

export class UploadEngine {
  constructor(root, options) {
    this.root = root
    this.options = options // Localized status text; real transfer state is supplied by the host.
    const part = (name) => root.querySelector(`[data-part="${name}"]`)
    this.$ = {}
    for (const name of [
      'outer', 'segL', 'segR', 'card', 'flash', 'frostL', 'frostR', 'ring', 'dash', 'name', 'nameDim',
      'haze', 'hazeGrad', 'maskPath', 'maskGrad', 'green', 'greenGroup', 'greenLayer', 'check', 'doneText',
      'pct', 'bubbles', 'hit', 'input', 'live', 'badge', 'badgeText', 'shade', 'clip',
    ]) this.$[name] = part(name)
    this.icons = ['iconDark', 'iconWhite'].map((name) => {
      const g = part(name)
      return { g, cloud: g.querySelector('[data-cloud]'), arrow: g.querySelector('[data-arrow]') }
    })
    const motionPreference = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    this.still = motionPreference?.matches ?? false
    if (motionPreference?.addEventListener) this.on(motionPreference, 'change', e => { this.still = e.matches })

    const V = (v, k, c) => new Value(v, k, c)
    this.external = { state: 'idle', progress: null }
    this.v = {
      pw: V(W, 240, 19), ph: V(H, 300, 15),
      gap: V(GAP), corner: V(CORNER),
      bx: V(SLOT, 220, 20), by: V(CY, 220, 20), bw: V(0, 220, 20), bh: V(0, 220, 20), br: V(0, 220, 20), bk: V(35, 200, 24),
      tint: V(0), dash: V(0),
      cx: V(HOME.x, 600, 42), cy: V(HOME.y, 600, 42), cs: V(PAGE, 420, 30), cr: V(HOME.r, 320, 24), co: V(1), flash: V(0), float: V(1, 60, 16),
      gx: V(W + 80), ga: V(1), haze: V(0),
      ix: V(SLOT), iy: V(CY), is: V(1), io: V(1), arrow: V(1), cloud: V(1), wi: V(0),
      chx: V(CX), chs: V(0.6, 320, 13), chk: V(0), cho: V(0),
      p: V(0, 200, 28), po: V(0), plift: V(0), pscale: V(1, 320, 18),
      dim: V(1),
    }
    this.values = Object.values(this.v)

    this.phase = 'idle'
    this.hover = false
    this.clock = 0
    this.timers = []
    this.run = 0
    this.progress = 0
    this.confirmed = 0
    this.finished = false
    this.shown = -1
    this.shapeKey = ''
    this.paint = ''
    this.useFile(null)
    this.label('drop')
    this.setPhase('idle')

    // Restore the original floating paper gesture. The paper is an illustration,
    // never a File: tapping or dropping it opens the one real native chooser.
    this.on(this.$.card, 'pointerdown', this.grab)
    this.on(this.$.card, 'pointermove', this.move)
    this.on(this.$.card, 'pointerup', this.letGo)
    this.on(this.$.card, 'pointercancel', this.cancelDrag)
    this.on(this.$.card, 'lostpointercapture', this.cancelDrag)
    if (window.addEventListener) this.on(window, 'keydown', e => { if (e.key === 'Escape' && this.drag) this.cancelDrag() })
    this.on(this.$.card, 'click', e => {
      // Prevent a surrounding form label from opening a second chooser.
      e.preventDefault(); e.stopPropagation()
      if (e.detail === 0) this.chooseRealFile()
    })
    this.on(this.$.card, 'keydown', e => {
      if (e.key === 'Escape') this.cancelDrag()
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault(); e.stopPropagation()
        this.chooseRealFile()
      }
    })
    this.on(this.$.input, 'click', e => {
      // As in the source, tapping the completed pill brings back the paper.
      // A retry after an error still allows choosing a replacement immediately.
      if (this.phase === 'done') { e.preventDefault(); this.reset(); return }
      if (!this.openingPickerFromPaper) this.pickerDropPoint = null
    })
    this.on(this.$.input, 'cancel', () => { this.pickerDropPoint = null })
    this.on(this.$.input, 'change', this.picked)
    this.on(root, 'dragover', this.filesOver)
    this.on(root, 'dragleave', e => { if (!root.contains(e.relatedTarget)) this.filesGone() })
    this.on(root, 'drop', this.filesDropped)
    this.on(this.$.input, 'keydown', e => { if (e.key === 'Escape' && this.phase === 'files') this.filesGone() })
    // The original idle bob is only animated while the control is visible.
    // On older browsers the illustration stays visible, but still, until used.
    this.inView = false
    if (typeof IntersectionObserver !== 'undefined') {
      this.visibility = new IntersectionObserver(entries => {
        this.inView = entries.some(entry => entry.isIntersecting)
        if (this.inView) this.wake()
      })
      this.visibility.observe(root)
    }
    this.draw()
  }

  on(target, type, fn) {
    const listener = e => { fn(e); this.wake() }
    target.addEventListener(type, listener)
    ;(this.offs ??= []).push(() => target.removeEventListener(type, listener))
  }

  destroy() {
    this.destroyed = true
    this.clearTimers()
    this.visibility?.disconnect()
    cancelAnimationFrame(this.raf)
    this.offs?.forEach((off) => off())
    this.$.bubbles.getAnimations?.({subtree:true}).forEach(a=>a.cancel())
    this.$.bubbles.replaceChildren()
    this.abort?.abort()
    this.run++
  }

  /* ---------- small helpers ---------- */

  after(ms, fn, preserveDelay = false) {
    this.timers.push({ at: this.clock + (this.still && !preserveDelay ? 0 : ms), fn }); this.wake()
  }

  clearTimers() {
    this.timers = []
  }

  setPhase(phase) {
    this.phase = phase
    this.root.dataset.phase = phase
    this.$.hit.dataset.phase = phase
    this.root.dataset.locked = ['auto','drag','sinking','uploading','finishing','resetting'].includes(phase) ? 'true' : 'false'
    this.syncCard()
  }

  canChoose() {
    return this.phase === 'idle' && !this.$.input.matches(':disabled') && this.external.state !== 'uploading'
  }

  syncCard() {
    const enabled = this.canChoose()
    const index = enabled ? 0 : -1, disabled = String(!enabled)
    if (this.$.card.tabIndex !== index) this.$.card.tabIndex = index
    if (this.$.card.getAttribute('aria-disabled') !== disabled) this.$.card.setAttribute('aria-disabled', disabled)
  }

  chooseRealFile(point = null) {
    if (!this.canChoose()) return
    this.pickerDropPoint = point
    this.openingPickerFromPaper = true
    try { this.$.input.click() }
    finally { this.openingPickerFromPaper = false }
  }

  label(which) {
    this.root.dataset.label = which
  }

  say(text) {
    this.$.live.textContent = text
  }

  local(e) {
    const r = this.root.getBoundingClientRect()
    const s = r.width / W || 1
    return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s }
  }

  // the file the card stands for: the sample, or a real one
  useFile(file) {
    const name = file?.name ?? ''
    this.file = { name, blob: file, real: Boolean(file) }
    const sample = this.root.dataset.imagesOnly === 'true' ? 'photo.jpg' : 'illustration.pdf'
    const kind = describe(file ? name : sample)
    this.$.badge.setAttribute('fill', kind.colour)
    this.$.badgeText.textContent = kind.label
    this.$.name.textContent = name
  }

  cardState(state) {
    this.$.card.dataset.state = state
  }

  /* ---------- the pill reaching for the file ---------- */

  reach(on, x = SLOT, close = 0.5) {
    const v = this.v
    if (on) {
      if (!this.hover) {
        this.hover = true
        this.label('release')
        v.tint.tween(1, 220, ease.out)
        v.dash.tween(1, 260, ease.out, 60)
        v.io.tween(0.5, 220, ease.out)
      }
      const r = 21 + 4 * close
      v.bx.spring(clamp(x, 40, W - 40), 220, 20)
      v.by.spring(6 - 6 * close, 220, 18)
      v.bw.spring(r, 220, 18)
      v.bh.spring(r, 220, 18)
      v.br.spring(r, 220, 18)
      v.bk.spring(35)
    } else if (this.hover) {
      this.hover = false
      this.label('drop')
      v.tint.tween(0, 220)
      v.dash.tween(0, 160)
      v.io.tween(1, 220, ease.out)
      this.blobAway()
    }
  }

  blobAway(stiffness = 220, damping = 20) {
    const v = this.v
    v.bw.spring(0, stiffness, damping)
    v.bh.spring(0, stiffness, damping)
    v.br.spring(0, stiffness, damping)
    v.by.spring(CY, stiffness, damping)
  }

  /* ---------- dragging the sample file ---------- */

  grab = (e) => {
    if (!this.canChoose() || e.button !== 0 || e.isPrimary === false) return
    e.preventDefault(); e.stopPropagation()
    this.$.card.setPointerCapture?.(e.pointerId)
    const p = this.local(e)
    const now = performance.now()
    this.drag = { id: e.pointerId, dx: p.x - this.v.cx.v, dy: p.y - this.v.cy.v, x0: p.x, y0: p.y, t0: now, moved: 0, lx: p.x, lt: now, vx: 0 }
    this.setPhase('drag')
    this.v.float.spring(0, 120, 22)
    this.v.cs.spring(PAGE * 1.05)
    this.cardState('held')
  }

  move = (e) => {
    const d = this.drag
    if (!d || e.pointerId !== d.id) return
    const p = this.local(e)
    const now = performance.now()
    const dt = Math.max(now - d.lt, 8) / 1000
    d.vx = mix(d.vx, (p.x - d.lx) / dt, 0.35)
    d.lx = p.x
    d.lt = now
    d.moved = Math.max(d.moved, Math.hypot(p.x - d.x0, p.y - d.y0))
    this.v.cx.spring(p.x - d.dx, 600, 42)
    this.v.cy.spring(p.y - d.dy, 600, 42)
  }

  // runs every frame while the file is held
  steer(dt) {
    const d = this.drag
    d.vx *= Math.pow(0.04, dt)
    const x = this.v.cx.target
    const y = this.v.cy.target
    const away = Math.hypot(Math.max(-x, 0, x - W), Math.max(-y, 0, y - H))
    const near = away < REACH
    this.reach(near, x, clamp((REACH - away) / 50, 0, 1))
    this.v.cr.spring((near ? 0 : HOME.r) + clamp(d.vx * 0.018, -14, 14), 320, 24)
    this.v.cs.spring(PAGE * (near ? 0.9 : 1.05))
  }

  letGo = (e) => {
    const d = this.drag
    if (!d || e.pointerId !== d.id) return
    this.move(e)
    this.steer(0)
    const tap = d.moved < 5
    const accepts = tap || this.hover
    this.drag = null
    this.goHome()
    // Keep native picker activation inside the trusted pointerup gesture.
    // A cancelled chooser leaves the original paper at home and sends nothing.
    if (accepts) this.chooseRealFile(tap ? null : this.local(e))
  }

  cancelDrag = (e) => {
    if (!this.drag || (e?.pointerId != null && e.pointerId !== this.drag.id)) return
    this.drag = null
    this.reach(false)
    this.goHome()
  }

  goHome() {
    const v = this.v
    this.reach(false)
    this.setPhase('idle')
    this.cardState('')
    v.cx.spring(HOME.x, 170, 19)
    v.cy.spring(HOME.y, 170, 19)
    v.cr.spring(HOME.r, 170, 14)
    v.cs.spring(PAGE, 220, 20)
    v.float.spring(1, 40, 12)
  }

  // a tap (or a picked file): the card floats over the slot by itself, then drops in
  glideIn(file) {
    if (file !== this.file) this.useFile(file?.blob ?? file)
    const v = this.v
    this.setPhase('auto')
    this.cardState('held')
    v.co.set(1)
    v.float.spring(0, 120, 22)
    v.cx.spring(SLOT + 7, 150, 21)
    v.cy.spring(-58, 150, 21)
    v.cr.spring(0, 160, 16)
    v.cs.spring(PAGE * 0.9, 200, 20)
    this.after(180, () => this.reach(true, SLOT + 7, 0.7))
    this.after(560, () => this.sink())
  }

  /* ---------- files from the desktop ---------- */

  filesOver = (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return
    e.preventDefault()
    if (this.$.input.matches(':disabled') || !['idle','selected','done','failed','files'].includes(this.phase)) {
      e.dataTransfer.dropEffect = 'none'
      return
    }
    if (this.phase !== 'files') {
      this.readyForPick(); this.setPhase('files')
      this.v.co.tween(0, 160) // the sample steps aside for the real file
    }
    this.lastOver = performance.now()
    const p = this.local(e)
    const away = Math.hypot(Math.max(-p.x, 0, p.x - W), Math.max(-p.y, 0, p.y - H))
    const near = away < 70
    e.dataTransfer.dropEffect = near ? 'copy' : 'none'
    this.reach(near, p.x, clamp((70 - away) / 50, 0, 1))
  }

  filesGone() {
    if (this.phase !== 'files') return
    this.reach(false)
    this.setPhase('idle')
    this.useFile(null)
    this.v.co.tween(1, 220)
    this.v.float.spring(1, 40, 12)
  }

  filesDropped = (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return
    e.preventDefault()
    e.stopPropagation()
    if (this.phase !== 'files') this.filesOver(e)
    if (this.phase !== 'files') return
    const file = e.dataTransfer.files?.[0]
    if (!file || !this.hover) return this.filesGone()
    if (this.$.input.matches(':disabled')) return this.filesGone()
    // A real native change event follows the same validation and handlers as choosing a file.
    try {
      const accepted = new DataTransfer()
      for(const item of this.$.input.multiple?Array.from(e.dataTransfer.files):[file])accepted.items.add(item)
      this.$.input.files = accepted.files
      this.dropPoint = this.local(e)
      this.$.input.dispatchEvent(new Event('change', { bubbles: true }))
    } catch { this.filesGone(); this.say(this.options.text.choose()) }
    finally { this.dropPoint = null }
  }

  readyForPick() {
    const v = this.v
    this.run++
    this.clearTimers()
    this.root.dataset.done = ''
    this.$.bubbles.replaceChildren()
    v.pw.set(W); v.ph.set(H); v.gap.set(GAP); v.corner.set(CORNER)
    v.bw.set(0); v.bh.set(0); v.br.set(0); v.by.set(CY)
    v.cx.set(HOME.x); v.cy.set(HOME.y); v.cs.set(PAGE); v.cr.set(HOME.r); v.co.set(0)
    v.float.set(0); v.flash.set(0); v.gx.set(W+80); v.ga.set(1); v.haze.set(0)
    v.ix.set(SLOT); v.iy.set(CY); v.is.set(1); v.arrow.set(1); v.cloud.set(1); v.io.set(1); v.wi.set(0)
    v.chk.set(0); v.cho.set(0); v.po.set(0); v.p.set(0); v.dim.set(1)
    v.tint.set(0); v.dash.set(0)
    this.progress = 0; this.confirmed = 0; this.finished = false; this.pace = null
    this.lastAnnouncement=''; this.hover=false; this.cardState(''); this.label('drop'); this.setPhase('idle')
  }

  picked = () => {
    const file = this.$.input.files?.[0]
    const point = this.dropPoint ?? this.pickerDropPoint
    this.pickerDropPoint = null
    if (!file || this.$.input.matches(':disabled') || this.external.state === 'uploading') return
    this.readyForPick()
    this.external = {state:'idle', progress:null}
    if (point) {
      // A real desktop drop or a real file chosen from the illustrated drag.
      // Resume the original absorption at the drop position after selection.
      const p = point, v = this.v
      this.useFile(file)
      v.cx.set(clamp(p.x, 25, W - 25))
      v.cy.set(Math.min(p.y, -38))
      v.cs.set(PAGE * 0.55).spring(PAGE * 0.9, 300, 20)
      v.cr.set(0); v.float.set(0); v.co.tween(1, 120, ease.out)
      this.sink()
    } else this.glideIn(file)
  }

  setTransfer(state, progress = null) {
    const previous = this.external.state
    this.external = {state, progress}
    this.syncCard()
    if (!this.file?.real) { this.wake(); return }
    if (state === 'idle') {
      this.confirmed = 0
      this.finished = false
      if(this.phase==='uploading'){this.setPhase('selected');this.label('name');this.v.po.set(0);this.wake()}
      return
    }
    // Collect acknowledgements even during the original glide/sink sequence.
    // A retry may start fresh; never inherit the prior file's progress.
    if (previous === 'error' && state === 'uploading') {
      this.confirmed = 0
      this.finished = false
    }
    if (state === 'success') {
      this.confirmed = 1
      this.finished = true
    } else if (state === 'uploading' && Number.isFinite(progress)) {
      this.confirmed = Math.max(this.confirmed, clamp(progress, 0, 0.99))
    }
    if (this.phase === 'selected' || this.phase === 'failed') {
      if(state === 'error') this.fail()
      else this.start(this.run)
    }
    if (this.phase === 'uploading') this.applyTransfer()
    this.wake()
  }

  applyTransfer() {
    const {state,progress} = this.external
    if(state === 'error') { this.fail(); return }
    if(state === 'success' || Number.isFinite(progress)) {
      if (this.v.po.target !== 1) this.v.po.tween(1, 260, ease.out)
    } else {
      // During preparation/server inspection with no byte count, do not
      // invent a percentage. The host's processing status stays visible.
      this.v.po.set(0)
    }
    if(state==='uploading'&&this.lastAnnouncement!=='uploading'){this.lastAnnouncement='uploading';this.say(this.options.text.uploading())}
  }

  /* ---------- the upload ---------- */

  sink() {
    if (!this.file?.real) return this.goHome()
    const v = this.v
    const run = ++this.run
    this.clearTimers()
    this.setPhase('sinking')
    this.hover = false
    this.cardState('in')
    v.float.spring(0, 200, 28)
    v.cx.spring(LAND, 340, 28)
    v.cy.spring(CY, 340, 28)
    v.cs.spring(INSIDE, 340, 28)
    v.cr.spring(0, 300, 24)
    // the pill swallows it: the bump grows round the file and settles with a wobble
    this.after(50, () => {
      v.bx.spring(LAND, 200, 19)
      v.by.spring(CY, 200, 17)
      v.bw.spring(CARRY.bw, 200, 16)
      v.bh.spring(CARRY.bh, 200, 14)
      v.br.spring(CARRY.br, 200, 16)
      v.bk.spring(CARRY.k, 200, 22)
    })
    v.io.tween(0, 160, ease.out)
    this.label('none')
    v.tint.tween(0, 320, ease.inOut, 140)
    v.dash.tween(0, 200, ease.out)
    v.gap.tween(0, 260, ease.inOut, 90)
    v.corner.tween(0, 260, ease.inOut, 90)
    v.dim.set(1)
    this.after(420, () => this.label('name'))
    this.after(680, () => this.start(run))
  }

  start(run) {
    if (run !== this.run) return
    const v = this.v
    this.setPhase('uploading')
    this.progress = 0
    this.pace = new UploadPace()
    this.finished = this.external.state === 'success'
    this.shown = -1
    v.p.set(0)
    v.plift.set(0)
    v.pscale.set(1)
    this.$.pct.textContent = '0%'
    this.$.pct.dataset.tone = ''
    v.po.tween(1, 260, ease.out)
    if(this.external.state === 'idle') {
      this.setPhase('selected')
      v.po.set(0)
      this.say(this.options.text.selected()+': '+this.file.name)
      return
    }
    this.applyTransfer()
  }

  // runs every frame while uploading: the file rides along the pill with the progress
  ride(dt) {
    const v = this.v
    this.progress = this.pace.advance(this.still ? Infinity : dt * 1000, this.confirmed)
    v.p.spring(this.progress)
    const p = clamp(v.p.v, 0, this.confirmed)
    const x = LAND + p * (END - LAND)
    v.bx.set(x)
    v.cx.set(x)
    const speed = Math.abs(v.p.vel) * (END - LAND)
    v.bw.spring(CARRY.bw + clamp(speed * 0.02, 0, 10), 260, 18)
    v.bh.spring(CARRY.bh - clamp(speed * 0.01, 0, 5), 260, 18)
    v.dim.set(1 - 0.75 * smooth(0.8, 0.99, p))
    if (p > 0.07 && v.io.target < 1) v.io.tween(1, 280, ease.out)
    const n = Math.max(this.shown, Math.min(99, Math.round(p * 100), Math.floor(this.confirmed * 100 + 1e-8)))
    if (n !== this.shown) {
      this.shown = n
      this.$.pct.textContent = `${n}%`
      this.$.pct.dataset.tone = n >= 60 ? 'warm' : ''
    }
    if (this.finished && !this.pace.hasWork(1) && p > 0.996) this.finish()
  }

  finish() {
    const v = this.v
    this.setPhase('finishing')
    v.p.set(1)
    this.$.pct.textContent = '100%'
    this.$.pct.dataset.tone = 'full'
    v.pscale.spring(1.14, 420, 16)
    this.label('none')
    // the file melts into the bulb, and the bulb fills the pill with green
    v.flash.tween(1, 160, ease.out)
    v.co.tween(0, 200, ease.inOut, 140)
    v.wi.set(1)
    v.ga.set(1)
    v.gx.set(v.bx.v + v.bw.v)
    v.gx.tween(-60, 600, ease.inOut, 120)
    v.haze.tween(1, 120, ease.out, 100)
    this.after(200, () => this.blobAway(150, 9))
    this.after(560, () => {
      v.po.tween(0, 220, ease.inOut)
      v.plift.tween(-10, 260, ease.out)
    })
    this.after(640, () => v.haze.tween(0, 200))
    // the cloud floats to the middle and turns into a tick
    this.after(720, () => {
      v.io.set(0)
      v.ix.tween(CX, 240, ease.out)
      v.iy.tween(CY - 4, 240, ease.out)
      v.is.tween(2, 240, ease.out)
    })
    this.after(880, () => v.arrow.tween(0, 140, ease.in))
    this.after(1000, () => v.cloud.tween(1.1, 80, ease.out))
    this.after(1080, () => v.cloud.tween(0, 160, ease.in))
    this.after(1180, () => {
      v.chx.set(CX)
      v.cho.set(1)
      v.chk.set(0).tween(1, 240, ease.out)
      v.chs.set(0.9).spring(2.05, 320, 13)
    })
    this.after(1640, () => this.compact())
  }

  // the pill pulls in round "✓ Uploaded" with a little jelly, and a few bubbles escape
  compact() {
    const v = this.v
    const textW = this.$.doneText.offsetWidth
    const group = 22.5 + 10 + textW
    const width = Math.round(group + 71)
    v.pw.spring(width, 240, 19)
    v.ph.kick(170)
    v.chx.tween(CX - group / 2 + 11.25, 320, ease.inOut)
    v.chs.spring(1, 260, 20)
    this.$.doneText.style.left = `${CX - group / 2 + 32.5}px`
    this.after(70, () => (this.root.dataset.done = 'on'))
    this.after(700, () => this.bubbles(width))
    this.after(900, () => {
      this.setPhase('done')
      this.say(this.options.text.uploaded()+': '+this.file.name)
      
    })
    this.after(5200, () => this.phase === 'done' && this.reset(), true)
  }

  bubbles(width) {
    if (this.still || !this.$.bubbles.animate) return
    const right = CX + width / 2
    const specs = [
      { x: right - 26, size: 12, delay: 0, rise: 55, ms: 1000, drift: 5 },
      { x: right - 19, size: 8, delay: 150, rise: 70, ms: 1100, drift: -4 },
      { x: right - 32, size: 9.5, delay: 330, rise: 60, ms: 1050, drift: 4 },
    ]
    for (const s of specs) {
      const b = document.createElement('span')
      b.className = 'lu-bubble'
      Object.assign(b.style, { left: `${s.x - s.size / 2}px`, top: `${10 - s.size / 2}px`, width: `${s.size}px`, height: `${s.size}px` })
      this.$.bubbles.appendChild(b)
      const rise = b.animate(
        [
          { transform: 'translate(0, 0) scale(0.2)', opacity: 0 },
          { transform: `translate(${s.drift * 0.4}px, ${-s.rise * 0.22}px) scale(1)`, opacity: 1, offset: 0.2 },
          { transform: `translate(${-s.drift * 0.5}px, ${-s.rise * 0.62}px) scale(0.97, 1.04)`, offset: 0.6 },
          { transform: `translate(${s.drift}px, ${-s.rise}px) scale(1.04, 0.97)`, opacity: 1 },
        ],
        { duration: s.ms, delay: s.delay, easing: 'cubic-bezier(.3,.6,.4,1)', fill: 'forwards' },
      )
      rise.finished.then(() => this.pop(b, s), () => b.remove())
    }
  }

  pop(b, s) {
    if (this.destroyed || !this.$.bubbles.contains(b)) return
    b.classList.add('lu-pop')
    const at = `translate(${s.drift}px, ${-s.rise}px)`
    b.animate([{ transform: `${at} scale(1)`, opacity: 1 }, { transform: `${at} scale(1.9)`, opacity: 0 }], { duration: 240, easing: 'ease-out', fill: 'forwards' }).finished.then(() => b.remove(), () => b.remove())
    for (let i = 0; i < 4; i++) {
      const d = document.createElement('span')
      d.className = 'lu-droplet'
      const cx = s.x + s.drift
      const cy = 10 - s.rise
      Object.assign(d.style, { left: `${cx - 1.2}px`, top: `${cy - 1.2}px` })
      this.$.bubbles.appendChild(d)
      const a = (i / 4) * Math.PI * 2 + 0.6
      const r = s.size * 0.9 + 4
      d.animate([{ transform: 'translate(0, 0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * r}px, ${Math.sin(a) * r}px) scale(0.4)`, opacity: 0 }], { duration: 300, easing: 'ease-out', fill: 'forwards' }).finished.then(() => d.remove(), () => d.remove())
    }
  }

  fail(err) {
    const v = this.v
    this.setPhase('failed')
    this.label('failed')
    v.po.tween(0, 200)
    v.dim.set(1)
    this.say(this.options.text.failed())
  }

  // back to the start: the pill opens out, the green drains away and the sample file comes back
  reset() {
    if (this.phase !== 'done' && this.phase !== 'failed') return
    const v = this.v
    const failed = this.phase === 'failed'
    this.run++
    this.abort?.abort()
    this.clearTimers()
    this.setPhase('resetting')
    this.root.dataset.done = ''
    this.$.bubbles.replaceChildren()
    v.cho.tween(0, 160)
    v.pw.spring(W, 200, 20)
    if (failed) {
      v.co.tween(0, 200)
      this.blobAway()
    }
    this.after(160, () => {
      v.ga.tween(0, 340, ease.inOut)
      v.gap.tween(GAP, 300, ease.inOut)
      v.corner.tween(CORNER, 300, ease.inOut)
    })
    this.after(220, () => {
      v.ix.set(SLOT)
      v.iy.set(CY)
      v.is.set(1)
      v.arrow.set(1)
      v.cloud.set(1)
      v.wi.set(0)
      v.io.tween(1, 260, ease.out)
      this.label('drop')
    })
    this.after(340, () => {
      this.useFile(null)
      this.cardState('')
      v.flash.set(0)
      v.cx.set(HOME.x)
      v.cy.set(HOME.y - 26).spring(HOME.y, 170, 18)
      v.cs.set(PAGE * 0.9).spring(PAGE, 200, 16)
      v.cr.set(HOME.r - 6).spring(HOME.r, 120, 12)
      v.co.tween(1, 280, ease.out)
      v.float.spring(1, 40, 12)
    })
    this.after(660, () => {
      this.$.pct.dataset.tone = ''
      v.gx.set(W + 80)
      v.ga.set(1)
      v.chk.set(0)
      this.setPhase('idle')
    })
  }

  /* ---------- the frame loop ---------- */

  wake() { if (!this.destroyed && !this.inFrame && this.raf == null) { this.last = 0; this.raf = requestAnimationFrame(this.frame) } }

  frame = (now) => {
    this.raf = null
    if(this.destroyed)return
    this.inFrame = true
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.05) : 1 / 60
    this.last = now
    this.clock += dt * 1000

    const due = this.timers.filter((t) => t.at <= this.clock)
    if (due.length) {
      this.timers = this.timers.filter((t) => t.at > this.clock)
      due.sort((a, b) => a.at - b.at).forEach((t) => t.fn())
    }
    if (this.drag) this.steer(dt)
    if (this.phase === 'uploading') this.ride(dt)
    if (this.phase === 'files' && now - this.lastOver > 260) this.filesGone()

    const n = Math.ceil(dt * 240)
    for (let i = 0; i < n; i++) for (const value of this.values) { if (this.still) value.set(value.target); else value.step(dt / n) }
    this.draw()
    this.inFrame = false
    if(this.timers.length || this.phase === 'files' || this.drag || (this.inView && !this.still && this.canChoose()) || this.values.some(value => value.tw || Math.abs(value.v-value.target)>.01 || Math.abs(value.vel)>.01) || (this.phase === 'uploading' && (this.finished || this.pace?.hasWork(this.confirmed)))) this.raf=requestAnimationFrame(this.frame)
  }

  draw() {
    const { v, $ } = this
    this.syncCard()

    // the outline only has to be traced again when its shape has changed
    const key = [v.pw, v.ph, v.gap, v.corner, v.bx, v.by, v.bw, v.bh, v.br, v.bk].map((x) => x.v.toFixed(2)).join() + (v.dash.v > 0.01)
    if (key !== this.shapeKey) {
      this.shapeKey = key
      this.drawShape()
    }

    const t = clamp(v.tint.v, 0, 1)
    const dark = document.documentElement.dataset.wfTheme==='dark'||document.documentElement.dataset.theme==='dark'
    const from=dark?[47,47,49]:GREY, to=dark?[35,80,57]:MINT
    const paint = `rgb(${from.map((c, i) => Math.round(mix(c, to[i], t))).join(',')})`
    if (paint !== this.paint) {
      this.paint = paint
      for (const el of [$.segL, $.segR, $.frostL, $.frostR]) el.style.fill = paint
    }
    $.dash.style.opacity = clamp(v.dash.v, 0, 1)
    // a soft shadow inside the bump that reaches for the file
    const shade = t * clamp(v.bh.v / 18, 0, 1) * (v.bh.v < 40 ? 1 : 0)
    $.shade.setAttribute('opacity', shade.toFixed(3))
    if (shade > 0.001) {
      $.shade.setAttribute('cx', v.bx.v.toFixed(2))
      $.shade.setAttribute('cy', (v.by.v + 4).toFixed(2))
      $.shade.setAttribute('rx', (v.bw.v * 1.7).toFixed(2))
      $.shade.setAttribute('ry', (v.bh.v * 0.95).toFixed(2))
    }

    // the file
    const f = this.still ? 0 : v.float.v
    const s = this.clock / 1000
    const x = v.cx.v + Math.sin(s * 1.3) * 2 * f
    const y = v.cy.v + Math.sin(s * 1.9) * 3.6 * f
    const r = v.cr.v + Math.sin(s * 1.1) * 1.3 * f
    $.card.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${r.toFixed(2)}deg) scale(${v.cs.v.toFixed(4)})`
    $.card.style.opacity = clamp(v.co.v, 0, 1)
    $.flash.style.opacity = clamp(v.flash.v, 0, 1)

    // the cloud icon, drawn twice: dark under the green and white inside it
    for (const [i, icon] of this.icons.entries()) {
      icon.g.setAttribute('transform', `translate(${v.ix.v.toFixed(2)} ${v.iy.v.toFixed(2)}) scale(${(v.is.v * 1.1667).toFixed(4)}) translate(-12 -12)`)
      icon.g.style.opacity = clamp(i ? v.wi.v : v.io.v, 0, 1)
      icon.cloud.setAttribute('transform', `translate(12 11) scale(${Math.max(v.cloud.v, 0).toFixed(4)}) translate(-12 -11)`)
      icon.arrow.setAttribute('transform', `translate(12 17) scale(${Math.max(v.arrow.v, 0).toFixed(4)}) translate(-12 -17)`)
    }

    // the green: it comes in from the right with a soft, bright edge
    const gx = v.gx.v
    const greenOn = gx < W + 60 && v.ga.v > 0.001
    $.greenLayer.style.visibility = greenOn ? 'visible' : 'hidden'
    if (greenOn) {
      $.maskGrad.setAttribute('x1', (gx - 18).toFixed(2))
      $.maskGrad.setAttribute('x2', gx.toFixed(2))
      $.hazeGrad.setAttribute('x1', (gx - 42).toFixed(2))
      $.hazeGrad.setAttribute('x2', (gx + 5).toFixed(2))
      $.greenGroup.style.opacity = clamp(v.ga.v, 0, 1)
      $.haze.style.opacity = clamp(v.ga.v * v.haze.v, 0, 1)
    }

    // the tick
    $.check.setAttribute('transform', `translate(${v.chx.v.toFixed(2)} ${CY}) scale(${Math.max(v.chs.v, 0).toFixed(4)})`)
    $.check.style.strokeDashoffset = (CHECK * (1 - clamp(v.chk.v, 0, 1))).toFixed(2)
    $.check.style.opacity = clamp(v.cho.v, 0, 1)

    // the percentage rides above the file
    $.pct.style.opacity = clamp(v.po.v, 0, 1)
    $.pct.style.transform = `translate(${v.bx.v.toFixed(2)}px, ${(-45 + v.plift.v).toFixed(2)}px) translate(-50%, -50%) scale(${v.pscale.v.toFixed(4)})`
    $.nameDim.style.opacity = clamp(v.dim.v, 0, 1)
  }

  drawShape() {
    const { v, $ } = this
    const f = makeField({ pw: v.pw.v, ph: v.ph.v, cx: CX, cy: CY, bx: v.bx.v, by: v.by.v, bw: v.bw.v, bh: v.bh.v, br: v.br.v, bk: v.bk.v })
    const outer = trace(f, 0, CX, CY, 140)
    const inner = trace(f, -RIM, CX, CY, 140)

    let left = inner
    let right = ''
    const gap = v.gap.v
    if (gap > 0.15) {
      const gl = GAP_AT - gap / 2
      const gr = GAP_AT + gap / 2
      const r = Math.max(v.corner.v, 0)
      left = trace((x, y) => roundCut(f(x, y) + RIM, x - gl, r), 0, Math.min(SLOT, gl - 10), CY, 70) || inner
      right = trace((x, y) => roundCut(f(x, y) + RIM, gr - x, r), 0, gr + 75, CY, 110)
    }

    $.outer.setAttribute('d', outer)
    $.segL.setAttribute('d', left)
    $.segR.setAttribute('d', right)
    $.frostL.setAttribute('d', left)
    $.frostR.setAttribute('d', right)
    $.ring.setAttribute('d', outer + inner)
    $.dash.setAttribute('d', v.dash.v > 0.01 ? trace(f, -RIM * 0.48, CX, CY, 140) : '')
    $.maskPath.setAttribute('d', inner)
    $.clip.setAttribute('d', inner)
    $.green.setAttribute('d', inner)
    $.haze.setAttribute('d', inner)
  }
}
