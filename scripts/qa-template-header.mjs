/** Use the one shared locale switch inside the storefront disclosure. */
export async function setTemplateLanguage(page,lang){
 const header=page.locator('.wf-storefront-header'),trigger=header.locator('.wf-menu-trigger')
 await trigger.click()
 const control=header.getByRole('switch',{name:/English language|Idioma inglés/})
 await control.waitFor({state:'attached'})
 if(await control.isChecked()!==(lang==='en'))await control.press('Space')
 await page.waitForFunction(l=>document.documentElement.lang===l,lang)
 await trigger.press('Escape')
 await header.locator('.wf-public-dropdown').waitFor({state:'hidden'})
}
