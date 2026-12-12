const DAY=86400000;
export const audienceDay=ms=>new Date(ms-4*3600000).toISOString().slice(0,10);
export function audienceWeek(now,previous=false){
 const day=audienceDay(now),midnight=Date.parse(day+'T04:00:00Z');
 const start=midnight-(new Date(day).getUTCDay()+(previous?7:0))*DAY;
 return Array.from({length:7},(_,i)=>audienceDay(start+i*DAY));
}
export const validVisit=id=>typeof id==='string'&&/^\d{4}-\d{2}-\d{2}\.[a-f0-9-]{36}$/.test(id);
const prefix=id=>id+'/marketplace-audience/';
export const visitKey=(site,id)=>prefix(site)+id.slice(0,10)+'/visit-'+id.slice(11);
export async function linkedVisit(db,site,id){
 if(!validVisit(id))return null;
 const v=await db.get(visitKey(site,id),{type:'json'});
 return v&&Date.now()-v.at<30*60000?v:null;
}
export async function ensureStart(db,site,at){
 const key=prefix(site)+'start',start=await db.get(key,{type:'json'});
 if(start)return start;
 await db.setJSON(key,at,{onlyIfNew:true});
 return await db.get(key,{type:'json'})||at;
}
export async function chatStart(db,site,id,visit,now){
 const origin=await linkedVisit(db,site,visit);
 await ensureStart(db,site,now);
 await db.setJSON(prefix(site)+audienceDay(now)+'/chat-'+id,{kind:'chats',promotion:origin?.promotion||''},{onlyIfNew:true});
}
async function* records(store,prefix){
 for await(const page of store.list({prefix,paginate:true})){
  for(let i=0;i<page.blobs.length;i+=12){
   const rows=await Promise.all(page.blobs.slice(i,i+12).map(b=>store.get(b.key,{type:'json'})));
   for(const row of rows)if(row)yield row;
  }
 }
}
const metrics=()=>({visits:0,chats:0,calls:0,whatsapp:0,directions:0,starts:0,bookings:0,orders:0,gained:0,lost:0,likes:0,saved:0});
export async function audienceReport(db,profiles,site,previous=false,now=Date.now(),detail=true){
 const days=audienceWeek(now,previous),daily=Object.fromEntries(days.map(day=>[day,metrics()]));
 const totals=metrics(),promotions=new Map(),locations=new Map(),sources={feed:0,search:0,promotion:0,profile:0};
 let followers=0,favorites=0;
 const previousStart=audienceDay(Date.parse(days[0]+'T04:00:00Z')-7*DAY),prior={gained:0,lost:0};
 const group=(map,key)=>{if(!map.has(key))map.set(key,metrics());return map.get(key)};
 const ids=new Map();
 if(detail)for await(const offer of records(db,'marketplace/organic/'+encodeURIComponent(site.siteId)+'/')){
  if(offer.siteId===site.siteId)ids.set('p-'+encodeURIComponent(site.slug+'/'+offer.itemId),offer.title);
 }
 if(detail)for await(const ad of records(db,'marketplace-ads/'))if(ad.siteId===site.siteId&&ad.kind!=='external')ids.set(ad.promotion?'p-'+encodeURIComponent(site.slug+'/'+ad.promotion):'p-'+ad.id,ad.title);
 for(const id of ids.keys())group(promotions,id);
 const count=(day,kind,promotion,location,amount=1)=>{
  if(!daily[day])return;
  daily[day][kind]+=amount;totals[kind]+=amount;
  if(ids.has(promotion))group(promotions,promotion)[kind]++;
  if(location)group(locations,location)[kind]++;
 };
 let since=await ensureStart(db,site.siteId,now);
 for(const day of days){
  for await(const e of records(db,prefix(site.siteId)+day+'/')){
   if(e.kind==='checkout'){
    const row=await db.get(site.siteId+'/transactions/'+e.transactionId+'.json',{type:'json'});
    if(row?.siteId===site.siteId&&row.marketplaceOrigin&&row.channel==='storefront'&&['confirmed','completed','fulfilled'].includes(row.status)){
     count(day,row.kind==='booking'?'bookings':'orders',row.marketplaceOrigin.promotion,row.locationName);
    }
   }
   if(Object.hasOwn(totals,e.kind))count(day,e.kind,e.promotion,e.location);
   if(e.kind==='visits'&&Object.hasOwn(sources,e.source))sources[e.source]++;
  }
 }
 if(detail) for await(const p of records(profiles,'marketplace/consumers/')){
  if(p.status!=='active')continue;
  if(p.following?.includes(site.slug))followers++;
  if(p.favorites?.includes(site.slug))favorites++;
  for(const [field,kind] of [['likedPromotions','likes'],['savedPromotions','saved']])
   for(const id of p[field]||[])if(ids.has(id))group(promotions,id)[kind]++;
  for(const change of p.audienceFollows||[])if(change.site===site.siteId){if(change.day>=previousStart&&change.day<days[0])prior[change.saved?'gained':'lost']+=change.count;since=Math.min(since,Date.parse(change.day+'T04:00:00Z'));count(change.day,change.saved?'gained':'lost',null,null,change.count)}
 }
 const grouped=(map,names)=>Array.from(map,([id,values])=>({id,label:names?.get(id)||id,...values}));
 return {since,days,prior,daily,totals,followers,favorites,sources,promotions:grouped(promotions,ids),locations:grouped(locations)};
}
