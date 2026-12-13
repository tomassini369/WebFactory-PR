import {PortalAuthorization} from './PortalChatgptAuthorization'
import {useEffect, useState} from 'react'
import {PortalPanel} from './PortalPanel'
import {startVisiblePolling} from './visible-polling'

type Grant = {id:string; siteId:string; platform:boolean; revoked:boolean; expiresAt:number}
const endpoint = '/.netlify/functions/chatgpt-control'

export default function ChatgptConnection({lang, siteId}:{lang:'es'|'en'; siteId?:string}) {
  const es = lang === 'es'
  const [grants, setGrants] = useState<Grant[] | null>(null)
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (busy) return
    const poll = startVisiblePolling(async signal => {
      try {
        const response = await fetch(endpoint, {signal, cache:'no-store'})
        if (!response.ok) throw Error()
        const data = await response.json()
        const matching = (data.grants as Grant[]).filter(g => siteId ? !g.platform && g.siteId === siteId : g.platform)
        if (!signal.aborted) { setGrants(matching); setError(false) }
      } catch { if (!signal.aborted) setError(true) }
    }, 30000)
    return () => poll.stop()
  }, [siteId, busy, revision])
  const active = grants?.filter(g => !g.revoked && g.expiresAt > Date.now()) ?? []
  const expired = grants?.some(g => !g.revoked && g.expiresAt <= Date.now())
  async function disconnect() {
    setBusy(true)
    try {
      for (const grant of active) {
        const response = await fetch(endpoint, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({action:'revoke',grantId:grant.id})})
        if (!response.ok) throw Error()
      }
      setGrants(null)
    } catch { setError(true) }
    finally { setBusy(false) }
  }
  const status = error ? (es?'Estado no disponible':'Status unavailable') : grants === null ? (es?'Verificando…':'Checking…') : active.length ? (es?'Conectado':'Connected') : expired ? (es?'Expirada':'Expired') : (es?'Desconectado':'Disconnected')
  const authorization = new URLSearchParams(location.search).get('authorize')
  if (authorization) return <PortalAuthorization key={authorization} id={authorization} siteId={siteId} es={es}/>
  return <PortalPanel className="ca-panel ca-chatgpt-panel">
    <h2>ChatGPT · WebFactory PR</h2>
    <p role="status">{status}</p>
    {error ? <button className="btn secondary" onClick={()=>setRevision(v=>v+1)}>{es?'Reintentar':'Retry'}</button>
      : active.length ? <button className="btn secondary" disabled={busy} onClick={()=>void disconnect()}>{es?'Desconectar':'Disconnect'}</button>
      : grants && <a className="btn secondary" href="https://chatgpt.com/#settings/Connectors" target="_blank" rel="noopener noreferrer">{expired ? (es?'Reconectar':'Reconnect') : (es?'Conectar':'Connect')}</a>}
  </PortalPanel>
}
