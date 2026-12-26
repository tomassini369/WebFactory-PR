import {crc32,deflateRawSync} from 'node:zlib';
// Independent minimal ZIP fixture writer. All bytes are synthetic.
export function zip(entries){
 const locals=[],centrals=[];let offset=0;
 for(const entry of entries){
  const {path,body='',method=8,flags=0x800,attributes=0x81a40000,descriptor=false}=entry;
  const name=Buffer.from(path),raw=Buffer.from(body),data=method===8?deflateRawSync(raw):raw,crc=crc32(raw);
  const local=Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(flags|(descriptor?8:0),6);local.writeUInt16LE(method,8);
  local.writeUInt32LE(descriptor?0:crc,14);local.writeUInt32LE(descriptor?0:data.length,18);local.writeUInt32LE(descriptor?0:raw.length,22);local.writeUInt16LE(name.length,26);
  const dd=Buffer.alloc(descriptor?16:0);
  if(descriptor){dd.writeUInt32LE(0x08074b50);dd.writeUInt32LE(crc,4);dd.writeUInt32LE(data.length,8);dd.writeUInt32LE(raw.length,12)}
  const central=Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50);central.writeUInt16LE(0x314,4);central.writeUInt16LE(20,6);central.writeUInt16LE(flags|(descriptor?8:0),8);central.writeUInt16LE(method,10);
  central.writeUInt32LE(crc,16);central.writeUInt32LE(data.length,20);central.writeUInt32LE(raw.length,24);central.writeUInt16LE(name.length,28);central.writeUInt32LE(attributes>>>0,38);central.writeUInt32LE(offset,42);
  locals.push(local,name,data,dd);centrals.push(central,name);
  offset+=local.length+name.length+data.length+dd.length;
 }
 const central=Buffer.concat(centrals),end=Buffer.alloc(22);
 end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(central.length,12);end.writeUInt32LE(offset,16);
 return Buffer.concat([...locals,central,end]);
}
export function storage(){
 const rows=new Map();let sequence=0;
 return {rows,store:{
  async getWithMetadata(key,{type}){const v=rows.get(key);if(!v)return null;return {etag:v.etag,metadata:structuredClone(v.metadata),data:type==='arrayBuffer'?Uint8Array.from(v.data).buffer:structuredClone(v.data)}},
  async getMetadata(key){const v=rows.get(key);return v?{etag:v.etag,metadata:structuredClone(v.metadata)}:null},
  async setJSON(key,data,opts){return this.set(key,structuredClone(data),opts)},
  async set(key,data,opts={}){const existing=rows.get(key);if(opts.onlyIfNew&&existing||opts.onlyIfMatch&&existing?.etag!==opts.onlyIfMatch)return {modified:false};rows.set(key,{etag:String(++sequence),data:data instanceof ArrayBuffer?Buffer.from(data):data,metadata:opts.metadata});return {modified:true}},
  async delete(key){rows.delete(key)},
  async *list({prefix}){yield {blobs:[...rows.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))}}
 }};
}
