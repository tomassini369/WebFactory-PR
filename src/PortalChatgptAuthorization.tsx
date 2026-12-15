import {useEffect, useState} from 'react'
import {PortalPanel} from './PortalPanel'

import connectionIcon from './chatgpt-webfactory-icon.webp'
import './portal-destination.css'

const endpoint = '/.netlify/functions/chatgpt-control'
type Access = {platformAdmin:boolean; sites:{siteId:string}[]; authorization:{scopes:string[]}|null}

async function readAccess(id:string, signal:AbortSignal):Promise<Access> {
  const response = await fetch(endpoint + '?' + new URLSearchParams(id ? {authorize:id} : undefined), {signal, cache:'no-store'})
  if (!response.ok) throw Error(String(response.status))
  return response.json()
}

export function PortalDestination({es}:{es:boolean}) {
  const [choose,setChoose] = useState(false)
  const id = new URLSearchParams(location.search).get('authorize') || ''
  const url = (admin:boolean) => (admin?'/webfactory-admin/':'/client-admin/') + '?' + new URLSearchParams({seccion:admin?'connections':'integrations', ...(id?{authorize:id}:{})})
  useEffect(()=>{
    const controller = new AbortController()
    readAccess(id,controller.signal).then(access=>{
      if (!controller.signal.aborted) location.replace(url(access.platformAdmin))
    }).catch(()=>{if (!controller.signal.aborted) setChoose(true)})
    return ()=>controller.abort()
  },[id])
  return (
    <main className="wf-connect">
      <div className="wf-connect__sky" aria-hidden="true"><span/><span/><span/></div>
      <section className="wf-connect__card">
        <a className="wf-connect__admin" href={choose ? url(true) : undefined}
          aria-label={choose ? (es ? 'Abrir portal administrativo de WebFactory PR' : 'Open WebFactory PR admin portal') : undefined}>
          <img src={connectionIcon} width="112" height="112" alt="WebFactory PR"/>
        </a>
        <h1>{es ? 'Conectar con ChatGPT' : 'Connect with ChatGPT'}</h1>
        {choose ? (
          <a className="wf-connect__button" href={url(false)}>
            {es ? 'Iniciar sesión en WebFactory' : 'Sign in to WebFactory'}
          </a>
        ) : <p role="status">{es ? 'Abriendo tu portal…' : 'Opening your portal…'}</p>}
      </section>
    </main>
  )
}

export function PortalAuthorization({id,siteId,es}:{id:string;siteId?:string;es:boolean}) {
  const [access,setAccess] = useState<Access|null>(null)
  const [error,setError] = useState(false)
  const [busy,setBusy] = useState(false)
  const [propose,setPropose] = useState(false)
  const [execute,setExecute] = useState(false)
  useEffect(()=>{
    const controller = new AbortController()
    readAccess(id,controller.signal).then(data=>{if (!controller.signal.aborted) setAccess(data)}).catch(()=>{if (!controller.signal.aborted) setError(true)})
    return ()=>controller.abort()
  },[id])
  const permitted = siteId ? access?.sites.some(site=>site.siteId===siteId) : access?.platformAdmin
  async function authorize(){
    if (!permitted || busy) return
    setBusy(true)
    try {
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'consent',requestId:id,siteId:siteId||'',platform:!siteId,allowWrites:propose,allowExecute:execute})})
      if (!response.ok) throw Error()
      const result=await response.json()
      if (!result.redirect) throw Error()
      location.assign(result.redirect)
    } catch {setError(true);setBusy(false)}
  }
  return <PortalPanel className="ca-panel ca-chatgpt-panel"><h2>ChatGPT · WebFactory PR</h2>
    {error || (access && (!permitted || !access.authorization)) ? <p role="alert">{es?'No se pudo autorizar esta conexión. Vuelve a iniciarla desde ChatGPT.':'Unable to authorize this connection. Start again from ChatGPT.'}</p>
    : !access ? <p role="status">{es?'Verificando…':'Checking…'}</p> : <>
      <p>{siteId?(es?'Permitir que ChatGPT consulte el negocio seleccionado.':'Allow ChatGPT to read the selected business.'):(es?'Permitir que ChatGPT consulte la plataforma como administrador.':'Allow ChatGPT to read platform data as an administrator.')}</p>
      {access.authorization?.scopes.includes('webfactory.propose')&&<label><input type="checkbox" checked={propose} onChange={e=>setPropose(e.target.checked)}/>{es?'Permitir propuestas':'Allow proposals'}</label>}
      {access.authorization?.scopes.includes('webfactory.execute')&&<label><input type="checkbox" checked={execute} onChange={e=>setExecute(e.target.checked)}/>{es?'Permitir cambios desde ChatGPT':'Allow changes from ChatGPT'}</label>}
      <button className="btn" disabled={busy} onClick={()=>void authorize()}>{es?'Autorizar ChatGPT':'Authorize ChatGPT'}</button>
    </>}
  </PortalPanel>
}
