// Keep only the visible placeholder geometry. No forms, images, identifiers
// or live content are copied into the outgoing layer.
const running = new WeakMap<Element, () => void>()
const motion = '(prefers-reduced-motion: no-preference)'
const bars = '.wf-profile-skeleton span, .mk-skeleton i, .mk-search-placeholder'
const fields = '.wf-access-skeleton > :is(h1,p,form), .wf-access-skeleton form > label'

function placeholder(node: HTMLElement) {
  const area = node.querySelector<HTMLElement>('.wf-profile-skeleton,.wf-access-skeleton,.mk-route-skeleton') || node
  const rect = area.getBoundingClientRect()
  const x = Math.max(0, rect.left), y = Math.max(0, rect.top)
  const width = Math.min(innerWidth, rect.right) - x
  const height = Math.min(innerHeight, rect.bottom) - y
  if (width < 1 || height < 1) return

  const layer = document.createElement('div')
  layer.inert = true
  layer.ariaHidden = 'true'
  layer.className = 'wf-shimmer-handoff'
  const style = getComputedStyle(area)
  const dark = document.documentElement.dataset.wfTheme === 'dark'
  let background = style.getPropertyValue('--mk-canvas').trim() || (dark ? '#10151d' : '#f5f7fa')
  for (let el: HTMLElement | null = area; el; el = el.parentElement) {
    const color = getComputedStyle(el).backgroundColor
    if (color.startsWith('rgb(')) { background = color; break }
  }
  Object.assign(layer.style, {
    position:'fixed', pointerEvents:'none', zIndex:'2147483646', overflow:'hidden',
    left:x+'px', top:y+'px', width:width+'px', height:height+'px',
    borderRadius:style.borderRadius, backgroundColor:background,
    maskImage:'linear-gradient(90deg, transparent 46%, black 54%)',
    maskSize:'240% 100%', maskRepeat:'no-repeat'
  })

  function paint(el: Element, pseudo = false) {
    const box = el.getBoundingClientRect()
    if (!box.width || !box.height || box.bottom <= y || box.top >= y+height || box.right <= x || box.left >= x+width) return
    const css = getComputedStyle(el, pseudo ? '::before' : null)
    if (pseudo && css.content === 'none') return
    const bar = document.createElement('div')
    Object.assign(bar.style, {
      position:'absolute', borderRadius:css.borderRadius,
      backgroundColor:css.backgroundColor, opacity:css.opacity,
      left:box.left-x+(pseudo ? parseFloat(css.left)||0 : 0)+'px',
      top:box.top-y+(pseudo ? parseFloat(css.top)||0 : 0)+'px',
      width:pseudo ? css.width : box.width+'px', height:pseudo ? css.height : box.height+'px'
    })
    layer.append(bar)
  }
  if (area.matches('.wf-recovery-skeleton')) paint(area)
  else {
    area.querySelectorAll(bars).forEach(el=>paint(el))
    area.querySelectorAll(fields).forEach(el=>paint(el,true))
  }
  if (!layer.childElementCount) return
  const light = document.createElement('div')
  const tint = dark ? 'rgba(255,255,255,.25)' : 'rgba(255,255,255,.90)'
  Object.assign(light.style, {
    position:'absolute', inset:'0',
    backgroundImage:'linear-gradient(90deg,transparent 46%,rgba(125,155,190,.15) 49%,'+tint+' 51%,transparent 55%)',
    backgroundSize:'240% 100%', backgroundRepeat:'no-repeat'
  })
  layer.append(light)
  return {layer,light}
}

export function skeletonHandoff(node: HTMLElement | null) {
  // Generic route bars do not match the destination. Replaying their
  // bounding box over the next screen leaves a horizontal strip.
  if (node?.classList.contains('public-route-loading')) return
  const parent = node?.parentElement
  if (!node || !parent || parent.closest('[data-skeleton]')) return
  running.get(parent)?.()
  if (!node.animate || !window.matchMedia || !CSS.supports('mask-position','100% 0%')) return
  const preference = window.matchMedia(motion)
  let painted = false
  const frame = requestAnimationFrame(()=>{painted=true})
  return () => {
    cancelAnimationFrame(frame)
    if (!painted || !preference.matches || !node.isConnected) return
    const snapshot = placeholder(node)
    if (!snapshot) return
    queueMicrotask(()=>{
      if (node.isConnected || !parent.isConnected || !preference.matches ||
          parent.querySelector(':scope > [data-skeleton]')) return
      if (parent.querySelector(':scope > [role="alert"], .mk-account-message[role="alert"]')) return
      running.get(parent)?.()
      const {layer,light} = snapshot
      // The profile tabs mount with the content, so clip after React's commit.
      const top = parseFloat(layer.style.top)
      const bottom = top + parseFloat(layer.style.height)
      const header = document.querySelector('.mk-header')?.getBoundingClientRect()
      const tabs = document.querySelector('.mc-tabs, .mk-bottom-nav')?.getBoundingClientRect()
      const insetTop = header?.height ? Math.max(0, header.bottom - top) : 0
      const insetBottom = tabs?.height ? Math.max(0, bottom - tabs.top) : 0
      if (insetTop + insetBottom >= bottom - top) return
      layer.style.clipPath = 'inset('+insetTop+'px 0 '+insetBottom+'px)'
      const options = {duration:180, easing:'ease-in-out', fill:'both'} as const
      // The two gradients share their size, offset, timing and document timeline.
      // The transparent side exposes the already mounted, interactive content.
      const positions = ['100% 0%', '0% 0%']
      document.body.append(layer)
      const sweep = layer.animate({maskPosition:positions}, options)
      const glint = light.animate({backgroundPosition:positions}, options)
      const events = new AbortController()
      const stop = () => {
        events.abort()
        layer.remove()
        sweep.cancel()
        glint.cancel()
        if (running.get(parent) === stop) running.delete(parent)
      }
      running.set(parent,stop)
      const listen = {capture:true, passive:true, signal:events.signal}
      for (const event of ['scroll','resize','pointerdown','keydown','pagehide','popstate','hashchange']) {
        window.addEventListener(event,stop,listen)
      }
      preference.addEventListener('change',stop,listen)
      sweep.finished.then(stop,stop)
      glint.finished.catch(()=>{})
    })
  }
}
