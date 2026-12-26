import LiquidFileInput from './LiquidFileInput'
import PageCarousel,{type Selection} from './PageCarousel'
import {eligibleMembers,eligibleProducts} from '../shared/page-carousels.mjs'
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
  site:{siteId:string;revision:number;business:Values;design:{templateSlug?:string};catalog:(Values&{id:string;name:string})[];employees:(Values&{id:string;name:string})[]}
  Fields:ComponentType<{value:Values;setValue:(v:Values)=>void;lang:'es'|'en'}>
  lang:'es'|'en'
  onCatalog?:(id?:string)=>void
  onTeam?:(id?:string)=>void
  onLocations?:()=>void
  draftRef:{current:boolean}
  busy:boolean
  save:(value:Values)=>Promise<void>
}

export function PageContent({site,Fields,lang,busy,save,draftRef,onCatalog,onTeam,onLocations}:Props){
  const es=lang==='es'
  const api=useWorkspaceApi()
  const {business,siteId}=site
  const slug=site.design?.templateSlug
  const template=templateBySlug(slug||'')
  const defaults=template?.gallery||[]
  const initialDraft=()=>({
    fields:business,
    changes:{} as Selection,
    about:[0,1].map(i=>String(business.aboutAssetKeys?.[i]||'')),
    hero:String(business.heroAssetKey||''),
    gallery:pageGallery<Photo>(business.galleryAssetKeys||[],defaults.map((_,i)=>i),business.galleryLayout,slug),
    hidden:(business.hiddenSections||[]) as string[]
  })
  const [draft,setDraft]=useState(initialDraft)
  const {fields,hero,gallery,hidden,about}=draft
  const selections:Selection={...business.carousels,...draft.changes}
  const dirty=useUnsavedChanges(draft,site.revision,setDraft,lang)
  useEffect(()=>{draftRef.current=dirty;return ()=>{draftRef.current=false}},[dirty,draftRef])
  const [pending,setPending]=useState(false)
  const [error,setError]=useState('')
  const [preview,setPreview]=useState<StorefrontSite|null>(null)
  const root=useRef<HTMLDivElement>(null)
  const [editing,setEditing]=useState(false)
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
    if(pending||busy)return false
    setPending(true)
    setError('')
    try{await action();return true}catch(err){setError(err instanceof Error?err.message:es?'Inténtalo de nuevo.':'Please try again.');return false}
    finally{setPending(false)}
  }
  const openPreview=()=>run(async()=>{
    const result=await api('/.netlify/functions/client-admin?pagePreview=1&siteId='+encodeURIComponent(siteId))
    const saved=result.publicSite
    if(saved?.siteId!==siteId||saved.revision!==site.revision)throw Error(es?'Recarga la página para ver la versión actual.':'Reload to see the current version.')
    setPreview({...saved,business:{...saved.business,...fields,carousels:selections,logoUrl:url(fields.logoAssetKey||''),heroUrl:url(hero),
      aboutUrls:about.map(url),
      galleryUrls:gallery.filter(key=>typeof key==='string').map(url),
      galleryLayout:{template:slug||'',slots:gallery.map(key=>typeof key==='number'?key:null)},hiddenSections:hidden}})
    dialog.current?.showModal()
  })
  const selectField=(field:string,id?:string)=>{
    if(field==='team'&&onTeam){dialog.current?.close();onTeam(id);return}
    if(field==='locations'&&onLocations){dialog.current?.close();onLocations();return}
    if(['hours','social','music','featured','members','gallery','texts','about','visibility'].includes(field)){
      const section=root.current?.querySelector<HTMLDetailsElement>('[data-page-group="'+field+'"]')
      const element=section||document.querySelector<HTMLElement>('[data-page-section="'+field+'"]')
      if(!element)return
      dialog.current?.close()
      if(section)section.open=true
      const control=section?.querySelector('summary')||element
      control.focus({preventScroll:true})
      element.scrollIntoView({block:'start'})
      return
    }
    if(field==='catalog'){
      if(id&&onCatalog){dialog.current?.close();onCatalog(id)}
      return
    }
    const input=root.current?.querySelector<HTMLInputElement|HTMLTextAreaElement>('[data-page-field="'+field+'"]')
    if(!input)return
    dialog.current?.close()
    const group=input.closest('details')
    if(group)group.open=true
    input.focus({preventScroll:true})
    input.scrollIntoView({block:'center'})
    if(input.type==='file')input.click()
  }
  const file=(label:string,apply:(key:string)=>void,field?:string)=><label className="wf-page-file">{label}
    <LiquidFileInput lang={lang} compact aria-label={label} data-page-field={field} accept="image/jpeg,image/png,image/webp,image/gif" disabled={pending||busy} onUpload={(photo,progress,signal)=>run(async()=>{
        const key=await uploadPortalPhoto(api,siteId,photo,progress,signal)
        if(!root.current?.isConnected)throw Error(es?'Editor cerrado.':'Editor closed.')
        local.current.set(key,URL.createObjectURL(photo))
        apply(key)
      })}/>
  </label>
  const remove=es?'Quitar':'Remove'
  const move=(from:number,to:number)=>{
    const next=gallery.slice()
    next.splice(to,0,...next.splice(from,1))
    setDraft({...draft,gallery:next})
  }
  const sections=[['about',es?'Acerca de':'About'],['team',es?'Equipo':'Team'],['gallery',es?'Galería':'Gallery'],['social',es?'Redes':'Social links']]
  if(siteCanPublishMusic(site))sections.push(['music',es?'Música':'Music'])
  return <div ref={root} className="wf-page-content">
    <fieldset disabled={busy||pending}>
      <legend>{es?'Logo y portada':'Logo and cover'}</legend>
      <div className="wf-page-photos">
        <div>{fields.logoAssetKey&&<img className="wf-page-logo" alt="Logo" src={url(fields.logoAssetKey)}/>}
          {file(es?'Logo · encabezado':'Logo · header',key=>setDraft({...draft,fields:{...fields,logoAssetKey:key}}),'logo')}
          {fields.logoAssetKey&&<button type="button" className="btn secondary" onClick={()=>setDraft({...draft,fields:{...fields,logoAssetKey:''}})}>{remove} logo</button>}
        </div>
        <div>{cover&&<img alt={es?'Portada':'Cover'} src={cover}/>}
          {file(es?'Portada · imagen principal':'Cover · main image',key=>setDraft({...draft,hero:key}),'hero')}
          {hero&&<button type="button" className="btn secondary" onClick={()=>setDraft({...draft,hero:''})}>{es?'Restaurar portada':'Reset cover'}</button>}
        </div>
      </div>
      <PageCarousel es={es} rows={eligibleProducts(site)} total={site.catalog.length} selected={selections.featured}
        edit={onCatalog} change={featured=>setDraft({...draft,changes:{...draft.changes,featured}})}/>
      <PageCarousel team es={es} rows={eligibleMembers(site)} total={site.employees.length} selected={selections.team}
        hidden={hidden.includes('team')} show={()=>setDraft({...draft,hidden:hidden.filter(id=>id!=='team')})}
        edit={onTeam} change={team=>setDraft({...draft,changes:{...draft.changes,team}})}/>
      <details data-page-group="texts"><summary>{es?'Textos y contacto':'Text and contact'}</summary>
        <div className="ca-grid"><Fields value={fields} setValue={fields=>setDraft({...draft,fields})} lang={lang}/></div>
      </details>
      <details data-page-group="about"><summary>{es?'Acerca de · fotos':'About · photos'}</summary>
        <div className="wf-page-photos">{about.map((key,i)=>{
          const label=es?(i?'Acerca de · derecha':'Acerca de · izquierda'):(i?'About · right':'About · left')
          const fromGallery=!hidden.includes('gallery')&&gallery[i]!==undefined
          const src=url(key)||(fromGallery?url(gallery[i]):cover)
          const update=(next:string)=>setDraft({...draft,about:about.map((old,j)=>i===j?next:old)})
          return <div key={i}>
            {src&&<img src={src} alt={label}/>}
            <small>{key?(es?'Foto independiente':'Separate photo'):fromGallery?(es?'Usa galería ':'Uses gallery ')+(i+1):(es?'Usa portada':'Uses cover')}</small>
            {file(label,update,'about-'+i)}
            {key&&<button type="button" className="btn secondary" onClick={()=>update('')}>{es?'Usar foto automática':'Use automatic photo'}</button>}
          </div>
        })}</div>
      </details>
      <details data-page-group="gallery"><summary>{es?'Galería':'Gallery'} ({gallery.length}/100)</summary>
        <div className="wf-page-photos">{gallery.map((photo,i)=><div key={photo}>
          <img src={url(photo)} alt={(es?'Foto ':'Photo ')+(i+1)} loading="lazy"/>
          <small>{es?'Galería ':'Gallery '}{i+1} · {typeof photo==='number'?(es?'Plantilla':'Template'):(es?'Del negocio':'Business')}</small>
          {file((es?'Reemplazar foto ':'Replace photo ')+(i+1),key=>setDraft({...draft,gallery:gallery.map((p,j)=>j===i?key:p)}),'gallery-'+i)}
          <div className="wf-page-actions">
            <button type="button" disabled={!i} aria-label={(es?'Adelantar foto ':'Move photo earlier ')+(i+1)} onClick={()=>move(i,i-1)}>←</button>
            <button type="button" disabled={i===gallery.length-1} aria-label={(es?'Atrasar foto ':'Move photo later ')+(i+1)} onClick={()=>move(i,i+1)}>→</button>
            <button type="button" aria-label={remove+' '+(i+1)} onClick={()=>setDraft({...draft,gallery:gallery.filter((_,j)=>j!==i)})}>{remove}</button>
          </div>
        </div>)}</div>
        {gallery.length<100&&file(es?'Añadir foto':'Add photo',key=>setDraft({...draft,gallery:[...gallery,key]}))}
        {defaults.length>0&&<button type="button" className="btn secondary" onClick={()=>{if(window.confirm(es?'¿Reemplazar la galería del borrador por la de la plantilla?':'Replace the draft gallery with template photos?'))setDraft({...draft,gallery:defaults.map((_,i)=>i)})}}>{es?'Restaurar galería de plantilla':'Restore template gallery'}</button>}
      </details>
      <details data-page-group="visibility"><summary>{es?'Secciones visibles':'Visible sections'}</summary>
        {sections.map(([key,label])=><label key={key} className="wf-page-check"><input type="checkbox" checked={!hidden.includes(key)} onChange={event=>setDraft({...draft,hidden:event.target.checked?hidden.filter(id=>id!==key):[...hidden,key]})}/>{label}</label>)}
      </details>
      {dirty&&<button type="button" className="btn secondary" onClick={()=>{
        if(window.confirm(es?'¿Descartar los cambios del contenido?':'Discard page content changes?'))
          setDraft(initialDraft())
      }}>{es?'Descartar cambios':'Discard changes'}</button>}
      <div className="wf-page-actions">
        <button type="button" className="btn secondary" onClick={openPreview}>{es?'Vista previa':'Preview'}</button>
        <button type="button" className="ca-save" disabled={!dirty} onClick={()=>save({...fields,...(Object.keys(draft.changes).length?{carouselChanges:draft.changes}:{}),pageContent:{hero,gallery,hidden,about}})}>{es?'Guardar y publicar':'Save and publish'}</button>
      </div>
    </fieldset>
    {pending&&<p role="status">{es?'Cargando…':'Loading…'}</p>}
    {error&&<p role="alert">{error}</p>}
    {createPortal(<dialog ref={dialog} className="wf-page-preview" aria-label={es?'Vista previa':'Preview'} onClose={()=>{setPreview(null);setEditing(false)}}>
      <div className="wf-preview-tools">
        <button type="button" aria-pressed={editing} onClick={()=>setEditing(!editing)}>{editing?(es?'Ver página':'View page'):(es?'Editar aquí':'Edit here')}</button>
        <button type="button" aria-label={es?'Cerrar vista previa':'Close preview'} onClick={()=>dialog.current?.close()}>{es?'Cerrar':'Close'}</button>
        {editing&&<select value="" aria-label={es?'Editar sección':'Edit section'} onChange={e=>selectField(e.target.value)}>
          <option value="">{es?'Editar sección…':'Edit section…'}</option>
          {Object.entries({logo:'Logo',hero:es?'Portada':'Cover',texts:es?'Textos y contacto':'Text and contact',
            featured:es?'Destacados':'Highlights',members:es?'Equipo':'Team',gallery:es?'Galería':'Gallery',about:es?'Acerca de':'About',
            hours:es?'Horarios':'Hours',social:es?'Redes sociales':'Social links',...(siteCanPublishMusic(site)?{music:es?'Música':'Music'}:{}),
            ...(onLocations?{locations:es?'Sucursales':'Locations'}:{}),visibility:es?'Secciones visibles':'Visible sections'
          }).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select>}
      </div>
      {preview&&<Suspense fallback={<p role="status">{es?'Cargando…':'Loading…'}</p>}><Storefront onPageEdit={editing?selectField:undefined} slug={preview.slug} previewSite={preview} previewLanguage={lang}/></Suspense>}
    </dialog>,document.body)}
  </div>
}
