import {ArrowLeft} from 'lucide-react'
import {consumerSection} from './consumer-navigation'
import './consumer-return.css'

export default function ConsumerReturn({lang,always=false}:{lang:'es'|'en';always?:boolean}){
 const section=consumerSection(new URL(window.location.href))
 if(!section&&!always)return null
 return <a className="wf-consumer-return" href={'/cuenta#'+(section||'inicio')}><ArrowLeft size={18} aria-hidden="true"/>{lang==='es'?'Volver a mi perfil':'Back to my profile'}</a>
}
