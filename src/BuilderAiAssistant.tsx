import {applyProposedExtras,type ProposedExtras} from '../shared/proposed-extras.mjs'
import {applyCustomize,keepWordsOnly,type Customize} from '../shared/page-custom.mjs'
import {proposedPageStyle} from '../shared/page-styles.mjs'
import {useWorkspaceFetch} from './training/workspace-services'
import { useState, type Dispatch, type SetStateAction } from 'react'
import type { BuilderState } from './WebFactoryBuilder'
import { templateConfigs, templateVisualStyle } from './templateData'
import {templateCapabilities,usesTemplateCapabilities} from './templateCapabilities'
import {validateTemplateComposition} from '../shared/template-composition.mjs'

type Language='es'|'en'
type ItemType='product'|'service'
export type Proposal=ProposedExtras&{customize?:Customize;
  summaryEn:string
  summaryEs:string
  business:import('../shared/service-mode.mjs').ServiceFields & {slug?:string;nameEn:string;nameEs:string;descriptionEn:string;descriptionEs:string;category:string;contactName?:string;phone?:string;whatsapp?:string;email?:string;address?:string;mapsUrl?:string;instagram?:string;facebook?:string;x?:string}
  design:Partial<BuilderState['design']>
  approvedTemplateRecipe?:string
  features:Record<string,boolean>
  catalog:Array<{id?:string;type:ItemType;nameEn:string;nameEs:string;descriptionEn:string;descriptionEs:string;price:number;requiresAppointment:boolean;duration:number}>
  hours?:BuilderState['hours']
  payments?:Partial<Omit<BuilderState['payments'],'ath'|'inPerson'>> & {ath?:{publicPath?:string};inPerson?:{instructions?:string}}
  policies?:Partial<NonNullable<BuilderState['business']['policies']>>
  questions?:string[]
  language?:Language
  reply?:string
  removeCatalog?:string[]
  removeTeam?:string[]
  mediaAssignments?:Array<{index:number;target:string}>
  clearBusinessFields?:string[]
  clearMediaTargets?:string[]
  team:Array<{id?:string;name:string;roleEn:string;roleEs:string;serviceIndexes:number[];serviceIds?:string[];replaceServiceAssignments?:boolean;schedule?:BuilderState['hours']}>
}

const categories=[...new Set([...templateConfigs.map((template)=>template.category),'Other'])]
const createId=(prefix:string)=>`${prefix}-${Date.now()}-${Math.random().toString(36).slice(2,7)}`
const uniqueMatch=(items:any[],predicate:(item:any)=>boolean)=>{const matches=items.filter(predicate);return matches.length===1?matches[0]:undefined}

export function applyFactoryProposal(state:BuilderState,proposal:Proposal,lockedEmail=false,conversation=false):BuilderState {
    if(proposal.approvedTemplateRecipe!==undefined){
      const d=proposal.design,template=templateConfigs.find(entry=>entry.slug===d.templateSlug)
      if(!/^native:[a-f0-9]{64}:[a-f0-9]{64}$/.test(proposal.approvedTemplateRecipe)||!template||!d.style||!['Modern','Luxury','Minimal','Bold'].includes(d.style)||!Object.hasOwn(d,'composition'))throw Error('Invalid approved template recipe.')
      const composition=validateTemplateComposition(d.composition,template.slug)
      const sameBase=template.slug===state.design.templateSlug
      // This is a native visual snapshot. Do not reset catalog, features,
      // payment preferences, staff, hours, content or business fields.
      return {...state,design:{...state.design,templateSlug:template.slug,style:d.style,composition,pageStyle:sameBase?state.design.pageStyle:'',
        ...(sameBase?{}:{primary:template.dark,secondary:template.accent}),
        templateOverrides:[...new Set([...(sameBase?state.design.templateOverrides||[]:[]),'style' as const])]}}
    }
    const generatedCatalog=proposal.catalog.map((item)=>({
      id:(state.catalog.find((existing:any)=>existing.id===item.id)?.id||uniqueMatch(state.catalog,(existing:any)=>existing.type===item.type&&String(existing.nameEn||existing.name||'').toLowerCase()===(item.nameEn||item.nameEs).toLowerCase())?.id)||createId(item.type),type:item.type,name:item.nameEn||item.nameEs,nameEn:item.nameEn,nameEs:item.nameEs,
      price:item.price,description:item.descriptionEn||item.descriptionEs,descriptionEn:item.descriptionEn,
      descriptionEs:item.descriptionEs,requiresAppointment:item.type==='service'&&item.requiresAppointment,
      duration:item.type==='service'?item.duration:0,
    }))
    const generatedTeam=proposal.team.map((member)=>({
      id:(state.team.find((existing:any)=>existing.id===member.id)?.id||uniqueMatch(state.team,(existing:any)=>String(existing.name||'').toLowerCase()===member.name.toLowerCase())?.id)||createId('employee'),name:member.name,role:member.roleEn||member.roleEs,roleEn:member.roleEn,roleEs:member.roleEs,
      ...(member.schedule?{schedule:{...state.hours,...proposal.hours,...(conversation?state.team.find(row=>row.id===member.id)?.schedule:{}),...member.schedule}}:{}),
      serviceIds:[...new Set([...(member.serviceIds||[]).filter(id=>state.catalog.some(item=>item.id===id)),...member.serviceIndexes.map((index)=>generatedCatalog[index]?.id).filter(Boolean)])],
    }))
    const template=templateConfigs.find((entry)=>entry.slug===proposal.design.templateSlug)
    const style=proposedPageStyle(state.design,proposal.design),moved=style!==(state.design.pageStyle||'')||(proposal.design.templateSlug??state.design.templateSlug)!==state.design.templateSlug
    // Another style arrives with its own colours and letters; what the owner asks for in this message goes on top.
    const current=moved?{...state,design:keepWordsOnly(state.design)}:state
    // A page style already has its palette: the page colour changes only through "customize".
    if(style){const {primary:_primary,...design}=proposal.design;proposal={...proposal,design}}
    // A store that also offers a service, or a barber who sells a product: what was just added is never left hidden.
    const shown={...(generatedCatalog.some(item=>item.type==='product')?{products:true}:{}),...(generatedCatalog.some(item=>item.type==='service')?{services:true}:{})}
    const oldTemplate=templateConfigs.find(entry=>entry.slug===current.design.templateSlug)
    const templateFeatureDefaults=template&&template.slug!==current.design.templateSlug&&!current.catalog.length&&!current.team.length&&(!oldTemplate||usesTemplateCapabilities(current.features,templateCapabilities(oldTemplate)))?templateCapabilities(template):{}
    {
      const methods={...current.payments.methods,...proposal.payments?.methods}
      const paymentPatch={...proposal.payments,methods}
      if(paymentPatch.productPayment==='in_person'&&!methods.inPerson)delete paymentPatch.productPayment
      if(paymentPatch.bookingPayment==='in_person'&&!methods.inPerson)delete paymentPatch.bookingPayment
      const name=proposal.business.nameEn||proposal.business.nameEs||current.business.name||''
      const contact=Object.fromEntries(['contactName','phone','whatsapp','email','address','mapsUrl','instagram','facebook','x'].filter(key=>!(key==='email'&&lockedEmail)&&Boolean((proposal.business as any)[key])).map(key=>[key,(proposal.business as any)[key]]))
      const next:BuilderState=({

      ...current,
      business:{
        ...current.business,
        ...contact,
        ...(conversation&&proposal.business.serviceMode&&(!['mobile','online'].includes(current.business.serviceMode||'')||['mobile','online'].includes(proposal.business.serviceMode))?{
          serviceMode:proposal.business.serviceMode,serviceMunicipalities:proposal.business.serviceMunicipalities,internationalService:proposal.business.internationalService
        }:{}),
        ...(conversation?Object.fromEntries((proposal.clearBusinessFields||[]).filter(key=>["phone","whatsapp","address","mapsUrl","instagram","facebook","x"].includes(key)).map(key=>[key,""])):{}),
        name,
        slug:proposal.business.slug||current.business.slug||name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,64),
        policies:{privacy:'',terms:'',refund:'',...current.business.policies,...proposal.policies},
        nameEn:proposal.business.nameEn||current.business.nameEn,
        nameEs:proposal.business.nameEs||current.business.nameEs,
        description:proposal.business.descriptionEn||current.business.description,
        descriptionEn:proposal.business.descriptionEn||current.business.descriptionEn,
        descriptionEs:proposal.business.descriptionEs||current.business.descriptionEs,
        category:categories.includes(proposal.business.category)?proposal.business.category:current.business.category,
      },
      design:{
        ...current.design,
        ...(template&&template.slug!==current.design.templateSlug?{primary:template.dark,secondary:template.accent,style:({modern:"Modern",luxury:"Luxury",minimal:"Minimal",bold:"Bold"} as const)[templateVisualStyle(template.category)],templateOverrides:[]}:{}),
        ...(proposal.design.templateSlug!==undefined&&proposal.design.templateSlug!==current.design.templateSlug&&current.design.composition?{composition:null}:{}),
        ...proposal.design,
        pageStyle:style,
        ...(conversation?{templateOverrides:[...new Set([...(template&&template.slug!==current.design.templateSlug?[]:current.design.templateOverrides||[]),...(['primary','secondary','style'] as const).filter(key=>proposal.design[key]!==undefined)])]}:{}) ,
      },
      features:{...current.features,...(conversation?templateFeatureDefaults:{}),...shown,...proposal.features,stripe:methods.stripe,ath:methods.ath,inPersonPayments:methods.inPerson},
      hours:{...current.hours,...proposal.hours},
      payments:{...current.payments,...paymentPatch,ath:{...current.payments.ath,...paymentPatch.ath},inPerson:{...current.payments.inPerson,...paymentPatch.inPerson}},
      catalog:applyProposedExtras([...current.catalog.map((item:any)=>({...item,...generatedCatalog.find(row=>row.id===item.id)})),...generatedCatalog.filter(row=>!current.catalog.some((item:any)=>item.id===row.id))].filter(item=>!proposal.removeCatalog?.includes(item.id)).slice(0,100),proposal,index=>generatedCatalog[index]?.id,kind=>kind+'_'+crypto.randomUUID().replace(/-/g,'').slice(0,12)),
      team:[...current.team.map((member:any)=>{const proposed=generatedTeam.find(row=>row.id===member.id);return proposed?{...member,...proposed,serviceIds:conversation&&proposal.team.find(row=>row.id===member.id)?.replaceServiceAssignments?proposed.serviceIds:[...new Set([...(member.serviceIds||[]),...proposed.serviceIds])]}:member}),...generatedTeam.filter(row=>!current.team.some((member:any)=>member.id===row.id))].filter(member=>!proposal.removeTeam?.includes(member.id)).map(member=>({...member,serviceIds:member.serviceIds.filter((id:string)=>!proposal.removeCatalog?.includes(id))})).slice(0,100),
    })
      const {design,hidden}=applyCustomize(next.design,next.business.hiddenSections,proposal.customize)
      return {...next,design,...(proposal.customize?{business:{...next.business,hiddenSections:hidden}}:{})}
    }

}

export default function BuilderAiAssistant({state,setState,lang,preserveExisting=false,defaultOpen=false,lockedEmail=false}:{state:any;setState:Dispatch<SetStateAction<any>>;lang:Language;preserveExisting?:boolean;defaultOpen?:boolean;lockedEmail?:boolean}){
  const fetch=useWorkspaceFetch()
  const [open,setOpen]=useState(defaultOpen)
  const [prompt,setPrompt]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [proposal,setProposal]=useState<Proposal|null>(null)

  const generate=async()=>{
    if(prompt.trim().length<10){setError(lang==='es'?'Describe tu negocio o los cambios que deseas.':'Describe your business or the changes you want.');return}
    setBusy(true);setError('');setProposal(null)
    try{
      const response=await fetch('/api/builder-ai',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
          language:lang,
          prompt:prompt.trim(),
          current:{
            business:{
              name:state.business.name,nameEn:state.business.nameEn,nameEs:state.business.nameEs,
              category:state.business.category,description:state.business.description,
              descriptionEn:state.business.descriptionEn,descriptionEs:state.business.descriptionEs,
            },
            design:state.design,
            features:state.features,
            hours:state.hours,
            payments:{methods:state.payments.methods,productPayment:state.payments.productPayment,bookingPayment:state.payments.bookingPayment,bookingDepositPercent:state.payments.bookingDepositPercent,sendCustomerReceipt:state.payments.sendCustomerReceipt,allowTips:state.payments.allowTips},
            policies:state.business.policies,
            catalog:state.catalog.map((item:any)=>({
              type:item.type,name:item.name,nameEn:item.nameEn,nameEs:item.nameEs,
              description:item.description,descriptionEn:item.descriptionEn,descriptionEs:item.descriptionEs,
              price:item.price,requiresAppointment:item.requiresAppointment,duration:item.duration,modifiers:item.modifiers,
            })),
            team:state.team.map((member:any)=>({
              name:member.name,role:member.role,roleEn:member.roleEn,roleEs:member.roleEs,schedule:member.schedule,
            })),
          },
        }),
      })
      const result=await response.json()
      if(!response.ok||!result.ok)throw new Error(result.message||'Factory AI could not generate a proposal.')
      setProposal(result.proposal)
    }catch(e){
      setError(e instanceof Error?e.message:(lang==='es'?'Factory AI no pudo completar la solicitud.':'Factory AI could not complete the request.'))
    }finally{setBusy(false)}
  }

  const apply=()=>{
    if(!proposal)return
    setState((current:any)=>applyFactoryProposal(current,proposal,lockedEmail||preserveExisting))
    setProposal(null);setOpen(false)
  }

  return <section className={'wf-ai-assistant '+(open?'open':'')}>
    <button className="wf-ai-toggle" type="button" aria-expanded={open} onClick={()=>setOpen(value=>!value)}>
      <span>✦</span><div><small>FACTORY AI · BY WEBFACTORY</small><strong>{lang==='es'?'Crea con Factory AI':'Build with Factory AI'}</strong></div><b>{open?'−':'+'}</b>
    </button>
    {open&&<div className="wf-ai-body">
      <p>{lang==='es'?'Describe el negocio o el cambio que quieres. La IA solo modifica la configuración dentro de WebFactory; nunca crea otro proyecto o deployment.':'Describe the business or change you want. AI only modifies configuration inside WebFactory; it never creates another project or deployment.'}</p>
      <p>{lang==='es'?'Factory AI usa los datos del Builder que envías para generar propuestas. No pegues mensajes de Gmail, datos de Google Calendar ni otra información personal sensible en la solicitud.':'Factory AI uses the Builder information you submit to generate proposals. Do not paste Gmail messages, Google Calendar data, or other sensitive personal information into the request.'}</p>
      <textarea rows={5} maxLength={4000} aria-label={lang==='es'?'Describe tu negocio':'Describe your business'} value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder={lang==='es'?'Ejemplo: Tengo un salón de belleza en Puerto Rico. Quiero un website moderno con servicios de color, keratina, uñas y booking por especialista.':'Example: I own a beauty salon in Puerto Rico. I want a modern website with color, keratin, nails and specialist booking.'}/>
      <div className="wf-ai-actions"><span>{prompt.length}/4000</span><button type="button" disabled={busy} onClick={generate}>{busy?(lang==='es'?'Factory AI está creando…':'Factory AI is creating…'):(lang==='es'?'Generar propuesta':'Generate proposal')} ✦</button></div>
      {error&&<div className="wf-ai-error">{error}</div>}
      {proposal&&<div className="wf-ai-proposal">
        <small>{lang==='es'?'PROPUESTA DE FACTORY AI':'FACTORY AI PROPOSAL'}</small>
        <strong>{lang==='es'?(proposal.summaryEs||proposal.summaryEn):(proposal.summaryEn||proposal.summaryEs)}</strong>
        <div>
          <span>{proposal.design.templateSlug?'Template · '+(templateConfigs.find(x=>x.slug===proposal.design.templateSlug)?.name||proposal.design.templateSlug):'Custom'}</span>
          <span>{proposal.catalog.length} {lang==='es'?'artículos':'items'}</span>
          <span>{proposal.team.length} {lang==='es'?'miembros de equipo':'team members'}</span>
        </div>
        <p>{lang==='es'?'Revisa los cambios propuestos, incluyendo horarios, métodos de cobro y políticas. Las credenciales y conexiones no cambian.':'Review proposed changes, including hours, payment preferences and policies. Credentials and connected accounts are not changed.'}</p>
        {!!proposal.questions?.length&&<div role="status"><strong>{lang==='es'?'Datos por confirmar':'Details to confirm'}</strong><ul>{proposal.questions.map((question,index)=><li key={index}>{question}</li>)}</ul><p>{lang==='es'?'Puedes responder en la descripción para generar otra propuesta.':'Answer in the description to generate another proposal.'}</p></div>}
        {Object.keys(proposal.policies||{}).length>0&&<details><summary>{lang==='es'?'Revisar borradores de políticas':'Review policy drafts'}</summary>{Object.entries(proposal.policies||{}).map(([key,value])=><p key={key}><strong>{key==='privacy'?'Privacy notice':key==='terms'?'Purchase and service terms':'Returns, cancellations and deposits'}</strong><br/>{value}</p>)}</details>}
        <nav><button type="button" className="secondary" onClick={()=>setProposal(null)}>{lang==='es'?'Descartar':'Discard'}</button><button type="button" onClick={apply}>{lang==='es'?'Aplicar al Builder':'Apply to Builder'} →</button></nav>
      </div>}
    </div>}
  </section>
}

