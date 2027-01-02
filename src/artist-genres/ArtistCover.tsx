import {useEffect,useRef,useState,type CSSProperties,type MouseEvent,type ReactNode} from 'react'
import {Clock,MapPin,Pause,Phone,Play,SkipBack,SkipForward} from 'lucide-react'
import type {TemplateConfig} from '../templateData'
import {MusicAudio,timeLabel,useTrackPlayer,type PublicMusic} from '../TemplateMedia'
import {genres,type GenreId} from './genres'
import {nameLines} from './name-lines'
import PlayerObject from './PlayerObject'
import './genres.css'

const silent:PublicMusic={autoplay:false,welcomeId:'',tracks:[]}

/** Cover of the artist page: the music player is the main subject, and where, when and how to reach them stays beside it. */
export default function ArtistCover({genre,config,es,music=silent,autoplay=false,artist,social,book,catalog,locationHref,phoneHref,edit}:{genre:GenreId;config:TemplateConfig;es:boolean;music?:PublicMusic;autoplay?:boolean;artist?:string;social:ReactNode;book:()=>void;catalog?:()=>void;locationHref?:string;phoneHref?:string;edit?:(field:string)=>void}){
 const player=useTrackPlayer(music,autoplay),cover=useRef<HTMLElement>(null)
 const [away,setAway]=useState(false)
 useEffect(()=>{
  if(!cover.current||typeof IntersectionObserver!=='function')return
  const seen=new IntersectionObserver(([entry])=>setAway(!entry.isIntersecting))
  seen.observe(cover.current);return()=>seen.disconnect()
 },[])
 const {track,index,playing,elapsed,duration}=player
 const lines=nameLines(config.name,genre==='pop'?2:3)
 const t=(a:string,b:string)=>es?a:b
 // While editing, a tap opens the field it touches instead of playing or calling.
 const field=(name:string)=>edit?{'data-page-edit':name,onClick:(event:MouseEvent)=>{event.preventDefault();event.stopPropagation();edit(name)}}:{}
 const playLabel=playing?t('Pausar','Pause'):t('Reproducir','Play')
 return <section ref={cover} className="ag-cover" data-playing={playing||undefined} data-long={lines.some(line=>line.length>5)||undefined} style={{'--beat':60/genres[genre].bpm+'s','--len':Math.max(4,...lines.map(line=>line.length))} as CSSProperties}>
  {track&&<MusicAudio player={player}/>}
  <div className="ag-stage">
   <img className="ag-photo" src={config.heroImage} alt="" {...field('hero')}/>
   {genre==='electronica'&&<svg className="ag-lasers" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">{[[180,1],[820,-1]].map(([x,side])=><g key={x} style={{'--side':side} as CSSProperties}>{Array.from({length:9},(_,i)=><line key={i} x1={x} y1="0" x2={x+(i-4)*190} y2="700"/>)}</g>)}</svg>}
   {genre==='tropical'&&<i className="ag-sun" aria-hidden="true"/>}
   <div className="ag-object" aria-hidden="true" onClick={edit?()=>edit('hero'):track&&player.toggle}><PlayerObject genre={genre} photo={config.heroImage} name={config.name} song={track?.title||config.name}/></div>
   <div className="ag-copy">
    {edit&&<button type="button" className="wf-edit-chip" onClick={()=>edit('hero')}>{t('Editar portada','Edit cover')}</button>}
    <h1 {...field(es?'nameEs':'nameEn')}>{lines.map((line,i)=><span key={i}>{line} </span>)}</h1>
    {config.headline!==config.name&&<p>{config.headline}</p>}
    <div className="ag-actions">{config.bookingEnabled&&<button type="button" data-do="book" className="ag-main" onClick={book}>{config.reserveLabel||t('Reservar fecha','Book a date')}</button>}{catalog&&<button type="button" data-do="browse" className="ag-more" onClick={catalog}>{config.browseLabel||t('Ver shows','See shows')}</button>}</div>
   </div>
  </div>
  {track&&<div className="ag-player" role="group" aria-label={t('Reproductor de música','Music player')}>
   <button type="button" className="ag-play" onClick={player.toggle} aria-label={playLabel}>{playing?<Pause size={24} fill="currentColor"/>:<Play size={24} fill="currentColor"/>}</button>
   <div className="ag-song"><strong>{track.title}</strong><span>{artist||t('Pista de demostración','Demo track')}</span></div>
   {music.tracks.length>1&&<div className="ag-skip"><button type="button" disabled={!index} onClick={()=>player.change(index-1)} aria-label={t('Canción anterior','Previous track')}><SkipBack size={20}/></button><button type="button" disabled={index===music.tracks.length-1} onClick={()=>player.change(index+1)} aria-label={t('Canción siguiente','Next track')}><SkipForward size={20}/></button></div>}
   <div className="ag-time"><span>{timeLabel(elapsed)}</span><input type="range" aria-label={t('Posición de reproducción','Playback position')} min={0} max={duration||1} step={.1} value={Math.min(elapsed,duration)} disabled={!duration} style={{'--t':duration?elapsed/duration:0} as CSSProperties} onChange={event=>player.seek(Number(event.target.value))}/><span>{timeLabel(duration)}</span></div>
   {player.error&&<p role="status">{t('No se pudo reproducir la canción.','Could not play this track.')}</p>}
  </div>}
  <div className="ag-facts">
   {(config.location||locationHref)&&<div {...field('address')}><MapPin size={20} aria-hidden="true"/><p><small>{t('Ubicación','Location')}</small>{locationHref?<a href={locationHref} target="_blank" rel="noreferrer">{config.location||'Google Maps'}</a>:config.location}</p></div>}
   {config.hours&&<div {...field('hours')}><Clock size={20} aria-hidden="true"/><p><small>{t('Horario','Hours')}</small>{config.hours}</p></div>}
   {config.phone&&<div {...field('phone')}><Phone size={20} aria-hidden="true"/><p><small>{t('Teléfono','Phone')}</small>{phoneHref?<a href={phoneHref}>{config.phone}</a>:config.phone}</p></div>}
   {social}
   {edit&&<button type="button" className="wf-edit-chip" onClick={()=>edit('social')}>{t('Editar redes','Edit social links')}</button>}
  </div>
  {track&&away&&playing&&<button type="button" className="ag-mini" onClick={player.toggle} aria-label={t('Pausar','Pause')+' '+track.title}><Pause size={18} fill="currentColor" aria-hidden="true"/><span>{track.title}</span></button>}
 </section>
}
