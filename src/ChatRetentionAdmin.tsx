import {useState,type FormEvent} from 'react'
import {marketplaceRequest} from './marketplace-api'

type Conversation = {id:string;siteId:string;kind:'direct'|'review';legalHold:boolean;purging:boolean;expiresAt:number|null}
type Saved = {conversation:Conversation;version:string|null}

export default function ChatRetentionAdmin({es}:{es:boolean}){
 const [saved,setSaved]=useState<Saved|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false)
 const t=(spanish:string,english:string)=>es?spanish:english
 const endpoint='chat-hold'
 async function lookup(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const input=new FormData(event.currentTarget)
  setBusy(true);setError(false);setSaved(null)
  try{setSaved(await marketplaceRequest(endpoint+'?'+new URLSearchParams({siteId:String(input.get('siteId')),id:String(input.get('id')),kind:String(input.get('kind'))})))}catch{setError(true)}finally{setBusy(false)}
 }
 async function update(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!saved?.version)return
  const input=new FormData(event.currentTarget),{id,siteId,kind,legalHold}=saved.conversation
  setBusy(true);setError(false)
  try{setSaved(await marketplaceRequest(endpoint,{id,siteId,kind,version:saved.version,action:legalHold?'release':'hold',reason:legalHold?'case_closed':input.get('reason'),caseRef:input.get('caseRef'),confirmed:input.has('confirmation')}))}
  catch{setError(true);setSaved(null)}finally{setBusy(false)}
 }
 return <details><summary>{t('Conservación de conversaciones','Conversation retention')}</summary>
   <p>{t('Consulta el estado por referencia. No se muestran mensajes privados.','Look up a conversation by reference. Private messages are not shown.')}</p>
   <form onSubmit={lookup}><fieldset disabled={busy}>
    <label>{t('ID del negocio','Business ID')}<input name="siteId" autoComplete="off" required maxLength={120}/></label>
    <label>{t('Referencia de la conversación','Conversation reference')}<input name="id" autoComplete="off" required minLength={64} maxLength={64}/></label>
    <label>{t('Tipo de conversación','Conversation type')}<select name="kind"><option value="direct">{t('Mensaje directo','Direct message')}</option><option value="review">{t('Reseña','Review')}</option></select></label>
    <button>{t('Consultar estado','Check status')}</button>
   </fieldset></form>
   {saved&&<><p role="status">{saved.conversation.legalHold?t('Conservación activa','Retention hold active'):saved.conversation.purging?t('Eliminación en curso','Deletion in progress'):t('Sujeta a la política de inactividad','Subject to the inactivity policy')}</p>
   {saved.version&&!saved.conversation.purging&&<form key={saved.version} onSubmit={update}><fieldset disabled={busy}>
    {!saved.conversation.legalHold&&<label>{t('Motivo','Reason')}<select required name="reason"><option value="legal_request">{t('Solicitud legal','Legal request')}</option><option value="active_dispute">{t('Disputa activa','Active dispute')}</option><option value="safety_investigation">{t('Investigación de seguridad','Safety investigation')}</option></select></label>}
    <label>{t('Número de caso, sin datos personales','Case reference, no personal information')}<input name="caseRef" required minLength={4} maxLength={64}/></label>
    <label><input type="checkbox" name="confirmation" required/>{t('Confirmo esta decisión de conservación.','I confirm this retention decision.')}</label>
    <button>{saved.conversation.legalHold?t('Levantar conservación','Release hold'):t('Aplicar conservación','Place hold')}</button>
   </fieldset></form>}</>}
   {error&&<p role="alert">{t('No se pudo completar la solicitud. Verifica la referencia y vuelve a consultar.','Could not complete the request. Verify the reference and look it up again.')}</p>}
 </details>
}
