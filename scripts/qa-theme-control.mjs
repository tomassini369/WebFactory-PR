import assert from 'node:assert/strict'
const themeName=/^(?:Switch to (?:light|dark) mode|Cambiar a modo (?:claro|oscuro))$/

export function themeControl(scope){
 return scope.getByRole('switch',{name:/^(Dark mode|Modo oscuro)$/}).or(scope.getByRole('checkbox',{name:themeName})).or(scope.getByRole('button',{name:themeName}))
}

export async function selectPortalLanguage(page,lang){
 const header=page.locator('.wf-portal-access-header'),trigger=header.locator('.wf-menu-trigger')
 await trigger.click()
 const control=header.getByRole('switch',{name:/Idioma inglés|English language/})
 await control.waitFor()
 if(await control.isChecked()!==(lang==='en'))await control.press('Space')
 await page.waitForFunction(lang=>document.documentElement.lang===lang,lang)
 assert.equal(await control.isChecked(),lang==='en')
 await page.keyboard.press('Escape')
}
export async function selectPortalTheme(page,theme){
 const header=page.locator('.wf-portal-access-header'),trigger=header.locator('.wf-menu-trigger')
 if(await page.locator('html').getAttribute('data-wf-theme')===theme)return
 await trigger.click()
 await themeControl(header).click()
 await page.waitForFunction(theme=>document.documentElement.dataset.wfTheme===theme,theme)
 await page.keyboard.press('Escape')
}
