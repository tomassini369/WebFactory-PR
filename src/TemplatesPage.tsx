import { useMemo, useState } from 'react'
import { templateConfigs, templateGroups, templateVisualStyle } from './templateData'
import { localizeTemplate } from './templateI18n'
import { FACTORY_STYLES, getNativeTemplate, type FactoryStyle, type NativeTemplateProfile } from '../shared/template-library.mjs'
import './templates.css'
import './template-workspace.css'

type Language = 'es' | 'en'
type StyleFilter = FactoryStyle | 'all'
const styleNames:Record<FactoryStyle,Record<Language,string>>={
  Modern:{en:'Modern',es:'Moderno'},
  Luxury:{en:'Luxury',es:'Lujo'},
  Minimal:{en:'Minimal',es:'Minimalista'},
  Bold:{en:'Bold',es:'Audaz'},
}
const capabilityNames:Record<'products'|'services'|'cart'|'bookings',Record<Language,string>>={
  products:{en:'Products',es:'Productos'},
  services:{en:'Services',es:'Servicios'},
  cart:{en:'Cart',es:'Carrito'},
  bookings:{en:'Bookings',es:'Reservaciones'},
}
const capabilityKeys = Object.keys(capabilityNames) as Array<keyof typeof capabilityNames>
const libraryEntries = templateConfigs.flatMap(template=>{
  const profile=getNativeTemplate(template.slug)
  return profile?[{template,profile}]:[]
})

function TemplateResourceDetails({profile,lang}:{profile:NativeTemplateProfile,lang:Language}){
  return <dl className="template-resource-details">
    <div><dt>{lang==='es'?'Estilo base':'Base style'}</dt><dd>{styleNames[profile.defaultStyle][lang]}</dd></div>
    <div><dt>{lang==='es'?'Funciones de la plantilla':'Template features'}</dt><dd>
      {capabilityKeys.filter(key=>profile.defaults[key]).map(key=>capabilityNames[key][lang]).join(' · ')}
    </dd></div>
  </dl>
}

export default function TemplatesPage({lang}:{lang:Language}) {
  const [groupId,setGroupId] = useState(templateGroups[0]?.id || 'all')
  const [style,setStyle] = useState<StyleFilter>('all')
  const group = templateGroups.find((entry)=>entry.id===groupId)
  const styleEntries = useMemo(()=>libraryEntries.filter(({profile})=>style==='all'||profile.defaultStyle===style),[style])
  const templates = useMemo(
    ()=>styleEntries.filter(({template})=>!group||group.categories.includes(template.category)),
    [group,styleEntries]
  )
  const resetFilters=()=>{setGroupId('all');setStyle('all')}

  return <main className="templates-page">
    <section className="templates-hero">
      <div className="shell">
        <p className="eyebrow">WEBFACTORY TEMPLATES</p>
        <h1>{lang==='es'?'Plantillas para tu negocio':'Templates for your business'}</h1>
        <p>{lang==='es'?'Explora diseños y funciones existentes. Factory AI adapta una plantilla base a tu marca y contenido, ajusta su estilo y organiza sus secciones compatibles. Las funciones comerciales se configuran según las necesidades de tu negocio.':'Explore existing designs and features. Factory AI adapts a base template to your brand and content, adjusts its style and arranges compatible sections. Commerce features are configured to suit your business needs.'}</p>
      </div>
    </section>
    <section className="templates-library shell">
      <aside className="template-groups">
        <h2>{lang==='es'?'Tipo de negocio':'Business type'}</h2>
        <div className="template-group-list" role="group" aria-label={lang==='es'?'Tipo de negocio':'Business type'}>
          <button type="button" className={groupId==='all'?'active':''} aria-pressed={groupId==='all'} onClick={()=>setGroupId('all')}>
            <span>{lang==='es'?'Todas las categorías':'All categories'}</span><b>{styleEntries.length}</b>
          </button>
          {templateGroups.map((entry)=>{
            const count=styleEntries.filter(({template})=>entry.categories.includes(template.category)).length
            return <button type="button" key={entry.id} className={entry.id===groupId?'active':''} aria-pressed={entry.id===groupId} onClick={()=>setGroupId(entry.id)}>
              <span>{lang==='es'?entry.nameEs:entry.nameEn}</span><b>{count}</b>
            </button>
          })}
        </div>
      </aside>
      <div className="template-results">
        <header>
          <div><h2>{group?(lang==='es'?group.nameEs:group.nameEn):(lang==='es'?'Todas las plantillas':'All templates')}</h2></div>
          <span role="status">{templates.length} {lang==='es'?(templates.length===1?'plantilla':'plantillas'):(templates.length===1?'template':'templates')}</span>
        </header>
        <div className="template-style-filter" role="group" aria-label={lang==='es'?'Filtrar por estilo':'Filter by style'}>
          <label htmlFor="template-base-style">{lang==='es'?'Estilo base':'Base style'}</label>
          <select id="template-base-style" value={style} onChange={event=>setStyle(event.target.value as StyleFilter)}>
            <option value="all">{lang==='es'?'Todos los estilos':'All styles'}</option>
            {FACTORY_STYLES.map(value=><option key={value} value={value}>{styleNames[value][lang]}</option>)}
          </select>
        </div>
        {templates.length===0?<div className="template-empty">
          <h3>{lang==='es'?'No hay plantillas con esta combinación':'No templates match this combination'}</h3>
          <button type="button" onClick={resetFilters}>{lang==='es'?'Ver todas las plantillas':'Show all templates'}</button>
        </div>:<div className="template-card-grid">
          {templates.map(({template:baseTemplate,profile})=>{
            const template = localizeTemplate(baseTemplate,lang)
            return (
            <article data-restaurant={baseTemplate.slug==='mesa-viva'?'mesa-viva':undefined} className={`template-card visual-${templateVisualStyle(baseTemplate.category)}`} key={template.slug}>
              <a className="template-card-art" aria-label={`${lang==='es'?'Ver':'View'} ${template.name}`} href={'/templates/'+template.slug} style={{backgroundImage:`linear-gradient(180deg,rgba(5,10,16,.05),rgba(5,10,16,.55)),url(${template.heroImage})`}}>
                <span>{template.category}</span>
              </a>
              <div>
                <h3>{template.name}</h3>
                <p>{template.description}</p>
                <TemplateResourceDetails profile={profile} lang={lang}/>
                <div className="template-card-actions">
                  <a href={'/templates/'+template.slug}>{lang==='es'?'Ver Template':'View Template'} ↗</a>
                  <a className="primary" href={'/builder?template='+template.slug}>{lang==='es'?'Usar este Template':'Use this Template'} →</a>
                </div>
              </div>
            </article>
          )})}
        </div>}
      </div>
    </section>
  </main>
}
