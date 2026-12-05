export default function PortalLoginProgress({label}:{label:string}) {
  return <span className="portal-login-progress wf-dot-status" role="status" aria-live="polite"><span>{label}</span></span>
}
