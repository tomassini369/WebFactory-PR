/** Finds the control a lesson step is asking for, inside the regular dashboard.
 * The dashboard header lives in a shadow root and record sheets are portaled to
 * the body, so every open tree is searched; hidden workspaces have no boxes. */
const trees=():(Document|ShadowRoot)[]=>[document,...[...document.querySelectorAll('.wf-original-workspace')].flatMap(host=>host.shadowRoot?[host.shadowRoot]:[])]
export const openModal=()=>trees().flatMap(tree=>[...tree.querySelectorAll<HTMLElement>('dialog:modal')]).filter(dialog=>dialog.getClientRects().length).at(-1)||null
export const openLayers=()=>trees().reduce((sum,tree)=>sum+tree.querySelectorAll('dialog[open],[popover]:popover-open').length,0)
const usable=(element:HTMLElement)=>element.getClientRects().length>0&&!element.closest('[inert],[hidden]')&&getComputedStyle(element).visibility!=='hidden'&&!(element as HTMLButtonElement).disabled
export function findControl(selector:string):HTMLElement|null{
 const modal=openModal()
 for(const tree of trees())for(const element of tree.querySelectorAll<HTMLElement>(selector))if(usable(element)&&(!modal||modal.contains(element)))return element
 return null
}
type Field=HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement
export const isField=(element:HTMLElement):element is Field=>element.matches('input:not([type=checkbox],[type=radio]),textarea,select')
const isEmpty=(field:Field)=>!field.value.trim()||field.type==='number'&&Number(field.value)===0||/^(new item|new employee)$/i.test(field.value.trim())
/** A path lists the controls of one step from first to last. The guide points at
 * the first field still empty and otherwise at the deepest control on screen. */
export function currentControl(path:string[],typing:Element|null):HTMLElement|null{
 const found=path.map(findControl).filter((element):element is HTMLElement=>Boolean(element))
 return found.find(element=>isField(element)&&(element===typing||isEmpty(element)))||found.filter(element=>!isField(element)).at(-1)||found.at(-1)||null
}
/** Safari before 18.x reports boxes of a zoomed tree in its own pixels. */
const zoomFix=(element:Element)=>{
 const host=element.closest('.wf-original-workspace')||(element.getRootNode() as ShadowRoot).host
 const app=host?.shadowRoot?.querySelector('.g-app'),width=app?.getBoundingClientRect().width
 const ratio=width?document.documentElement.clientWidth/width:1
 return Math.abs(ratio-1)>.03?ratio:1
}
export type Box={left:number;top:number;right:number;bottom:number}
export function screenBox(element:Element):Box{const r=element.getBoundingClientRect(),z=zoomFix(element);return {left:r.left*z,top:r.top*z,right:r.right*z,bottom:r.bottom*z}}
const overlap=(a:Box,b:Box)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top))
export type Side='below'|'above'|'right'|'left'|'corner'
/** Chooses the place next to the control that hides the least of what is needed. */
export function placeBubble(area:Box,size:{width:number;height:number},target:Box|null,avoid:Box[]):{left:number;top:number;side:Side}{
 const gap=18,clampX=(x:number)=>Math.max(area.left,Math.min(x,area.right-size.width)),clampY=(y:number)=>Math.max(area.top,Math.min(y,area.bottom-size.height))
 const corners=([[area.right-size.width,area.bottom-size.height],[area.left,area.bottom-size.height],[area.right-size.width,area.top],[area.left,area.top]] as const).map(([left,top])=>({left,top,side:'corner' as Side}))
 if(!target)return {left:clampX((area.left+area.right-size.width)/2),top:clampY(area.bottom),side:'corner'}
 const middleX=clampX((target.left+target.right-size.width)/2),middleY=clampY((target.top+target.bottom-size.height)/2)
 const options=[{left:middleX,top:target.bottom+gap,side:'below' as Side},{left:middleX,top:target.top-gap-size.height,side:'above' as Side},{left:target.right+gap,top:middleY,side:'right' as Side},{left:target.left-gap-size.width,top:middleY,side:'left' as Side},...corners]
 // A panel taller than most of the screen cannot be avoided: keep its heading free.
 const tall=target.bottom-target.top>(area.bottom-area.top)*.6||target.right-target.left>=area.right-area.left&&target.bottom-target.top>(area.bottom-area.top)*.45
 if(tall)return {left:corners[0].left,top:corners[0].top,side:'corner'}
 let best=options[0],lowest=Infinity
 options.forEach((option,order)=>{
  const left=clampX(option.left),top=clampY(option.top),box={left,top,right:left+size.width,bottom:top+size.height}
  const moved=Math.abs(left-option.left)+Math.abs(top-option.top)
  const cost=overlap(box,target)*10+avoid.reduce((sum,other)=>sum+overlap(box,other)*4,0)+order*40+(moved>1&&option.side!=='corner'?400:0)
  if(cost<lowest){lowest=cost;best={left,top,side:moved>1?'corner':option.side}}
 })
 return best
}
/** What the person reads on the control, for the voice. */
export function controlName(element:HTMLElement){
 const label=isField(element)?element.getAttribute('aria-label')||[...(element.labels?.[0]?.childNodes||[])].find(node=>node.textContent?.trim())?.textContent:element.getAttribute('aria-label')||element.querySelector('strong')?.textContent||element.innerText
 const name=(label||'').split('\n')[0].split(' · ')[0].trim();return name.length<=60?name:''
}
export type How='tap'|'type'|'choose'
export const howTo=(element:HTMLElement):How=>element.matches('select')?'choose':isField(element)||element.matches('label')&&element.querySelector('input:not([type=checkbox],[type=radio])')?'type':'tap'

const above=(element:Element):Element|null=>element.assignedSlot||element.parentElement||(element.getRootNode() as ShadowRoot).host||null
/** Travels to a control at a pace the eye can follow, through every scrolling area around it. */
export function travel(element:HTMLElement,stopped:()=>boolean):Promise<void>{
 const areas:Element[]=[];for(let node=above(element);node;node=above(node))if(node.scrollHeight>node.clientHeight||node.scrollWidth>node.clientWidth)areas.push(node)
 const place=()=>areas.map(area=>[area.scrollLeft,area.scrollTop]),from=place()
 element.scrollIntoView({block:element.getBoundingClientRect().height>innerHeight*.7?'start':'center',inline:'nearest',behavior:'instant'})
 const to=place(),moves=areas.map((area,i)=>({area,from:from[i],to:to[i]})).filter(({from,to})=>from[0]!==to[0]||from[1]!==to[1])
 const distance=Math.max(0,...moves.map(({from,to})=>Math.hypot(to[0]-from[0],to[1]-from[1]))),time=Math.max(700,Math.min(2200,distance*1.4)),start=performance.now()
 const at=(share:number)=>moves.forEach(({area,from,to})=>area.scrollTo({left:from[0]+(to[0]-from[0])*share,top:from[1]+(to[1]-from[1])*share,behavior:'instant'}))
 if(!distance)return Promise.resolve()
 at(0)
 return new Promise(resolve=>{const move=(now:number)=>{const part=Math.min(1,Math.max(0,(now-start)/time));if(stopped()){at(1);resolve();return}at(part<.5?2*part*part:1-(2-2*part)**2/2);if(part<1)requestAnimationFrame(move);else resolve()};requestAnimationFrame(move)})
}
