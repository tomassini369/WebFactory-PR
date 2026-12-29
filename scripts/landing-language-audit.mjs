import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import dictionary from '../src/landing/en.js'

const markup = readFileSync(new URL('../src/landing/content.html', import.meta.url), 'utf8')

// Compare the real rendered copy against the supplied source in BOTH languages,
// including hidden tour panels, accessibility labels and animated headlines.
export async function auditLandingLanguage(page, language) {
  const mismatches = await page.evaluate(({markup,dictionary,language})=>{
    const original = document.createElement('template')
    original.innerHTML = markup
    const live = document.querySelector('.wf-landing-content')
    const exempt = '#landing-plan-mount,#landing-feedback-mount,.clock'
    const animated = 'h1[data-words],h2[data-panel],.chap h2,.chap>p'
    const normalize = text => text.replace(/\s+/g,' ').trim()
    const translate = source => language==='en' ? dictionary[source]??source : source
    const results = []
    const walk = (source, actual) => {
      if (source.matches(exempt)) return
      if (!actual) { results.push('Missing '+source.tagName); return }
      for (const attr of ['aria-label','alt','aria-roledescription','title','placeholder']) {
        const value = source.getAttribute(attr)
        if(value && Object.hasOwn(dictionary,value) && actual.getAttribute(attr)!==translate(value))
          results.push(attr+': '+value+' → '+actual.getAttribute(attr))
      }
      if(source.matches(animated)){
        const clone=source.cloneNode(true)
        const w=document.createTreeWalker(clone,NodeFilter.SHOW_TEXT)
        while(w.nextNode()){const n=w.currentNode,key=n.data.trim();if(Object.hasOwn(dictionary,key))n.data=n.data.replace(key,translate(key))}
        if(normalize(actual.textContent)!==normalize(clone.textContent))
          results.push('Animated: '+normalize(clone.textContent)+' → '+normalize(actual.textContent))
        return
      }
      const direct=el=>[...el.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE).map(n=>normalize(n.data)).filter(Boolean)
      const keys=direct(source)
      for (const key of keys) if(Object.hasOwn(dictionary,key) && !direct(actual).includes(translate(key)))
        results.push('Text: '+translate(key)+' → '+direct(actual).join(' | '))
      // Templates contain no React-managed descendants apart from the mounts.
      // Ignore SVG internals and dynamically appended presentation elements.
      if(source.matches('svg,video'))return
      for(let i=0;i<source.children.length;i++)walk(source.children[i],actual.children[i])
    }
    for(let i=0;i<original.content.children.length;i++)walk(original.content.children[i],live.children[i])
    return results
  },{markup,dictionary,language})
  assert.deepEqual(mismatches,[],`Mixed landing copy in ${language}`)
}
