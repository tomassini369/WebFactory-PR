// Only confirmed, non-critical results without an equivalent visible state.
const confirmations = {
  profile: ['Perfil guardado', 'Profile saved'],
  link: ['Enlace copiado', 'Link copied'],
  sample: ['Enlace de ejemplo copiado', 'Sample link copied'],
  download: ['Descarga iniciada', 'Download started'],
  contact: ['Mensaje enviado', 'Message sent'],
  inventory: ['Inventario actualizado', 'Inventory updated'],
  publish: ['Cambios publicados', 'Changes published'],
} as const

type Surface = 'market' | 'portal' | 'storefront'
let active: {key: string; close: () => void} | undefined

export function confirmAction(action: keyof typeof confirmations, es: boolean, surface: Surface = 'market') {
  const message = confirmations[action][es ? 0 : 1]
  const key = location.pathname + surface + message
  if (active?.key === key) return
  active?.close()

  // A native modal makes everything outside it inert, including live regions.
  const parent = (window.CSS?.supports('selector(:modal)') && document.querySelector('dialog:modal')) || document.body
  const status = document.createElement('div')
  status.className = 'wf-confirmation'
  status.dataset.surface = surface
  status.setAttribute('role', 'status')
  status.setAttribute('aria-atomic', 'true')
  status.lang = es ? 'es' : 'en'
  if (surface === 'storefront') {
    const site = document.querySelector('.client-template')
    const accent = site && getComputedStyle(site).getPropertyValue('--template-accent')
    if (accent) status.style.setProperty('--confirmation-edge', accent)
  }
  const pill = document.createElement('span')
  const tick = document.createElement('span')
  tick.setAttribute('aria-hidden', 'true')
  pill.append(tick)
  status.append(pill)
  parent.append(status)

  const viewport = window.visualViewport
  function position() {
    const height = viewport?.height ?? window.innerHeight
    const offset = surface === 'portal' ? Math.max(height / 2, height - 110) : height / 2
    status.style.top = ((viewport?.offsetTop ?? 0) + offset) + 'px'
    status.style.left = ((viewport?.offsetLeft ?? 0) + (viewport?.width ?? window.innerWidth) / 2) + 'px'
    status.style.maxWidth = Math.max(0, (viewport?.width ?? window.innerWidth) - 32) + 'px'
  }
  position()
  viewport?.addEventListener('resize', position)
  viewport?.addEventListener('scroll', position)
  const frame = requestAnimationFrame(() => pill.append(message))
  const fade = window.setTimeout(() => status.dataset.leaving = 'true', 2400)
  const end = window.setTimeout(close, 2650)
  function close() {
    cancelAnimationFrame(frame)
    clearTimeout(fade)
    clearTimeout(end)
    viewport?.removeEventListener('resize', position)
    viewport?.removeEventListener('scroll', position)
    window.removeEventListener('pagehide', close)
    window.removeEventListener('popstate', close)
    window.removeEventListener('hashchange', close)
    parent.removeEventListener('close', close)
    status.remove()
    active = undefined
  }
  active = {key, close}
  window.addEventListener('pagehide', close)
  window.addEventListener('popstate', close)
  window.addEventListener('hashchange', close)
  parent.addEventListener('close', close)
}
