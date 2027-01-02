import sharp from 'sharp';
import {fail} from './marketplace-chat-thread.mjs';

// Functions receive and return at most 6 MB, base64 included.
export const CHAT_FILE_BYTES=4*1024*1024;
export const CHAT_FILE_LIMIT=200;

const office='application/vnd.openxmlformats-officedocument.';
const documents={
 pdf:'application/pdf',txt:'text/plain',csv:'text/csv',
 docx:office+'wordprocessingml.document',xlsx:office+'spreadsheetml.sheet',pptx:office+'presentationml.presentation'
};
/** A name safe to show and to save: no paths, control or direction-changing characters. */
export function chatFileName(value){
 const name=String(value||'').normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,'').split(/[\\/]/).pop().replace(/["<>:|?*]/g,'').trim();
 if(!name||/^\.+$/.test(name))return 'archivo';
 const dot=name.lastIndexOf('.'),end=dot>0?name.slice(dot).slice(0,10):'';
 return Array.from(dot>0?name.slice(0,dot):name).slice(0,100).join('')+end;
}
function matches(extension,bytes){
 if(extension==='pdf')return bytes.subarray(0,1024).includes('%PDF-');
 if(extension==='txt'||extension==='csv')return !bytes.includes(0);
 // Office files are ZIP packages that name their own kind near the start.
 return bytes.readUInt32BE(0)===0x504b0304&&!bytes.includes('vbaProject.bin')&&bytes.includes({docx:'word/',xlsx:'xl/',pptx:'ppt/'}[extension]);
}
export const VOICE_SECONDS=120;
/** A recording made in the chat. The type comes from the content; the length and the bars are only drawn. */
export function prepareVoice(bytes,{seconds,wave}){
 const length=Number(seconds);
 if(!Number.isInteger(length)||length<1||length>VOICE_SECONDS||!/^\d{40}$/.test(wave||''))throw fail('Invalid voice message.');
 const mp4=bytes.length>32&&bytes.toString('latin1',4,8)==='ftyp'&&bytes.includes('soun');
 const webm=bytes.length>32&&bytes.readUInt32BE(0)===0x1a45dfa3&&bytes.includes('A_OPUS')&&!bytes.includes('V_VP');
 if(!mp4&&!webm)throw fail('The recording cannot be used.',415);
 return {bytes,meta:{kind:'voice',name:mp4?'voz.m4a':'voz.webm',type:mp4?'audio/mp4':'audio/webm',size:bytes.length,seconds:length,wave}};
}
/** Trusts the content, never the declared type. Photos are redrawn, which drops location data. */
export async function prepareChatFile(bytes,original){
 if(bytes.length<8)throw fail('Empty file.');
 const name=chatFileName(original),extension=name.split('.').pop().toLowerCase();
 if(Object.hasOwn(documents,extension)){
  if(!matches(extension,bytes))throw fail('The file does not match its type.',415);
  return {bytes,meta:{kind:'file',name,type:documents[extension],size:bytes.length}};
 }
 let result;
 try{
  const image=sharp(bytes,{limitInputPixels:50000000,animated:false}),{format}=await image.metadata();
  if(!['jpeg','png','webp'].includes(format))throw Error('format');
  result=await image.rotate().resize({width:2048,height:2048,fit:'inside',withoutEnlargement:true}).flatten({background:'#ffffff'}).jpeg({quality:82,mozjpeg:true}).toBuffer({resolveWithObject:true});
 }catch{throw fail('Use a photo, PDF, Word, Excel, PowerPoint or text file.',415);}
 return {bytes:result.data,meta:{kind:'photo',name:name.replace(/\.[^.]*$/,'')+'.jpg',type:'image/jpeg',size:result.data.length,width:result.info.width,height:result.info.height}};
}
