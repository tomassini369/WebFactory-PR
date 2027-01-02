import {installFactoryFixture,factoryTurn,factoryView,fixtureBusiness} from './qa-factory-conversation.mjs'
// QA_ORIGIN=https://deploy-preview-… node scripts/browser-press-motion.mjs
import assert from 'node:assert/strict'
import {chromium, webkit} from 'playwright'

const engine = process.env.QA_ENGINE === 'webkit' ? webkit : chromium
const browser = await engine.launch()
const origin = process.env.QA_ORIGIN || 'http://localhost:4173'
try {
  for (const path of ['/templates/northline-barber?estilo=clasico', '/builder?template=northline-barber&estilo=clasico']) {
    const page = await browser.newPage({viewport:{width:390,height:844}, reducedMotion:'no-preference'})
    if(path.startsWith('/builder'))await installFactoryFixture(page,()=>({reply:'Barber fixture ready.',business:fixtureBusiness('Barber fixture','Barber'),features:{bookings:true},catalog:[{type:'service',nameEn:'Haircut',nameEs:'Corte',descriptionEn:'Fixture service',descriptionEs:'Servicio de prueba',price:20,requiresAppointment:true,duration:30}]}))
    await page.goto(origin+path, {waitUntil:'domcontentloaded'})
    let scope = page
    if (path.startsWith('/builder')) {
      await factoryTurn(page,'Configure a barber fixture','Barber fixture ready.')
      await factoryView(page,'preview')
      scope = page.frameLocator('.wf-template-preview-frame')
    }
    const action = scope.locator('.template-hero-actions button').first()
    await action.waitFor()
    const timing = el => el.evaluate(node => getComputedStyle(node).transitionDuration.split(',')[0])
    await action.hover()
    assert.equal(await timing(action), '0.36s')
    await page.mouse.down()
    try {
      await page.waitForFunction(() => document.readyState !== 'loading')
      await action.evaluate(async node => {
        await Promise.all(node.getAnimations().filter(a => a.transitionProperty === 'transform').map(a => a.finished))
      })
      const [scale, transform] = await action.evaluate(node => {
        const style = getComputedStyle(node)
        return [style.scale, new DOMMatrix(style.transform).a]
      })
      assert.equal(scale, 'none')
      assert(Math.abs(transform - .975) < .001)
      await page.mouse.move(1,1)
    } finally {
      await page.mouse.up()
    }
    const cart = scope.locator('.template-cart-button')
    if (await cart.count()) assert.notEqual(await timing(cart.first()), '0.36s')
    await page.emulateMedia({reducedMotion:'reduce'})
    assert.notEqual(await timing(action), '0.36s')
    await page.close()
  }
} finally {
  await browser.close()
}
