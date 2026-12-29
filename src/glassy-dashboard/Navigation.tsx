import {useEffect,useRef,useState,type ReactNode} from 'react'
import {LayoutDashboard,LogOut,Search,X,CalendarDays,Palette,ExternalLink} from 'lucide-react'
import MenuBurger from '../MenuBurger'
import FullscreenAction from '../FullscreenAction'
import {portalIcons} from './portal-icons'
import {confirmLeaveDrafts} from '../interaction-state'
import {useDashboardAppearance} from './Appearance'
import {ProfileAvatar} from './ProfileContext'
import './reference-shell.css'
type Item={id:string;label:string;icon?:number;href?:string;external?:boolean}
type Props={groups:{title:string;items:Item[]}[];activeItem:string;name:string;email:string;lang:'es'|'en';isExpanded:boolean;onExpandedChange:(v:boolean)=>void;onNavigate:(id:string)=>void;onLogout:()=>void;logoutLabel:string;links:Item[];controls:ReactNode;navigationId:string;mobileToggleClass:string;primaryItemIds?:string[]}
export default function DashboardNavigation(p:Props){
 const {prefs}=useDashboardAppearance();const es=p.lang==='es',dialog=useRef<HTMLDialogElement>(null),[query,setQuery]=useState('');const items=p.groups.flatMap(g=>g.items);const primary=(p.primaryItemIds||[]).map(id=>items.find(i=>i.id===id)).filter((i):i is Item=>Boolean(i));const extra=items.filter(i=>!primary.some(x=>x.id===i.id)&&!['appearance','profile'].includes(i.id)).slice(0,2);
 useEffect(()=>{if(!prefs.motion||matchMedia('(prefers-reduced-motion:reduce)').matches)return;const el=document.getElementById(p.navigationId+'-content');if(!el)return;const anim=el.animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:780*prefs.motion,easing:'cubic-bezier(.16,1,.3,1)'});const cancel=()=>anim.cancel();el.addEventListener('pointerdown',cancel,{once:true});return()=>{anim.cancel();el.removeEventListener('pointerdown',cancel)}},[p.activeItem,prefs.motion,p.navigationId]);
 const go=(id:string)=>{if(id!==p.activeItem&&!confirmLeaveDrafts())return;p.onNavigate(id);p.onExpandedChange(false)};
 useEffect(()=>{const el=dialog.current;if(!el)return;if(p.isExpanded&&!el.open)el.showModal();else if(!p.isExpanded&&el.open)el.close()},[p.isExpanded]);
 const icon=(id:string)=>{const Icon=portalIcons[id]||LayoutDashboard;return <Icon size={20} aria-hidden="true"/>};
 const navButton=(i:Item)=> <button type="button" key={i.id} title={i.label} aria-label={i.label} aria-current={i.id===p.activeItem?'page':undefined} onClick={()=>go(i.id)}>{icon(i.id)}<span>{i.label}</span></button>;
 return <><a className="gd-skip" href={'#'+p.navigationId+'-content'}>{es?'Saltar al contenido':'Skip to content'}</a><header className="v5-topbar">
  <div className="v5-topbar__side">
   <button type="button" className={'v5-circle gd-menu-toggle wf-menu-trigger '+p.mobileToggleClass} aria-label={es?'Todos los módulos':'All modules'} aria-controls={p.navigationId} aria-expanded={p.isExpanded} data-wf-menu-motion={prefs.motion>0?undefined:"off"} onClick={()=>p.onExpandedChange(true)}><MenuBurger /></button>
   {items.some(i=>i.id==='bookings')&&<button type="button" className="v5-circle" aria-label={es?'Agenda':'Schedule'} onClick={()=>go('bookings')}><CalendarDays size={20}/></button>}
  </div>
  <nav className="v5-nav" aria-label={es?'Accesos principales':'Primary navigation'}>{primary.slice(0,4).map(navButton)}</nav>
  <div className="v5-topbar__side is-end">
   <button type="button" className="v5-circle" aria-label={es?'Buscar módulo':'Find a module'} onClick={()=>{p.onExpandedChange(true);requestAnimationFrame(()=>dialog.current?.querySelector('input')?.focus())}}><Search size={20}/></button>
   {items.some(i=>i.id==='profile')&&<button type="button" className="v5-circle v5-account" title={p.name} aria-label={es?'Mi perfil':'My profile'} onClick={()=>go('profile')}><ProfileAvatar fallback={p.name}/></button>}
  </div>
  <div className="gd-top-controls v5-settings">{p.controls}</div>
 </header>
 <nav className="gd-dock v5-dock" aria-label={es?'Navegación rápida':'Quick navigation'}>{[...primary,...extra].slice(0,6).map(navButton)}<button type="button" title={es?'Personalización':'Personalization'} aria-label={es?'Personalización':'Personalization'} aria-current={p.activeItem==='appearance'?'page':undefined} onClick={()=>go('appearance')}><Palette size={20}/><span>{es?'Personalización':'Personalization'}</span></button></nav>
 <dialog ref={dialog} id={p.navigationId} className="gd-navigation wf-dropdown-dialog" data-wf-menu-motion={prefs.motion>0?undefined:"off"} aria-labelledby={p.navigationId+'-title'} onCancel={()=>p.onExpandedChange(false)} onClose={()=>p.onExpandedChange(false)} onClick={e=>{if(e.target===e.currentTarget)p.onExpandedChange(false)}}><div className="gd-drawer"><header><div><h2 id={p.navigationId+'-title'}>{p.name}</h2><p>{p.email}</p></div><button type="button" aria-label={es?'Cerrar menú':'Close menu'} onClick={()=>p.onExpandedChange(false)}><X/></button></header><label className="gd-search"><Search size={18}/><input type="search" placeholder={es?'Buscar módulo':'Find a module'} aria-label={es?'Buscar módulo':'Find a module'} value={query} onChange={e=>setQuery(e.target.value)}/></label><nav aria-label={es?'Todos los módulos':'All modules'}>{p.groups.map(g=>{const matches=g.items.filter(i=>(i.label+' '+g.title).toLocaleLowerCase().includes(query.toLocaleLowerCase()));return matches.length?<section key={g.title}><h3>{g.title}</h3>{matches.map(navButton)}</section>:null})}{!items.some(i=>(i.label+' '+p.groups.find(g=>g.items.includes(i))?.title).toLocaleLowerCase().includes(query.toLocaleLowerCase()))&&<p role="status">{es?'No hay módulos que coincidan.':'No matching modules.'}</p>}</nav><footer><a href="/">WebFactory PR</a>{p.links.map(i=><a href={i.href} key={i.id} target={i.external?'_blank':undefined} rel={i.external?'noreferrer':undefined}><ExternalLink size={18}/>{i.label}</a>)}<FullscreenAction lang={p.lang} onActivated={()=>p.onExpandedChange(false)}/><button type="button" onClick={p.onLogout}><LogOut size={18}/>{p.logoutLabel}</button></footer></div></dialog></>
}
