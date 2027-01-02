// A dish with choices opens its window first: answer what is required and add it, as a guest would.
export const finishChoices=async page=>{
 const detail=page.locator('.template-detail-modal'),cart=page.locator('.cs-cart-lines');await detail.or(cart).first().waitFor()
 if(!await detail.count())return
 for(const group of await detail.locator('.wf-modifier-group').filter({has:page.locator('[data-needed]')}).all()){await group.locator('[data-modifier-toggle]').click();await group.getByRole('radio').first().click()}
 await detail.locator('.template-detail-actions .template-solid').click()
}
