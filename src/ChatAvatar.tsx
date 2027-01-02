import {useState} from 'react'
/** The photo of a person or the logo of a business. The initial stays when there is none or it does not load. */
export default function ChatAvatar({name,image,logo}:{name:string;image?:string;logo:boolean}){
 const [broken,setBroken]=useState('')
 const shown=image&&image!==broken?image:''
 return <span className="wf-chat-avatar" data-logo={shown&&logo?true:undefined} aria-hidden="true">{shown?<img src={shown} alt="" loading="lazy" decoding="async" onError={()=>setBroken(shown)}/>:Array.from(name)[0]}</span>
}
