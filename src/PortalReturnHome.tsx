import ReturnToPage from './ReturnToPage'
export default function PortalReturnHome({lang}:{lang:'es'|'en'}) {
 return <ReturnToPage lang={lang} href="/" className="portal-return-home" iconOnly destination={lang==='es'?'Volver a WebFactory PR':'Return to WebFactory PR'}/>
}
