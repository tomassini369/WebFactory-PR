import crypto from 'node:crypto'
import {cleanMp3} from './chatgpt-audio.mjs'
import {musicFileLimit} from '../../shared/site-music.mjs'
const imageTypes=new Set(['image/png','image/jpeg','image/webp','image/heic','image/heif'])
const invalid=(message,status=400)=>Object.assign(new Error(message),{status})
function matchesImage(bytes,type){
 if(type==='image/png')return bytes.length>=8&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
 if(type==='image/jpeg')return bytes.length>=4&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255
 if(type==='image/webp')return bytes.length>=12&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'
 // ISO BMFF brands used by the existing HEIC/HEIF upload types.
 if(type==='image/heic'||type==='image/heif'){
  if(bytes.length<16||bytes.toString('ascii',4,8)!=='ftyp')return false
  const end=Math.min(bytes.readUInt32BE(0),bytes.length,256)
  for(let i=8;i+4<=end;i+=4)if(i!==12&&['heic','heix','hevc','hevx','heim','heis','hevm','hevs','mif1','msf1','heif'].includes(bytes.toString('ascii',i,i+4)))return true
 }
 return false
}
export async function prepareBuilderMedia(file){
 if(!(file instanceof File))throw invalid('Missing file.')
 const audio=file.type==='audio/mpeg'
 if(!audio&&!imageTypes.has(file.type))throw invalid('Unsupported media type.')
 const limit=audio?musicFileLimit:8*1024*1024
 if(file.size>limit)throw invalid(audio?'MP3 exceeds 4 MB limit.':'Image exceeds 8 MB limit.',413)
 const bytes=Buffer.from(await file.arrayBuffer())
 if(audio)return cleanMp3(bytes)
 if(!matchesImage(bytes,file.type))throw invalid('Image content does not match its file type.')
 return bytes
}

// Only called during the owner's final submission. The draft scope is repeated
// here instead of relying solely on the request sanitizer.
export async function copyBuilderDraftAsset({draftStore,assetStore,assetKey,draftId,siteId,label,audio=false}){
 if(!assetKey)return ''
 if(!assetKey.startsWith(`drafts/${draftId}/`))throw invalid('Invalid draft asset scope.')
 const [source,metadata]=await Promise.all([draftStore.get(assetKey,{type:'arrayBuffer'}),draftStore.getMetadata(assetKey)])
 if(!source)throw invalid('A staged file expired. Please upload it again.')
 const contentType=metadata?.metadata?.contentType
 if(audio?contentType!=='audio/mpeg':!imageTypes.has(contentType))throw invalid('Unexpected staged asset type.')
 const bytes=Buffer.from(source)
 // Legacy uploads are checked again before they become public.
 const validated=audio?cleanMp3(bytes):bytes
 if(!audio&&!matchesImage(validated,contentType))throw invalid('Invalid staged image content.')
 const destination=audio?`sites/${siteId}/music/${crypto.randomUUID()}.mp3`:`sites/${siteId}/${label}-${crypto.randomUUID()}`
 await assetStore.set(destination,validated,{metadata:{...metadata.metadata,size:validated.length}})
 return destination
}
