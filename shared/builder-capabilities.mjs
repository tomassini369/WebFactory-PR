export const TEMPLATE_CATALOG = {
  "brisa-cocina": { category: "Restaurant", name: "Brisa Cocina" },
  "northline-barber": { category: "Barber", name: "Northline Barber Studio" },
  "aura-beauty": { category: "Beauty", name: "Aura Beauty Lab" },
  "balance-wellness": { category: "Wellness", name: "Balance Wellness Room" },
  "luna-market": { category: "Retail", name: "Luna Market Boutique" },
  "summit-advisory": { category: "Professional Services", name: "Summit Advisory Group" },
  "isla-living": { category: "Real Estate", name: "Isla Living Realty" },
  "atelier-nueve": { category: "Other", name: "Atelier Nueve" },
  "aqua-shine-carwash": { category: "Car Wash", name: "Aqua Shine Car Wash" },
  "verde-vivo-landscaping": { category: "Landscaping", name: "Verde Vivo Landscaping" },
  "sonido-vivo-artist": { category: "Music Artist", name: "Sonido Vivo" },
  "motorlab-garage": { category: "Auto Repair", name: "MotorLab Garage" },
  "manos-de-confianza-care": { category: "Care Services", name: "Manos de Confianza" },
  "pour-house-bartending": { category: "Bartending", name: "Pour House Events" },
  "mesa-boricua-catering": { category: "Catering", name: "Mesa Boricua Catering" },
  "pulse-dj-services": { category: "DJ Services", name: "Pulse DJ Services" },
  "solid-build-construction": { category: "Construction", name: "Solid Build Construction" },
  "fresh-home-cleaning": { category: "House Cleaning", name: "Fresh Home Cleaning" },
  "sealpro-roofing": { category: "Roof Sealing", name: "SealPro Roofing" },
  "agua-clara-plumbing": { category: "Plumbing", name: "Agua Clara Plumbing" },
  "volt-pro-electric": { category: "Electrician", name: "Volt Pro Electric" },
  "precision-auto-body": { category: "Auto Body", name: "Precision Auto Body" },
  "bella-vita-salon": { category: "Cosmetology", name: "Bella Vita Salon" },
};
// Actual fields accepted by the current draft agent. Server checks remain authoritative.
export const FACTORY_FEATURES=Object.freeze(["products","services","cart","whatsapp","calls","social","form","maps","bookings","calendar"]);
export const FACTORY_SECTIONS=Object.freeze(["catalog","team","about","gallery","contact"]);
export const FACTORY_LAYOUTS=Object.freeze(["split","centered","editorial","showcase"]);
export const FACTORY_STYLES=Object.freeze(["Modern","Luxury","Minimal","Bold"]);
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
