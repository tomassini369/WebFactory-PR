import assert from 'node:assert/strict'

// Call with the network response held open: inspect the hydrated busy submit,
// not a skeleton or a simulated CSS state.
export async function assertLoginProgress(page) {
 const button=page.locator('.wf-login-form:not([inert]) > button[aria-busy=true]')
 await button.waitFor()
 assert(await button.isDisabled(),'Busy login prevents repeated submission')
 const data=await button.evaluate(el=>{
  const label=el.querySelector('.portal-login-progress > span:last-child')
  const loader=el.querySelector('.wf-button-loader')
  const parts=loader?[...loader.children]:[]
  const b=getComputedStyle(el),l=label&&getComputedStyle(label)
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
  const rgb=value=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=value;ctx.fillRect(0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data)}
  const lum=c=>c.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0)
  const ratio=(fg,bg)=>{const a=lum(fg),z=lum(bg);return(Math.max(a,z)+.05)/(Math.min(a,z)+.05)}
  const visible=node=>Boolean(node&&node.getBoundingClientRect().width&&node.getBoundingClientRect().height&&getComputedStyle(node).visibility==='visible')
  const bg=rgb(b.backgroundColor)
  return {label:label?.textContent?.trim(),visible:visible(label),contrast:l?ratio(rgb(l.webkitTextFillColor||l.color),bg):0,
   labelBackground:l?rgb(l.backgroundColor)[3]:255,selection:l?.userSelect||l?.webkitUserSelect,
   overlays:['::before','::after'].map(pseudo=>getComputedStyle(el,pseudo).content),
   bars:parts.map(node=>{const s=getComputedStyle(node),fg=rgb(s.backgroundColor),a=Number(s.opacity)*fg[3]/255;return {visible:visible(node),contrast:ratio(fg.slice(0,3).map((v,i)=>a*v+(1-a)*bg[i]),bg)}})}
 })
 assert(data.label&&data.visible,'Busy label remains rendered')
 assert(data.contrast>=4.5,'Busy label contrast: '+data.contrast)
 assert.equal(data.labelBackground,0,'No highlight behind status text')
 assert.equal(data.selection,'none','Button status text is not selectable')
 assert.deepEqual(data.overlays,['none','none'],'No decorative sheen during authentication')
 assert.equal(data.bars.length,3,'Original loader remains present')
 assert(data.bars.every(b=>b.visible&&b.contrast>=3),'All loader bars are visible in the active theme: '+JSON.stringify(data.bars))
}
