import {skeletonHandoff} from './skeleton-handoff'
import AccountPassword from './AccountPassword'
import PortalReturnHome from './PortalReturnHome'
import {usePortalLanguage} from './portal-language'
import { useEffect, useState } from 'react'
import { handleAuthCallback, updateUser } from './portal-auth'
import './client-admin.css'
import { AdaptiveLogo, ThemeToggle } from './theme'

const copy={
  es:{
    eyebrow:'RECUPERACIÓN SEGURA',
    title:'Crea una contraseña nueva',
    text:'Elige una nueva contraseña para tu cuenta de WebFactory.',
    password:'Nueva contraseña',
    confirm:'Confirmar contraseña',
    save:'Guardar contraseña',
    saving:'Guardando…',
    success:'Contraseña actualizada correctamente.',
    admin:'Ir al Control Center',
    client:'Ir al portal de cliente',
    invalid:'El enlace de recuperación no es válido o ya expiró.',
    mismatch:'Las contraseñas no coinciden.',
    short:'Usa una contraseña de al menos 15 caracteres.',
    failure:'No se pudo restablecer la contraseña.'
  },
  en:{
    eyebrow:'SECURE RECOVERY',
    title:'Create a new password',
    text:'Choose a new password for your WebFactory account.',
    password:'New password',
    confirm:'Confirm password',
    save:'Save password',
    saving:'Saving…',
    success:'Password updated successfully.',
    admin:'Go to Control Center',
    client:'Go to client portal',
    invalid:'This recovery link is invalid or has expired.',
    mismatch:'Passwords do not match.',
    short:'Use a password with at least 15 characters.',
    failure:'The password could not be reset.'
  }
}

export default function PasswordRecoveryPage(){
  const [lang,setLang]=usePortalLanguage()
  const [hasRecoveryLink,setHasRecoveryLink]=useState(false)
  const [password,setPassword]=useState('')
  const [confirm,setConfirm]=useState('')
  const [busy,setBusy]=useState(false)
  const [ready,setReady]=useState(false)
  const [done,setDone]=useState(false)
  const [error,setError]=useState('')
  const t=copy[lang]

  useEffect(()=>{document.documentElement.lang=lang},[lang])
  useEffect(()=>{if(ready&&!hasRecoveryLink&&!done)setError(copy[lang].invalid)},[lang,ready,hasRecoveryLink,done])
  useEffect(()=>{(async()=>{try{
    const callback=await handleAuthCallback()
    if(callback?.type!=='recovery') throw new Error(t.invalid)
    setHasRecoveryLink(true)
  }catch{setError(copy.es.invalid)}finally{setReady(true)}})()},[])

  const save=async()=>{
    setError('')
    if(password.length<15)return setError(t.short)
    if(password!==confirm)return setError(t.mismatch)
    setBusy(true)
    try{
      await updateUser({password})
      setDone(true)
      history.replaceState(null,'','/password-recovery')
    }catch{setError(t.failure)}finally{setBusy(false)}
  }

  return <main translate="no" className="ca-page">
    <section className="ca-login">
      <div className="portal-language"><PortalReturnHome lang={lang}/><button className={lang==='en'?'active':''} onClick={()=>setLang('en')}>EN</button><button className={lang==='es'?'active':''} onClick={()=>setLang('es')}>ES</button><ThemeToggle/></div>
      <AdaptiveLogo alt="WebFactory PR"/>
      <small>{t.eyebrow}</small><h1>{t.title}</h1><p>{t.text}</p>
      {!ready&&<div ref={skeletonHandoff} data-skeleton="inline" role="status" aria-label={lang==='es'?'Cargando…':'Loading…'} className="wf-recovery-skeleton"/>}
      {ready&&!done&&hasRecoveryLink&&<><AccountPassword es={lang==='es'} label={t.password} name="password" fresh value={password} onChange={setPassword}/><AccountPassword es={lang==='es'} label={t.confirm} name="repeatPassword" fresh value={confirm} onChange={setConfirm}/><button onClick={save} disabled={busy}>{busy?t.saving:t.save}</button></>}
      {done&&<><div className="ca-success">{t.success}</div><div className="recovery-actions"><a className="ca-primary-link" href="/cuenta#mi-perfil">{lang==='es'?'Mi perfil':'My profile'}</a><a className="ca-primary-link" href="/webfactory-admin">{t.admin}</a><a className="ca-primary-link secondary" href="/client-admin">{t.client}</a></div></>}
      {error&&<div className="ca-error">{error}</div>}
    </section>
  </main>
}
