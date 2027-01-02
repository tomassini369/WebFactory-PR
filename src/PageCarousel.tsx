import {orderedRows} from '../shared/page-carousels.mjs'

export type Selection={featured?:string[]|null;team?:string[]|null}
type Row={id:string;name:string;nameEs?:string;nameEn?:string;type?:string;role?:string;variant?:import('../shared/variants.mjs').Variant}
type Props={team?:boolean;rows:Row[];total:number;es:boolean;hidden?:boolean;selected?:string[]|null;
  change:(ids:string[]|null)=>void;edit?:(id?:string)=>void;show?:()=>void}

export default function PageCarousel({team,rows,total,es,hidden,selected,change,edit,show}:Props){
  const t=(a:string,b:string)=>es?a:b
  const limit=team?100:10
  const current=orderedRows(rows,selected,team?100:3)
  const ids=current.map(row=>row.id)
  const others=rows.filter(row=>!ids.includes(row.id))
  const reorder=(from:number,to:number)=>{
    const next=ids.slice()
    next.splice(to,0,...next.splice(from,1))
    change(next)
  }
  const title=team?t('Equipo','Team'):t('Destacados','Highlights')
  const name=(entry:Row)=>{const row=entry.variant||entry;return (es?row.nameEs:row.nameEn)||row.name||row.nameEn||row.nameEs}
  const button=(label:string,action:()=>void,disabled=false,aria?:string)=>
    <button type="button" className="btn secondary" aria-label={aria} disabled={disabled} onClick={action}>{label}</button>
  return <details data-page-group={team?'members':'featured'} className="wf-page-carousel">
    <summary>{title} · {hidden?0:current.length}/{team?rows.length:limit}</summary>
    <p aria-live="polite">{team?t('Integrantes registrados','Registered team members'):t('Catálogo','Catalog')} {total}/100 · {rows.length} {t('disponibles','eligible')}</p>
    <p>{team?t('Ocultar una tarjeta no cambia las citas ni el acceso del integrante.','Hiding a card keeps bookings and member access unchanged.'):t('Quitar un destacado mantiene el artículo en el catálogo.','Removing a highlight keeps the item in the catalog.')}</p>
    {hidden&&show&&button(t('Mostrar sección del equipo','Show team section'),show)}
    <div className="wf-page-actions">
      {edit&&button(team?t('+ Añadir integrante','+ Add team member'):t('+ Añadir producto o servicio','+ Add product or service'),()=>edit(),total>=100)}
      {Array.isArray(selected)?button(t('Volver al orden automático','Restore automatic order'),()=>change(null)):
        <small>{team?t('Automático · todos los disponibles','Automatic · all eligible members'):t('Automático · primeros tres','Automatic · first three')}</small>}
    </div>
    {!current.length&&<p>{t('No hay tarjetas seleccionadas.','No cards selected.')}</p>}
    {[...current,...others].map((row,i)=>{
      const shown=i<current.length
      const label=name(row)
      return <div className="wf-page-choice" key={row.id}>
        <strong>{shown?(i+1)+' · ':''}{label}</strong>
        <small>{team?row.role:row.type==='product'?t('Producto','Product'):t('Servicio','Service')}</small>
        <div className="wf-page-actions">
          {shown&&button('↑',()=>reorder(i,i-1),!i,t('Adelantar ','Move earlier ')+label)}
          {shown&&button('↓',()=>reorder(i,i+1),i===current.length-1,t('Atrasar ','Move later ')+label)}
          {edit&&button(t('Editar','Edit'),()=>edit(row.id),false,t('Editar ','Edit ')+label)}
          {shown?button(team?t('Ocultar','Hide'):t('Quitar','Remove'),()=>change(ids.filter(id=>id!==row.id)),false,t('Quitar del carrusel ','Remove from carousel ')+label):
            button(team?t('Mostrar','Show'):t('Destacar','Feature'),()=>change([...ids,row.id]),ids.length>=limit,t('Añadir al carrusel ','Add to carousel ')+label)}
        </div>
      </div>
    })}
  </details>
}
