// Text against the plain colour behind it, for the blocks that sit on one colour.
export const weakText=root=>{
 // Measure the finished colour, not one halfway through a change.
 for(const change of document.getAnimations())if(change instanceof CSSTransition)change.finish()
 const canvas=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
 const rgba=value=>{canvas.clearRect(0,0,1,1);canvas.fillStyle=value;canvas.fillRect(0,0,1,1);return [...canvas.getImageData(0,0,1,1).data]}
 const light=([r,g,b])=>[r,g,b].map(v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0)
 const behind=node=>{for(;node;node=node.parentElement){const color=rgba(getComputedStyle(node).backgroundColor);if(color[3]>250)return color}return [255,255,255,255]}
 const parts='.tb :is(h2,p,strong,b,small,.tb-row>span,.tb-valve>span,.tb-go,.tb-all),.tb-sign :is(strong,p,a),.ag-main,.ag-player strong,.ag-player span,.ag-facts p,.ag-facts small,.ag-facts summary,.template-section-heading p,.template-story-copy :is(h2,p),.template-contact :is(h2,p,strong,small,button),.team-card[data-active=true] :is(h3,small,li,.team-card-book),.hl-clean .is-active :is(h3,.meta-text),.template-footer :is(strong,span,a)'
 // Inside a menu or a window every word counts, except the language switch, which inverts its own colours.
 const nodes=root?[...document.querySelectorAll(root+' *')].filter(node=>[...node.childNodes].some(child=>child.nodeType===3&&child.textContent.trim())&&!node.closest('.wf-menu-language,option,[aria-hidden=true]')):[...document.querySelectorAll(parts)]
 return nodes.filter(node=>node.textContent.trim()&&node.getClientRects().length&&!(node.closest('.ag-trap')&&node.closest('.is-active'))).map(node=>{
  const a=light(rgba(getComputedStyle(node).color)),b=light(behind(node))
  return {text:node.textContent.trim().slice(0,30),in:node.className||node.parentElement.className,ratio:Math.round((Math.max(a,b)+.05)/(Math.min(a,b)+.05)*10)/10}
 }).filter(row=>row.ratio<4.5)
}

// Runs in the page: letters of the cover name with something drawn in front of them.
export const coveredName=()=>{
 scrollTo(0,0);const title=document.querySelector('.ag-cover h1'),walker=document.createTreeWalker(title,NodeFilter.SHOW_TEXT),hidden=[]
 for(let node;(node=walker.nextNode());)for(let i=0;i<node.length;i++){
  if(!node.data[i].trim())continue
  const range=document.createRange();range.setStart(node,i);range.setEnd(node,i+1)
  const box=range.getBoundingClientRect(),x=box.left+box.width/2,y=box.top+box.height/2
  if(y>innerHeight||y<0)continue
  const top=document.elementsFromPoint(x,y).find(element=>!element.closest('header'))
  if(!title.contains(top))hidden.push(node.data[i]+' under '+(top?.className?.baseVal??top?.className??'nothing'))
 }
 return hidden
}
// 60% main, 30% second, 10% loud: the loud colour belongs only to what can be tapped.
export const loudNotTappable=()=>{
 const canvas=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
 const rgb=value=>{canvas.clearRect(0,0,1,1);canvas.fillStyle=value;canvas.fillRect(0,0,1,1);return [...canvas.getImageData(0,0,1,1).data].join()}
 const loud=rgb(getComputedStyle(document.querySelector('.ag')).getPropertyValue('--accent').trim())
 return [...document.querySelectorAll('.ag main *,.ag footer *')].filter(node=>node.getClientRects().length&&!node.closest('button,a,input,summary,select,.ag-object,.glass-card-wrapper,.team-card-dots')).filter(node=>{
  const style=getComputedStyle(node)
  return rgb(style.backgroundColor)===loud||(rgb(style.color)===loud&&[...node.childNodes].some(child=>child.nodeType===3&&child.textContent.trim()))
 }).map(node=>node.className||node.tagName)
}
