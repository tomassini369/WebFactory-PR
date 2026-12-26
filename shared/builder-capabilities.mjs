// Keep the existing public contract; template metadata now comes from the code-owned resource registry.
export {TEMPLATE_CATALOG,FACTORY_FEATURES,FACTORY_SECTIONS,FACTORY_LAYOUTS,FACTORY_STYLES} from "./template-library.mjs";
export const FACTORY_DEPOSIT_PERCENTS=Object.freeze([10,20,25,30,50]);

import {siteCanPublishMusic,musicTrackLimit} from "./site-music.mjs";
export function sanitizeDraftMusic(input,draftId,site){
 const text=(value,max)=>typeof value==="string"?value.trim().slice(0,max):"";
 const scoped=value=>{const key=text(value,700);return key.startsWith(`drafts/${draftId}/`)?key:""};
 const source=Array.isArray(input?.tracks)?input.tracks:[];
 if(source.length>musicTrackLimit)throw new Error("Too many music tracks.");
 const tracks=source.map(row=>({id:text(row?.id,80),title:text(row?.title,120),audioAssetKey:scoped(row?.audioAssetKey),coverAssetKey:scoped(row?.coverAssetKey)}));
 if(tracks.some((row,index)=>!(/^[a-zA-Z0-9_-]{1,80}$/.test(row.id)&&row.title&&row.audioAssetKey)||(source[index].coverAssetKey&&!row.coverAssetKey)))throw new Error("Invalid music asset.");
 if(tracks.length&&!siteCanPublishMusic(site))throw new Error("Music is available for compatible Artist and DJ sites only.");
 if(new Set(tracks.map(row=>row.id)).size!==tracks.length||new Set(tracks.map(row=>row.audioAssetKey)).size!==tracks.length)throw new Error("Duplicate tracks.");
 return {tracks,autoplay:input?.autoplay===true,welcomeId:tracks.some(row=>row.id===input?.welcomeId)?input.welcomeId:tracks[0]?.id||""};
}

// Match the existing Builder's review requirements; recommendations are not
// publication blockers. No business facts are guessed from template samples.
export function factoryDraftReadiness(current={}){
 const b=current.business||{}, f=current.features||{}, p=current.policies||b.policies||{}, methods=current.payments?.methods||{};
 const exists=value=>typeof value==='string'&&Boolean(value.trim());
 const required=[],recommendations=[];
 if(!exists(b.name||b.nameEn||b.nameEs))required.push('business_name');
 if(!exists(b.contactName))required.push('owner_name');
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email||''))required.push('valid_email');
 if(!exists(b.slug))required.push('website_slug');
 if(!Object.values(methods).some(value=>value===true))required.push('payment_method');
 const commerce=f.cart!==false||f.bookings===true;
 if((commerce||f.form)&&!exists(p.privacy))required.push('privacy_notice');
 if(commerce&&!exists(p.terms))required.push('purchase_service_terms');
 if(commerce&&!exists(p.refund))required.push('return_cancellation_deposit_policy');
 if(f.bookings){
  const services=(Array.isArray(current.catalog)?current.catalog:[]).filter(item=>item?.requiresAppointment===true);
  const team=Array.isArray(current.team)?current.team:[];
  if(services.some(service=>!team.some(member=>Array.isArray(member.serviceIds)&&member.serviceIds.includes(service.id))))required.push('assign_bookable_services');
  if(!services.length)recommendations.push('confirm_bookable_services_or_disable_booking');
  if(!Object.values(current.hours||{}).some(day=>day?.enabled===true))recommendations.push('confirm_business_hours');
 }
 return {required,recommendations};
}

