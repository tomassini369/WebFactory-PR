// The supplied landing has Spanish source markup. Capture its canonical text
// before any animation or React portal can replace nodes.
import EN from './en.js'

const translations = new WeakMap()
const animated = 'h1[data-words], h2[data-panel]'
const headingText = 'h1[data-words] .ln:not(.hi), h1[data-words] .hi .tx, h2[data-panel]'
const excluded = 'script,style,[data-per],#landing-plan-mount,#landing-feedback-mount'
const attributes = ['aria-label', 'alt', 'aria-roledescription', 'title', 'placeholder']
export const landingText = (source, language) => language === 'en' ? EN[source] ?? source : source

export function localizeLanding(content, language) {
  if (!content) return
  let record = translations.get(content)
  if (!record) {
    const nodes = [], attrs = []
    const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const node = walker.currentNode
      const source = node.data.trim()
      if (Object.hasOwn(EN, source) && !node.parentElement.closest(`${excluded},${animated}`)) {
        nodes.push([node, node.data, source])
      }
    }
    for (const el of content.querySelectorAll(attributes.map(a => `[${a}]`).join(','))) {
      if (el.closest(excluded)) continue
      for (const attr of attributes) {
        const source = el.getAttribute(attr)
        if (Object.hasOwn(EN, source)) attrs.push([el, attr, source])
      }
    }
    record = { nodes, attrs, headings: [...content.querySelectorAll(headingText)].map(el => el.textContent) }
    translations.set(content, record)
  }
  const t = source => landingText(source, language)
  for (const [node, full, source] of record.nodes) node.data = full.replace(source, t(source))
  // SplitText restores headings by recreating their children. Re-query those
  // elements after reverting active splits instead of retaining detached nodes.
  content.querySelectorAll(headingText).forEach((el, i) => { el.textContent = t(record.headings[i]) })
  for (const [el, attr, source] of record.attrs) el.setAttribute(attr, t(source))
}
