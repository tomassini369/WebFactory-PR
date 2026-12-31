export type ChatFile={kind:'photo'|'file'|'voice';name:string;type:string;size:number;width?:number;height?:number;seconds?:number;wave?:string}
export type Attachment={id:string;name:string;body:Blob;photo:boolean;url?:string;text?:string;voice?:{seconds:number;wave:string}}
export const FILE_BYTES=4*1024*1024,MAX_FILES=10
export const documentTypes='.pdf,.docx,.xlsx,.pptx,.txt,.csv'
const documents=/\.(pdf|docx|xlsx|pptx|txt|csv)$/i
/** Shrinks the photo here, so a phone picture fits and uploads quickly. Safari also opens HEIC this way. */
async function photo(file:File):Promise<Blob>{
 const url=URL.createObjectURL(file)
 try{
  const image=new Image()
  image.src=url
  await image.decode()
  const scale=Math.min(1,2048/Math.max(image.naturalWidth,image.naturalHeight)),canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale))
  const context=canvas.getContext('2d')
  if(!context)throw Error('canvas')
  context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height)
  for(const quality of [.86,.7,.5]){
   const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',quality))
   if(blob&&blob.size<=FILE_BYTES)return blob
  }
  throw Error('size')
 }finally{URL.revokeObjectURL(url)}
}
/** Returns the attachment, or why it cannot be one. */
export async function attach(file:File):Promise<Attachment|'type'|'size'>{
 const id=crypto.randomUUID()
 if(documents.test(file.name))return file.size>FILE_BYTES?'size':{id,name:file.name,body:file,photo:false}
 try{const body=await photo(file);return {id,name:file.name||'foto.jpg',body,photo:true,url:URL.createObjectURL(body)}}catch{return 'type'}
}
export const fileSize=(bytes:number,es:boolean)=>new Intl.NumberFormat(es?'es-PR':'en-US',{maximumFractionDigits:1}).format(bytes<1048576?Math.max(1,Math.round(bytes/1024)):bytes/1048576)+(bytes<1048576?' KB':' MB')
export async function uploadChatFile(params:Record<string,string>,item:Attachment){
 const response=await fetch('/.netlify/functions/marketplace-chat-file?'+new URLSearchParams({...params,messageId:item.id,name:item.name,...(item.voice?{seconds:String(item.voice.seconds),wave:item.voice.wave}:{})}),{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:item.body})
 if(!response.ok)throw Object.assign(Error('Upload failed'),{status:response.status})
}
export const chatFileUrl=(params:Record<string,string>,message:{id:string;sender:string},download=false)=>
 '/.netlify/functions/marketplace-chat-file?'+new URLSearchParams({...params,sender:message.sender,messageId:message.id,...(download?{download:'1'}:{})})
