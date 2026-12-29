const slots=['plate','stick','pizza','sushi','burger']
export function motionKeys(value,draftId){
 if(value==null)return null
 const invalid=()=>{throw Object.assign(Error('Invalid restaurant cover image.'),{status:400})}
 if(typeof value!=='object'||Array.isArray(value))invalid()
 const keys={}
 for(const [slot,key] of Object.entries(value)){
  if(!slots.includes(slot)||typeof key!=='string'||!key||key.length>700||/[\\%?#]/.test(key)||key.split('/').some(part=>!part||part==='.'||part==='..'))invalid()
  if(draftId&&!key.startsWith('drafts/'+draftId+'/'))invalid()
  keys[slot]=key
 }
 return keys
}
