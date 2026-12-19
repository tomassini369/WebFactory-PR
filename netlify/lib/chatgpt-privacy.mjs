import { publicClientSite, clientCommerceStore, commerceKey } from './client-store.mjs';
import { renderTenantHtml } from './tenant-seo.mjs';
import { renderBookingEmail } from './booking-email-template.mjs';
import { bookingIcs } from './booking-calendar-export.mjs';
import { oauthError } from './chatgpt-oauth.mjs';

const normalize=value=>String(value||'').normalize('NFKD').replace(/\p{M}/gu,'').replace(/\s+/g,' ').trim().toLowerCase();

// Only return boolean findings. Do not send identity candidates, URLs, booking PINs or email HTML to the model.
export async function identityReview(site,user,transactionId){
  const owners=(site.members||[]).filter(member=>member.role==='owner');
  const names=[user.user_metadata?.full_name,user.user_metadata?.name,...owners.map(owner=>owner.name)]
    .map(normalize).filter(name=>name.length>=4);
  const addresses=[user.email,...owners.map(owner=>owner.email)].map(normalize).filter(Boolean);
  const sender=normalize(site.businessEmail?.connectedEmail);
  const inspect=value=>{
    const source=JSON.stringify(value);
    let decoded=source;
    try{decoded=decodeURIComponent(source);}catch{}
    const text=normalize(source+' '+decoded);
    return {
      ownerAddressMatch:addresses.some(email=>text.includes(email)),
      ownerNameMatch:names.length?names.some(name=>text.includes(name)):null,
      connectedSenderMatch:sender?text.includes(sender):null
    };
  };
  const result={
    publicData:inspect(publicClientSite(site)),
    metadata:inspect(renderTenantHtml('<html><head></head><body></body></html>',site)),
    privateNameAvailable:names.length>0,
    senderDiffersFromPublic:site.businessEmail?.connected?(!sender||sender!==normalize(site.business?.email)):null,
    organizerMayBeVisible:Boolean(site.googleCalendar?.connected),
    booking:null
  };
  if(transactionId){
    const row=await clientCommerceStore().get(commerceKey(site.siteId,'bookings',transactionId),{type:'json'});
    if(row?.siteId!==site.siteId||row.kind!=='booking'||row.transactionId!==transactionId||
        !Number.isFinite(Date.parse(row.start))||!Number.isFinite(Date.parse(row.end)))throw oauthError('Booking unavailable.',404);
    const ics=bookingIcs(site,row);
    result.booking={inviteRequested:row.customerCalendarInviteRequested===true,
      calendarAttachment:ics?inspect(ics):null,templates:{}};
    for(const language of ['en','es']){
      result.booking.templates[language]=inspect(['confirmed','rescheduled','cancelled','reminder'].map(change=>
        renderBookingEmail(site,{...row,language},{audience:'customer',change,hours:24})));
    }
  }
  return result;
}
