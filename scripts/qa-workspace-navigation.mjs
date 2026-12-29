import {themeControl} from './qa-theme-control.mjs'

/** Settings are visible in the original workspace's real menu, not in its page header. */
export async function withWorkspaceMenu(page,action){
 const workspace=page.locator('.wf-original-workspace')
 if(!await workspace.count()){
  const drawer=page.locator('.gd-navigation')
  if(!await drawer.count())return action(page)
  const opened=!await drawer.isVisible()
  if(opened)await page.locator('.gd-menu-toggle').click()
  await drawer.waitFor()
  try{return await action(drawer)}
  finally{if(opened&&await drawer.isVisible()){await page.keyboard.press('Escape');await drawer.waitFor({state:'hidden'})}}
 }
 const menu=page.locator('.wf-original-workspace').getByRole('dialog',{name:/^(All modules|Todos los módulos)$/})
 const opened=!await menu.isVisible()
 if(opened)await page.locator('.wf-original-workspace .gd-menu-toggle').click()
 await menu.waitFor()
 try{return await action(workspace.locator('[slot="settings"]'))}
 finally{if(opened&&await menu.isVisible()){await page.keyboard.press('Escape');await menu.waitFor({state:'hidden'})}}
}
export async function setPortalLanguage(page,lang){
 await withWorkspaceMenu(page,async scope=>{
  const control=scope.getByRole('switch',{name:/English language|Idioma inglés/})
  await control.waitFor({state:'attached'})
  if(await control.isChecked()!==(lang==='en'))await control.press('Space')
  await page.waitForFunction(value=>document.documentElement.lang===value,lang)
 })
}
export async function setPortalTheme(page,theme){
 if(await page.locator('html').getAttribute('data-wf-theme')===theme)return
 await withWorkspaceMenu(page,scope=>themeControl(scope).click())
 await page.waitForFunction(value=>document.documentElement.dataset.wfTheme===value,theme)
}

/** Exercise the same disclosures and controls a portal user sees. */
export async function selectPortalSection(page,name){
 if(await page.locator('.gd-root').count()){
  if(['Seguridad de mi cuenta','Account security'].includes(name)){
   const es=name==='Seguridad de mi cuenta';await selectPortalSection(page,es?'Mi perfil':'My profile');
   await page.locator('.gd-profile-sections').getByRole('button',{name:es?'Seguridad':'Security',exact:true}).click();return;
  }

  if(!await page.locator('.gd-navigation').isVisible())await page.locator('.gd-menu-toggle').click();
  const drawer=page.locator('.gd-navigation');await drawer.waitFor({state:'visible'});
  await drawer.getByRole('button',{name,exact:true}).click();return;
 }
 const sidebar=page.locator('.gd-navigation');
 const toggle=page.locator('.ca-mobile-menu-toggle,.wfa-menu-toggle');
 if(!await sidebar.isVisible())await toggle.click();
 const button=sidebar.getByRole('button',{name,exact:true,includeHidden:true});
 if(!await button.isVisible()){
  if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
  const disclosure=button.locator('xpath=ancestor::details[1]');
  if(await disclosure.count()&&!await disclosure.evaluate(el=>el.open))await disclosure.locator(':scope>summary').click();
 }
 await button.click();
}
export async function openPanelTools(panel){
 const menu=panel.locator(':scope>.wf-panel-tools');
 if(await menu.evaluate(el=>el.tagName!=='DETAILS'))return;
 if(!await menu.evaluate(el=>el.open))await menu.locator(':scope>summary').click();
}
export async function showBuilderPreview(page){
 const switcher=page.locator('.wf-builder-view-switch');
 if(await switcher.isVisible()){
  const preview=switcher.getByRole('button',{name:/^(Preview|Vista previa)$/});
  if(await preview.getAttribute('aria-pressed')!=='true')await preview.click();
 }
}

/** Confirm a real portal save through a fresh response and its accessible result.
 * The confirmation is attached to body (or the active dialog), not the workspace.
 * Waiting for the previous notice to disappear prevents false positive reuse.
 */
export async function savePortalSection(page,button,section,lang){
 const status=page.locator('.wf-confirmation[data-surface="portal"][role="status"]');
 await status.waitFor({state:'hidden'});
 const [response]=await Promise.all([
  page.waitForResponse(response=>{
   const request=response.request();
   return new URL(response.url()).pathname.endsWith('/client-admin')&&request.method()==='PATCH'&&request.postDataJSON()?.section===section;
  }),
  button.click(),
 ]);
 if(response.status()!==200)throw Error(`Portal ${section} save returned HTTP ${response.status()}`);
 const saved=await response.json();
 if(saved.ok!==true||!saved.site)throw Error(`Portal ${section} save did not return the saved site`);
 await status.filter({hasText:lang==='es'?'Cambios publicados':'Changes published'}).waitFor();
 return saved.site;
}
