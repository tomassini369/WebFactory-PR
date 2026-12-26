import {factoryPhotosEnabled,inferenceEstimate} from './factory-usage.mjs'
import {readFactoryEvents, provisionalFactoryReply} from '../../shared/factory-stream.mjs'

// No draft mutation or storage here. Only a completed, sanitized proposal can
// become authoritative. Canceling the downstream stream aborts the upstream call.
export function streamFactoryProposal(events,{abort,finish,requiredLanguage}){
  const encoder=new TextEncoder()
  let cancelled=false
  return new Response(new ReadableStream({
    async start(controller){
      const send=value=>{if(!cancelled)controller.enqueue(encoder.encode('data: '+JSON.stringify(value)+'\n\n'))}
      let usage={}
      let raw='',last='',stopped=false,reason='',model=''
      try{
        for await(const event of (events instanceof Response ? readFactoryEvents(events.body) : events)){
          if(cancelled)return
          if(event.type==='error')throw Error('Provider stream failed')
          if(event.type==='message_start'){model=event.message?.model||'';usage=event.message?.usage||{}}
          if(event.type==='message_delta'&&event.usage)usage={...usage,...event.usage}
          if(event.type==='message_delta'&&event.delta?.stop_reason)reason=event.delta.stop_reason
          if(event.type==='content_block_start'&&event.content_block?.type==='text')raw+=event.content_block.text||''
          if(event.type==='content_block_delta'&&event.delta?.type==='text_delta')raw+=event.delta.text||''
          if(raw.length>350000)throw Error('Provider response too large')
          if(event.type==='message_stop'){stopped=true;break}
          const partial=provisionalFactoryReply(raw)
          if(partial?.text&&(!requiredLanguage||partial.language===requiredLanguage)&&partial.text!==last){last=partial.text;send({type:'reply',...partial})}
        }
        if(!stopped||!['end_turn','stop_sequence'].includes(reason))throw Error('Incomplete provider response')
        const proposal=await finish(raw)
        if(cancelled)return
        const estimate=factoryPhotosEnabled()&&inferenceEstimate(model,usage)
        if(estimate)console.info('Factory AI usage',estimate)
        send({type:'complete',proposal,model})
      }catch{send({type:'error',code:'FACTORY_FAILED'})}
      finally{if(!cancelled)controller.close();abort.abort()}
    },
    cancel(){cancelled=true;abort.abort()}
  }),{headers:{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no'}})
}

