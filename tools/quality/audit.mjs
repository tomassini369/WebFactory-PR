import { chromium } from 'playwright'
import { createRequire } from 'node:module'
import { mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { compare, target } from './checks.mjs'

const [mode, raw, name, selector = 'body'] = process.argv.slice(2)
if (!['audit', 'compare', 'lighthouse'].includes(mode) || !/^[a-z0-9_-]{1,64}$/i.test(name || '')) {
  throw Error('Expected audit|compare|lighthouse URL case-name [ready-selector]')
}
const url = target(raw)
const dir = '.reports/' + name
await mkdir(dir, { recursive: true })
if (mode === 'lighthouse') {
  const result = spawnSync('node_modules/.bin/lighthouse', [
    url, '--quiet', '--chrome-flags=--headless', '--output=html',
    '--output-path=' + dir + '/lighthouse.html', '--no-enable-error-reporting',
  ], { stdio: 'inherit' })
  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
} else {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
  try {
    for (const [width, height] of [[390, 844], [1440, 900]]) {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
      const errors = []
      page.on('pageerror', error => errors.push(error.name))
      const prefix = dir + '/' + width
      try {
        const res = await page.goto(url, { waitUntil: 'domcontentloaded' })
        if (!res?.ok() || target(page.url()) !== url) throw Error('Unexpected response or redirect')
        await page.locator(selector).first().waitFor({ state: 'visible', timeout: 15000 })
        await page.evaluate(() => document.fonts.ready)
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)
        const shot = await page.screenshot({ path: prefix + '.png', animations: 'disabled' })
        await page.addScriptTag({ path: createRequire(import.meta.url).resolve('axe-core/axe.min.js') })
        const violations = await page.evaluate(async () => (await window.axe.run(
          document.querySelector('body.sb-show-main #storybook-root') || document
        )).violations.map(
          ({ id, impact, nodes }) => ({ id, impact, targets: nodes.map(node => node.target) })
        ))
        const report = { width, overflow, errors, violations }
        await writeFile(prefix + '.json', JSON.stringify(report, null, 2))
        console.log({ width, overflow, errors: errors.length, violations: violations.length })
        if (overflow || errors.length || violations.length) process.exitCode = 1
        if (mode === 'compare') {
          await rm(prefix + '.diff.png', { force: true })
          const baseline = await readFile('.baselines/' + name + '/' + width + '.png')
          const result = compare(baseline, shot)
          if (result.pixels) {
            await writeFile(prefix + '.diff.png', result.diff)
            console.error(width, result.pixels, 'changed pixels')
            process.exitCode = 1
          }
        }
      } catch (error) {
        console.error(width, error.message)
        process.exitCode = 1
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser.close()
  }
}
