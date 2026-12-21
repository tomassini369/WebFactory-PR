// Shared, incremental SSE reader. Bound each event and decode split UTF-8 safely.
export async function* readFactoryEvents(body,{maxEvent=500000}={}){
  if(!body)throw Error('Missing response stream')
  const reader=body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true})
  let buffer='',data=[],size=0,complete=false
  function line(value){
    if(value.endsWith('\r'))value=value.slice(0,-1)
    if(value===''){
      if(!data.length)return undefined
      const event=JSON.parse(data.join('\n'));data=[];size=0;return event
    }
    if(value.startsWith('data:')){
      const part=value.slice(5).replace(/^ /,'');size+=part.length
      if(size>maxEvent)throw Error('Response event too large')
      data.push(part)
    }
  }
  try{
    for(;;){
      const {done,value}=await reader.read()
      buffer+=done?decoder.decode():decoder.decode(value,{stream:true})
      let i
      while((i=buffer.indexOf('\n'))>=0){
        const event=line(buffer.slice(0,i));buffer=buffer.slice(i+1)
        if(event!==undefined)yield event
      }
      if(buffer.length>maxEvent)throw Error('Response line too large')
      if(done){if(buffer||data.length)throw Error('Incomplete response event');complete=true;break}
    }
  }finally{if(!complete)await reader.cancel().catch(()=>{});reader.releaseLock()}
}

// The model is asked to put the language and reply first. Never expose JSON,
// reasoning, or configuration; only decode that top-level user-facing string.
export function provisionalFactoryReply(raw){
  const prefix=/^\s*(?:```(?:json)?\s*)?\{\s*"language"\s*:\s*"(es|en)"\s*,\s*"reply"\s*:\s*"/i.exec(raw)
  if(!prefix)return null
  const start=prefix[0].length
  let end=start
  while(end<raw.length&&end-start<18000){
    const c=raw[end]
    if(c==='"')break
    if(c==='\\'){
      if(end+1>=raw.length)break
      const escape=raw[end+1]
      if(escape==='u'){
        if(end+6>raw.length)break
        if(!/^[0-9a-f]{4}$/i.test(raw.slice(end+2,end+6)))return null
        end+=6
      }else{if(!'"/\\bfnrt'.includes(escape))return null;end+=2}
    }else{if(c.charCodeAt(0)<32)return null;end++}
  }
  try{
    const value=JSON.parse('"'+raw.slice(start,end)+'"').slice(0,3000).replace(/[\uD800-\uDBFF]$/,'')
    return {language:prefix[1].toLowerCase(),text:value}
  }catch{return null}
}

export async function readFactoryReply(response,onProgress=()=>{}){
  if(!response.ok){
    throw Error(response.status===503?'FACTORY_UNAVAILABLE':response.status===429?'FACTORY_LIMIT':'FACTORY_FAILED')
  }
  if(!response.headers.get('content-type')?.includes('text/event-stream')){
    const json=await response.json()
    if(!json?.ok||!json.proposal)throw Error('FACTORY_FAILED')
    return json.proposal
  }
  let result,finished=false
  for await(const event of readFactoryEvents(response.body)){
    if(finished)throw Error('FACTORY_FAILED')
    if(event?.type==='reply'){
      if(typeof event.text!=='string'||!['es','en'].includes(event.language)||event.text.length>3000)throw Error('FACTORY_FAILED')
      onProgress({text:event.text,language:event.language})
    }else if(event?.type==='complete'){
      if(!event.proposal||typeof event.proposal!=='object')throw Error('FACTORY_FAILED')
      result=event.proposal;finished=true
    }else if(event?.type==='error')throw Error(event.code==='FACTORY_LIMIT'?'FACTORY_LIMIT':'FACTORY_FAILED')
  }
  if(!finished)throw Error('FACTORY_FAILED')
  return result
}
