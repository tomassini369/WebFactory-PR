export function factoryPhotosEnabled(context=globalThis.Netlify?.context?.deploy?.context){
 return context==='production'||context==='deploy-preview'
}

// Usage estimate only. Source: Netlify pricing for AI features and standard
// provider rates (USD per million tokens, Dec 2026). Never infer missing usage.
export function inferenceEstimate(model,usage){
 if(!usage)return null
 const valid=n=>Number.isSafeInteger(n)&&n>=0
 const input=usage.input_tokens,output=usage.output_tokens
 if(!valid(input)||!valid(output)||usage.cache_creation_input_tokens||usage.cache_read_input_tokens)return null
 let microUSD
 if(model==='gpt-image-2.6-flare'){
  const {image_tokens:photos,text_tokens:text,cached_tokens:cached}=usage.input_tokens_details||{}
  if(!valid(photos)||!valid(text)||photos+text!==input||cached||usage.output_tokens_details?.text_tokens)return null
  microUSD=photos*8+text*5+output*30
 }else if(model==='claude-sonnet-5'||/^claude-sonnet-5-\d{8}$/.test(model)){
  microUSD=input*2+output*10
 }else return null
 return {tokens:input+output,credits:Number((microUSD*180/1e6).toFixed(3))}
}
