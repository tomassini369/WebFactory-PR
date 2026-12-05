import assert from 'node:assert/strict'

export async function assertLoginProgress(page,button,{verifyAdvances=false}={}){
 const progress=button.getByRole('status')
 await progress.waitFor()
 assert.equal(await progress.getAttribute('aria-live'),'polite')
 const dot=await progress.evaluate(e=>{
  const style=getComputedStyle(e,'::before')
  return {content:style.content,background:style.backgroundColor,shadow:style.boxShadow,animation:style.animationName}
 })
 assert.equal(dot.content,'""')
 assert.equal(dot.background,'rgb(255, 255, 255)')
 assert.notEqual(dot.shadow,'none')
 assert.equal(dot.shadow.split(/,(?![^(]*\))/).length,2,'Two shadows and the dot form the three-dot indicator')
 assert.equal(dot.animation,'wf-three-dots')
 if(verifyAdvances){
  const ticks=await progress.evaluate(async e=>{
   const animation=e.getAnimations({subtree:true}).find(a=>a.animationName==='wf-three-dots')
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
 try{assert.equal(await progress.evaluate(e=>getComputedStyle(e,'::before').animationName),'none')}
 finally{await page.emulateMedia({reducedMotion:'no-preference'})}
}
