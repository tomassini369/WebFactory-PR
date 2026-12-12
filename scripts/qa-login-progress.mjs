import assert from 'node:assert/strict'

export async function assertLoginProgress(page,button,{verifyAdvances=false}={}){
 const progress=button.getByRole('status')
 await progress.waitFor()
 assert.equal(await progress.getAttribute('aria-live'),'polite')
 const bars=progress.locator('.wf-button-loader > span')
 const styles=await bars.evaluateAll(nodes=>nodes.map(node=>{
  const css=getComputedStyle(node)
  return [css.width,css.height,css.animationName,css.animationDuration,css.animationDelay]
 }))
 assert.deepEqual(styles,[
  ['3px','20px','wf-button-scale-up4','1s','0s'],
  ['3px','35px','wf-button-scale-up4','1s','0.25s'],
  ['3px','20px','wf-button-scale-up4','1s','0.5s'],
 ])
 if(verifyAdvances){
  const ticks=await progress.evaluate(async e=>{
   const animation=e.getAnimations({subtree:true}).find(a=>a.animationName==='wf-button-scale-up4')
   if(!animation)return null
   await animation.ready
   await new Promise(requestAnimationFrame)
   const before=animation.currentTime
   await new Promise(resolve=>setTimeout(resolve,240))
   return {before,after:animation.currentTime}
  })
  assert(ticks&&ticks.after>ticks.before,'The indicator animation must advance')
 }
 await page.emulateMedia({reducedMotion:'reduce'})
 try{assert.equal(await bars.first().evaluate(e=>getComputedStyle(e).animationName),'none')}
 finally{await page.emulateMedia({reducedMotion:'no-preference'})}
}
