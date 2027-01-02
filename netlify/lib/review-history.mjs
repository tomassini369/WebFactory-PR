// Existing transactions predate the per-customer index. Resume from a durable
// cursor and only write lookup pointers, leaving commerce records untouched.
import {indexReviewExperience} from './review-experiences.mjs';
import {indexCustomerActivity} from './customer-activity-index.mjs';
async function keysAfter(store,prefix,after,limit){
  const keys=[];
  for await(const page of store.list({prefix,paginate:true})){
    for(const {key} of page.blobs||[])if(key>after)keys.push(key);
  }
  return keys.sort().slice(0,limit);
}
export const indexReviewHistory=(sites,commerce,events,options)=>indexHistory('review-history-v1',indexReviewExperience,sites,commerce,events,options);
export const indexActivityHistory=(sites,commerce,events,options)=>indexHistory('customer-activity-v1',indexCustomerActivity,sites,commerce,events,options);
async function indexHistory(name,index,sites,commerce,events,{limit=40,clock=Date.now}={}){
  const key='maintenance/'+name+'.json';
  const saved=await events.getWithMetadata(key,{type:'json'});
  const state={site:'',kind:'order',after:'',...saved?.data};
  if(state.done)return;
  const start=clock(),remaining=await keysAfter(sites,'sites/',state.site,1);
  if(!remaining.length)state.done=true;
  else{
    const siteKey=remaining[0],siteId=/^sites\/([\w-]+)\.json$/.exec(siteKey)?.[1];
    const keys=siteId?await keysAfter(commerce,siteId+'/'+state.kind+'s/',state.after,limit):[];
    for(const k of keys){
      const record=await commerce.get(k,{type:'json'});
      await index(commerce,k,record);
      state.after=k;
      if(clock()-start>6000)break;
    }
    if(keys.length<limit&&(!keys.length||state.after===keys.at(-1))){
      state.after='';
      if(state.kind==='booking'||!siteId){state.kind='order';state.site=siteKey}
      else state.kind='booking';
    }
  }
  await events.setJSON(key,state,saved?{onlyIfMatch:saved.etag}:{onlyIfNew:true});
}
