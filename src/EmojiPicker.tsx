import {useEffect,useMemo,useRef,useState} from 'react'
import {Delete,Search} from 'lucide-react'
type Emoji=[char:string,es:string,en:string,tones?:1]
// Names from emojibase-data (MIT, Miles Johnson). The drawings are the device's own.
const titles:[icon:string,es:string,en:string][]=[
 ['😀','Caritas','Smileys'],['👋','Personas','People'],['🐻','Animales y naturaleza','Animals and nature'],['🍔','Comida y bebida','Food and drink'],['🚗','Viajes y lugares','Travel and places'],
 ['⚽','Actividades','Activities'],['💡','Objetos','Objects'],['❤️','Símbolos','Symbols'],['🏁','Banderas','Flags']]
const RECENT='wf-emoji-recent',TONE='wf-emoji-tone'
const plain=(value:string)=>value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
const withTone=(char:string,tone:number)=>{
 if(!tone)return char
 const [first,...rest]=Array.from(char)
 if(rest[0]==='\ufe0f')rest.shift()
 return first+String.fromCodePoint(0x1f3fa+tone)+rest.join('')
}
// Windows has no drawings for flags and shows two letters instead: leave those out there.
const lettered=/[\u{1f1e6}-\u{1f1ff}\u{e0020}-\u{e007f}]/u
let flags:boolean|undefined
function drawsFlags(){
 if(flags!==undefined)return flags
 const context=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
 if(!context)return flags=true
 context.font='24px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';context.textBaseline='top';context.fillText('\u{1f1f5}\u{1f1f7}',0,2)
 const {data}=context.getImageData(0,0,40,32)
 flags=false
 for(let at=0;at<data.length;at+=4)if(data[at+3]>200&&Math.max(data[at],data[at+1],data[at+2])-Math.min(data[at],data[at+1],data[at+2])>60){flags=true;break}
 return flags
}
const shown=(char:string)=>!lettered.test(char)||drawsFlags()
function saved<T>(key:string,fallback:T):T{try{return JSON.parse(localStorage.getItem(key)||'')??fallback}catch{return fallback}}
function save(key:string,value:unknown){try{localStorage.setItem(key,JSON.stringify(value))}catch{/* Private browsing: this visit only. */}}
export default function EmojiPicker({es,pick,erase}:{es:boolean;pick:(emoji:string)=>void;erase:()=>void}){
 const [groups,setGroups]=useState<Emoji[][]|null>(null),[failed,setFailed]=useState(false),[query,setQuery]=useState('')
 const [recent,setRecent]=useState<string[]>(()=>{const list=saved<unknown>(RECENT,[]);return Array.isArray(list)?list.filter(x=>typeof x==='string'&&shown(x)).slice(0,24):[]})
 const [tone,setTone]=useState(()=>{const value=saved(TONE,0);return Number.isInteger(value)&&value>=0&&value<=5?value:0})
 const list=useRef<HTMLDivElement>(null)
 useEffect(()=>{let active=true;import('./emoji-data.json').then(data=>{if(active)setGroups((data.default as unknown as Emoji[][]).map(group=>group.filter(e=>shown(e[0]))))}).catch(()=>{if(active)setFailed(true)});return()=>{active=false}},[])
 const found=useMemo(()=>{
  const words=plain(query).split(/\s+/).filter(Boolean)
  if(!words.length)return null
  const phrase=words.join(' '),matches:[Emoji,number][]=[]
  for(const e of (groups||[]).flat()){
   const names=[plain(e[1]),plain(e[2])]
   // Its own name first, then related words.
   if(words.every(word=>names.some(name=>name.includes(word))))matches.push([e,names.some(name=>name.startsWith(phrase))?0:names.some(name=>name.includes(phrase))?1:2])
  }
  return matches.sort((a,b)=>a[1]-b[1]).slice(0,120).map(([e])=>e)
 },[query,groups])
 function choose(char:string){
  pick(char)
  const next=[char,...saved<string[]>(RECENT,recent).filter(x=>x!==char)].slice(0,24)
  save(RECENT,next)
 }
 const button=(e:Emoji)=>{const char=e[3]?withTone(e[0],tone):e[0];return <button type="button" key={e[0]} aria-label={es?e[1]:e[2]} onClick={()=>choose(char)}>{char}</button>}
 const go=(index:number)=>{setQuery('');requestAnimationFrame(()=>{const box=list.current,target=box?.querySelector<HTMLElement>('[data-group="'+index+'"]');if(box&&target)box.scrollTop=target.offsetTop})}
 return <div className="wf-emoji" role="group" aria-label="Emojis">
  <div className="wf-emoji-top">
   <label className="wf-contact-input"><Search size={18} aria-hidden="true"/><input type="search" value={query} aria-label={es?'Buscar emoji':'Search emoji'} placeholder={es?'Buscar emoji':'Search emoji'} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault()}}/></label>
   <button type="button" className="wf-emoji-erase" aria-label={es?'Borrar':'Delete'} onClick={erase}><Delete size={20} aria-hidden="true"/></button>
  </div>
  <div ref={list} className="wf-emoji-list" tabIndex={-1}>
   {failed?<p role="alert">{es?'No se pudieron cargar los emojis.':'Could not load the emojis.'}</p>:!groups?<p role="status">{es?'Cargando…':'Loading…'}</p>
   :found?found.length?<div className="wf-emoji-grid">{found.map(button)}</div>:<p role="status">{es?'Ningún emoji coincide.':'No matching emoji.'}</p>
   :<>
    {recent.length>0&&<section><h3>{es?'Recientes':'Recent'}</h3><div className="wf-emoji-grid">{recent.map(char=><button type="button" key={char} aria-label={char} onClick={()=>choose(char)}>{char}</button>)}</div></section>}
    {groups.map((group,index)=><section key={index} data-group={index}><h3>{titles[index][es?1:2]}</h3>
     {index===1&&<div className="wf-emoji-tones" role="group" aria-label={es?'Tono de piel':'Skin tone'}>{[0,1,2,3,4,5].map(value=><button type="button" key={value} aria-pressed={tone===value} aria-label={(es?'Tono ':'Tone ')+(value+1)} onClick={()=>{setTone(value);save(TONE,value)}}>{withTone('✋',value)}</button>)}</div>}
     <div className="wf-emoji-grid">{group.map(button)}</div></section>)}
   </>}
  </div>
  <nav className="wf-emoji-tabs" aria-label={es?'Categorías':'Categories'}>{titles.map(([icon,spanish,english],index)=><button type="button" key={icon} aria-label={es?spanish:english} onClick={()=>go(index)}>{icon}</button>)}</nav>
 </div>
}
