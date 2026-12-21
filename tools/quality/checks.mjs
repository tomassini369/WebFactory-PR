import { PNG } from 'pngjs'
import pixelmatch from 'pixelmatch'

export function target(raw) {
  const url = new URL(raw)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  const preview = /^https:\/\/deploy-preview-\d+--webfactorypr\.netlify\.app$/.test(url.origin)
  if (url.username || url.password || (!preview && !(local && url.protocol === 'http:'))) {
    throw Error('Use a local HTTP page or a WebFactory Netlify deploy preview')
  }
  return url.href
}

export function compare(before, after) {
  const a = PNG.sync.read(before)
  const b = PNG.sync.read(after)
  if (a.width !== b.width || a.height !== b.height) throw Error('Screenshot size changed')
  const diff = new PNG(a)
  const pixels = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1 })
  return { pixels, diff: PNG.sync.write(diff) }
}
