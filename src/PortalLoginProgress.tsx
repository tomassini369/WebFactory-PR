import ButtonLoader from './ButtonLoader'

export default function PortalLoginProgress({label}:{label:string}) {
  return <span className="portal-login-progress" role="status" aria-live="polite"><ButtonLoader/><span>{label}</span></span>
}
