import {useEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react'
import {Clock,MapPin,Pause,Phone,Play,SkipBack,SkipForward} from 'lucide-react'
import type {TemplateConfig} from '../templateData'
import {MusicAudio,timeLabel,useTrackPlayer,type PublicMusic} from '../TemplateMedia'
import {genres,type GenreId} from './genres'
import PlayerObject from './PlayerObject'
import './genres.css'

/** Cover of the artist page: the music player is the main subject, and where, when and how to reach them stays beside it. */
export default function ArtistCover({genre,config,es,music,social,book,catalog}:{genre:GenreId;config:TemplateConfig;es:boolean;music:PublicMusic;social:ReactNode;book:()=>void;catalog:()=>void}){
 const player=useTrackPlayer(music,false),cover=useRef<HTMLElement>(null)
 const [away,setAway]=useState(false)
 useEffect(()=>{
  if(!cover.current||typeof IntersectionObserver!=='function')return
  const seen=new IntersectionObserver(([entry])=>setAway(!entry.isIntersecting))
  seen.observe(cover.current);return()=>seen.disconnect()
 },[])
 const {track,index,playing,elapsed,duration}=player
 const t=(a:string,b:string)=>es?a:b
 if(!track)return null
 const playLabel=playing?t('Pausar','Pause'):t('Reproducir','Play')
 return <section ref={cover} className="ag-cover" data-playing={playing||undefined} style={{'--beat':60/genres[genre].bpm+'s','--len':Math.max(4,...config.name.split(' ').map(word=>word.length))} as CSSProperties}>
  <MusicAudio player={player}/>
  <div className="ag-stage">
   <img className="ag-photo" src={config.heroImage} alt=""/>
   {genre==='electronica'&&<svg className="ag-lasers" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">{[[180,1],[820,-1]].map(([x,side])=><g key={x} style={{'--side':side} as CSSProperties}>{Array.from({length:9},(_,i)=><line key={i} x1={x} y1="0" x2={x+(i-4)*190} y2="700"/>)}</g>)}</svg>}
   {genre==='tropical'&&<i className="ag-sun" aria-hidden="true"/>}
   <div className="ag-object" aria-hidden="true" onClick={player.toggle}><PlayerObject genre={genre} photo={config.heroImage} name={config.name} song={track.title}/></div>
   <div className="ag-copy">
    <h1>{config.name.split(' ').map((word,i)=><span key={i}>{word} </span>)}</h1>
    <p>{config.headline}</p>
    <div className="ag-actions">{config.bookingEnabled&&<button type="button" className="ag-main" onClick={book}>{t('Reservar fecha','Book a date')}</button>}<button type="button" className="ag-more" onClick={catalog}>{t('Ver shows','See shows')}</button></div>
   </div>
  </div>
  <div className="ag-player" role="group" aria-label={t('Reproductor de música','Music player')}>
   <button type="button" className="ag-play" onClick={player.toggle} aria-label={playLabel}>{playing?<Pause size={24} fill="currentColor"/>:<Play size={24} fill="currentColor"/>}</button>
   <div className="ag-song"><strong>{track.title}</strong><span>{t('Pista de demostración','Demo track')}</span></div>
   {music.tracks.length>1&&<div className="ag-skip"><button type="button" disabled={!index} onClick={()=>player.change(index-1)} aria-label={t('Canción anterior','Previous track')}><SkipBack size={20}/></button><button type="button" disabled={index===music.tracks.length-1} onClick={()=>player.change(index+1)} aria-label={t('Canción siguiente','Next track')}><SkipForward size={20}/></button></div>}
   <div className="ag-time"><span>{timeLabel(elapsed)}</span><input type="range" aria-label={t('Posición de reproducción','Playback position')} min={0} max={duration||1} step={.1} value={Math.min(elapsed,duration)} disabled={!duration} style={{'--t':duration?elapsed/duration:0} as CSSProperties} onChange={event=>player.seek(Number(event.target.value))}/><span>{timeLabel(duration)}</span></div>
   {player.error&&<p role="status">{t('No se pudo reproducir la canción.','Could not play this track.')}</p>}
  </div>
  <div className="ag-facts">
   {config.location&&<div><MapPin size={20} aria-hidden="true"/><p><small>{t('Ubicación','Location')}</small>{config.location}</p></div>}
   {config.hours&&<div><Clock size={20} aria-hidden="true"/><p><small>{t('Horario','Hours')}</small>{config.hours}</p></div>}
   {config.phone&&<div><Phone size={20} aria-hidden="true"/><p><small>{t('Teléfono','Phone')}</small>{config.phone}</p></div>}
   {social}
  </div>
  {away&&playing&&<button type="button" className="ag-mini" onClick={player.toggle} aria-label={t('Pausar','Pause')+' '+track.title}><Pause size={18} fill="currentColor" aria-hidden="true"/><span>{track.title}</span></button>}
 </section>
}
