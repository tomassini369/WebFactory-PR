import {lazy,Suspense,useEffect,useRef,useState,type ComponentType} from 'react'
import {createPortal} from 'react-dom'
import type {StorefrontSite} from './ClientStorefront'
import {templateBySlug} from './templateData'
import {useWorkspaceApi} from './training/workspace-services'
import {useUnsavedChanges} from './interaction-state'
import {siteAssetUrl,siteCanPublishMusic} from '../shared/site-music.mjs'
import {pageGallery} from '../shared/page-gallery.mjs'
import {uploadPortalPhoto} from './portal-photo'
import './PageContent.css'

const Storefront=lazy(()=>import('./ClientStorefront'))
type Values=Record<string,any>
type Photo=number|string
type Props={
  site:{siteId:string;revision:number;business:Values;design:{templateSlug?:string};catalog:Values[]}
  Fields:ComponentType<{value:Values;setValue:(v:Values)=>void;lang:'es'|'en'}>
  lang:'es'|'en'
  draftRef:{current:boolean}
  busy:boolean
  save:(value:Values)=>Promise<void>
}

export function PageContent({site,Fields,lang,busy,save,draftRef}:Props){
  const es=lang==='es'
  const api=useWorkspaceApi()
  const {business,siteId}=site
  const slug=site.design?.templateSlug
  const template=templateBySlug(slug||'')
  const defaults=template?.gallery||[]
  const initialDraft=()=>({
    fields:business,
    hero:String(business.heroAssetKey||''),
    gallery:pageGallery<Photo>(business.galleryAssetKeys||[],defaults.map((_,i)=>i),business.galleryLayout,slug),
    hidden:(business.hiddenSections||[]) as string[]
  })
  const [draft,setDraft]=useState(initialDraft)
  const {fields,hero,gallery,hidden}=draft
  const dirty=useUnsavedChanges(draft,site.revision,setDraft,lang)
  useEffect(()=>{draftRef.current=dirty;return ()=>{draftRef.current=false}},[dirty,draftRef])
  const [pending,setPending]=useState(false)
  const [error,setError]=useState('')
  const [preview,setPreview]=useState<StorefrontSite|null>(null)
  const dialog=useRef<HTMLDialogElement>(null)
  const local=useRef(new Map<string,string>())
  useEffect(()=>()=>{
    for(const src of local.current.values())URL.revokeObjectURL(src)
    local.current.clear()
  },[])
  const url=(key:Photo)=>typeof key==='number'?defaults[key]:local.current.get(key)||siteAssetUrl(siteId,key)
  const featured=site.catalog.find(item=>item.active!==false&&item.imageAssetKey)
  const cover=url(hero)||template?.heroImage||url(featured?.imageAssetKey||'')
  const run=async(action:()=>Promise<void>)=>{
    if(pending||busy)return
    setPending(true)
    setError('')
    try{await action()}catch(err){setError(err instanceof Error?err.message:es?'Inténtalo de nuevo.':'Please try again.')}
    finally{setPending(false)}
  }
  const openPreview=()=>run(async()=>{
    const result=await api('/.netlify/functions/client-admin?pagePreview=1&siteId='+encodeURIComponent(siteId))
    const saved=result.publicSite
    if(saved?.siteId!==siteId||saved.revision!==site.revision)throw Error(es?'Recarga la página para ver la versión actual.':'Reload to see the current version.')
    setPreview({...saved,business:{...saved.business,...fields,logoUrl:url(fields.logoAssetKey||''),heroUrl:url(hero),
      galleryUrls:gallery.filter(key=>typeof key==='string').map(url),
      galleryLayout:{template:slug||'',slots:gallery.map(key=>typeof key==='number'?key:null)},hiddenSections:hidden}})
    dialog.current?.showModal()
  })
  const file=(label:string,apply:(key:string)=>void)=><label className="wf-page-file">{label}
    <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={event=>{
      const input=event.currentTarget,photo=input.files?.[0]
      input.value=''
      if(photo)void run(async()=>{
        const key=await uploadPortalPhoto(api,siteId,photo)
        if(!input.isConnected)return
        local.current.set(key,URL.createObjectURL(photo))
        apply(key)
      })
    }}/>
  </label>
  const remove=es?'Quitar':'Remove'
  const move=(from:number,to:number)=>{
    const next=gallery.slice()
    next.splice(to,0,...next.splice(from,1))
    setDraft({...draft,gallery:next})
  }
  const sections=[['about',es?'Acerca de':'About'],['team',es?'Equipo':'Team'],['gallery',es?'Galería':'Gallery'],['social',es?'Redes':'Social links']]
  if(siteCanPublishMusic(site))sections.push(['music',es?'Música':'Music'])
  return <div className="wf-page-content">
    <fieldset disabled={busy||pending}>
      <legend>{es?'Logo y portada':'Logo and cover'}</legend>
      <div className="wf-page-photos">
        <div>{fields.logoAssetKey&&<img className="wf-page-logo" alt="Logo" src={url(fields.logoAssetKey)}/>}
          {file('Logo',key=>setDraft({...draft,fields:{...fields,logoAssetKey:key}}))}
          {fields.logoAssetKey&&<button type="button" className="btn secondary" onClick={()=>setDraft({...draft,fields:{...fields,logoAssetKey:''}})}>{remove} logo</button>}
        </div>
        <div>{cover&&<img alt={es?'Portada':'Cover'} src={cover}/>}
          {file(es?'Portada':'Cover',key=>setDraft({...draft,hero:key}))}
          {hero&&<button type="button" className="btn secondary" onClick={()=>setDraft({...draft,hero:''})}>{es?'Restaurar portada':'Reset cover'}</button>}
        </div>
      </div>
      <details><summary>{es?'Textos y contacto':'Text and contact'}</summary>
        <div className="ca-grid"><Fields value={fields} setValue={fields=>setDraft({...draft,fields})} lang={lang}/></div>
      </details>
      <details><summary>{es?'Galería':'Gallery'} ({gallery.length}/100)</summary>
        <div className="wf-page-photos">{gallery.map((photo,i)=><div key={photo}>
          <img src={url(photo)} alt={(es?'Foto ':'Photo ')+(i+1)} loading="lazy"/>
          <small>{i+1} · {typeof photo==='number'?(es?'Plantilla':'Template'):(es?'Del negocio':'Business')}</small>
          {file((es?'Reemplazar foto ':'Replace photo ')+(i+1),key=>setDraft({...draft,gallery:gallery.map((p,j)=>j===i?key:p)}))}
          <div className="wf-page-actions">
            <button type="button" disabled={!i} aria-label={(es?'Adelantar foto ':'Move photo earlier ')+(i+1)} onClick={()=>move(i,i-1)}>←</button>
            <button type="button" disabled={i===gallery.length-1} aria-label={(es?'Atrasar foto ':'Move photo later ')+(i+1)} onClick={()=>move(i,i+1)}>→</button>
            <button type="button" aria-label={remove+' '+(i+1)} onClick={()=>setDraft({...draft,gallery:gallery.filter((_,j)=>j!==i)})}>{remove}</button>
          </div>
        </div>)}</div>
        {gallery.length<100&&file(es?'Añadir foto':'Add photo',key=>setDraft({...draft,gallery:[...gallery,key]}))}
        {defaults.length>0&&<button type="button" className="btn secondary" onClick={()=>{if(window.confirm(es?'¿Reemplazar la galería del borrador por la de la plantilla?':'Replace the draft gallery with template photos?'))setDraft({...draft,gallery:defaults.map((_,i)=>i)})}}>{es?'Restaurar galería de plantilla':'Restore template gallery'}</button>}
      </details>
      <details><summary>{es?'Secciones visibles':'Visible sections'}</summary>
        {sections.map(([key,label])=><label key={key} className="wf-page-check"><input type="checkbox" checked={!hidden.includes(key)} onChange={event=>setDraft({...draft,hidden:event.target.checked?hidden.filter(id=>id!==key):[...hidden,key]})}/>{label}</label>)}
      </details>
      {dirty&&<button type="button" className="btn secondary" onClick={()=>{
        if(window.confirm(es?'¿Descartar los cambios del contenido?':'Discard page content changes?'))
          setDraft(initialDraft())
      }}>{es?'Descartar cambios':'Discard changes'}</button>}
      <div className="wf-page-actions">
        <button type="button" className="btn secondary" onClick={openPreview}>{es?'Vista previa':'Preview'}</button>
        <button type="button" className="ca-save" disabled={!dirty} onClick={()=>save({...fields,pageContent:{hero,gallery,hidden}})}>{es?'Guardar y publicar':'Save and publish'}</button>
      </div>
    </fieldset>
    {pending&&<p role="status">{es?'Cargando…':'Loading…'}</p>}
    {error&&<p role="alert">{error}</p>}
    {createPortal(<dialog ref={dialog} className="wf-page-preview" aria-label={es?'Vista previa':'Preview'} onClose={()=>setPreview(null)}>
      <button type="button" className="ca-save" onClick={()=>dialog.current?.close()}>{es?'Cerrar vista previa':'Close preview'}</button>
      {preview&&<Suspense fallback={<p role="status">{es?'Cargando…':'Loading…'}</p>}><Storefront slug={preview.slug} previewSite={preview} previewLanguage={lang}/></Suspense>}
    </dialog>,document.body)}
  </div>
}
