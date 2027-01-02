import type {ReactNode} from 'react'
const links=/(?:https?:\/\/|www\.)[^\s<>]+/gi
function address(text:string){
 try{const url=new URL(/^www\./i.test(text)?'https://'+text:text);return /^https?:$/.test(url.protocol)&&url.hostname.includes('.')&&!url.username?url.href:null}catch{return null}
}
/** Up to three emojis alone are shown large, as phones do. */
export function onlyEmoji(text:string){
 if(text.length>60||!/^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|[0-9#*]\ufe0f?\u20e3|[\u200d\ufe0f\s]|[\u{e0020}-\u{e007f}])+$/u.test(text))return false
 return Array.from(new Intl.Segmenter().segment(text.replace(/\s/g,''))).length<=3
}
/** Plain text with its web addresses made tappable. Nothing is fetched from them. */
export default function ChatText({text}:{text:string}){
 const parts:ReactNode[]=[];let end=0
 for(const match of text.matchAll(links)){
  let shown=match[0].replace(/[.,;:!?'"»”’\]}]+$/,'')
  while(shown.endsWith(')')&&shown.split(')').length>shown.split('(').length)shown=shown.slice(0,-1)
  const href=address(shown)
  if(!href)continue
  parts.push(text.slice(end,match.index),<a key={match.index} href={href} target="_blank" rel="noopener noreferrer nofollow ugc">{shown}</a>)
  end=match.index+shown.length
 }
 return <>{parts}{text.slice(end)}</>
}
