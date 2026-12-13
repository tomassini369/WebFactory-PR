import {useState, type FormEvent} from 'react'
import {login} from './portal-auth'

export default function DirectoryReviewLogin({es,onLogin}:{es:boolean;onLogin:()=>Promise<void>}) {
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState(false)
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields=new FormData(event.currentTarget)
    setBusy(true)
    setError(false)
    try {
      await login(String(fields.get('email')),String(fields.get('password')))
      await onLogin()
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return <details><summary>{es?'Acceso de demostración':'Demo sign-in'}</summary>
    <form onSubmit={submit}>
      <label>{es?'Correo':'Email'}<input required name="email" type="email" autoComplete="username"/></label>
      <label>{es?'Contraseña':'Password'}<input required name="password" type="password" autoComplete="current-password"/></label>
      <button className="btn" disabled={busy}>{es?'Entrar':'Sign in'}</button>
      {error&&<p role="alert">{es?'Verifica los datos de la cuenta de demostración.':'Check your demo account credentials.'}</p>}
    </form>
  </details>
}
