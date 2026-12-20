import { expect, test } from 'vitest'
import { PNG } from 'pngjs'
import { compare, target } from './checks.mjs'

test.each(['https://webfactorypr.com/', 'file:///tmp/', 'https://deploy-preview-1--webfactorypr.netlify.app.invalid/', 'http://foo@localhost/'])('reject %s', value => {
  expect(() => target(value)).toThrow()
})
test.each(['http://127.0.0.1:6006/', 'https://deploy-preview-167--webfactorypr.netlify.app/'])('allow %s', value => {
  expect(target(value)).toBe(value)
})
test('detect pixel and layout changes', () => {
  const sample = (width, value) => {
    const image = new PNG({ width, height: 5 })
    image.data.fill(value)
    return PNG.sync.write(image)
  }
  const white = sample(5, 255)
  expect(compare(white, white).pixels).toBe(0)
  const black = new PNG({ width: 5, height: 5 })
  black.data.fill(0)
  for (let i = 3; i < black.data.length; i += 4) black.data[i] = 255
  expect(compare(white, PNG.sync.write(black)).pixels).toBe(25)
  expect(() => compare(white, sample(6, 255))).toThrow(/size/)
})
