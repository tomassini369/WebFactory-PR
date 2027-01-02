import type {BuilderState} from './WebFactoryBuilder'
import {templateConfigs,templateGroups} from './templateData'
import {pageStylesFor} from '../shared/page-styles.mjs'

/** What the chosen page still needs from the owner. The design is not on the list: it is already done. */
function contentSteps(state:BuilderState,es:boolean):[string,boolean][]{
 const {business,features,payments}=state,policies=business.policies
 return [
  [es?'Nombre y contacto':'Name and contact',Boolean(business.name&&business.contactName&&business.email)],
  [es?'Lo que ofreces y tus precios':'What you offer and your prices',state.catalog.length>0],
  ...(features.bookings?[[es?'Equipo que atiende':'Team',state.team.length>0] as [string,boolean]]:[]),
  [es?'Logo y fotos':'Logo and photos',Boolean(business.logo||business.hero||business.gallery?.length)],
  [es?'Formas de pago':'Ways to pay',Object.values(payments.methods).some(Boolean)],
  [es?'Políticas':'Policies',Boolean(policies?.privacy&&(!(features.cart||features.bookings)||policies.terms&&policies.refund))],
 ]
}

export default function FactoryTemplate({state,es,disabled,change}:{state:BuilderState;es:boolean;disabled:boolean;change:(slug:string,look?:string)=>void}){
 const template=templateConfigs.find(entry=>entry.slug===state.design.templateSlug)
 if(!template)return null
 const steps=contentSteps(state,es),done=steps.filter(([,ready])=>ready).length
 return <div className="factory-template">
  <div className="factory-template-row">
   <img src={template.heroImage} alt="" width={44} height={44}/>
   <span><small>{es?'Tu plantilla':'Your template'}</small><strong>{template.name}</strong></span>
   <label className="factory-template-change"><span aria-hidden="true">{es?'Cambiar':'Change'}</span>
    <select aria-label={es?'Cambiar de plantilla':'Change template'} disabled={disabled} value={template.slug} onChange={e=>change(e.target.value)}>
     {templateGroups.map(group=><optgroup key={group.id} label={es?group.nameEs:group.nameEn}>{templateConfigs.filter(entry=>group.categories.includes(entry.category)).map(entry=><option key={entry.slug} value={entry.slug}>{entry.name}</option>)}</optgroup>)}
    </select></label>
  </div>
  {pageStylesFor(template.slug).length>0&&<label className="factory-template-look"><span>{es?'Estilo de la página':'Page style'}</span>
   <select disabled={disabled} value={state.design.pageStyle||'classic'} onChange={e=>change(template.slug,e.target.value)}>
    {pageStylesFor(template.slug).map(look=><option key={look.id} value={look.id}>{look[es?'es':'en']}</option>)}<option value="classic">{es?'Clásico':'Classic'}</option>
   </select></label>}
  <details><summary>{es?`Tus datos: ${done} de ${steps.length}`:`Your details: ${done} of ${steps.length}`}</summary>
   <ul>{steps.map(([label,ready])=><li key={label} data-ready={ready}><span aria-hidden="true">{ready?'✓':''}</span>{label}<i className="wf-sr-only">{ready?(es?' (listo)':' (done)'):(es?' (falta)':' (missing)')}</i></li>)}</ul>
  </details>
 </div>
}
