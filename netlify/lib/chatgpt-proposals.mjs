import {resolveRecipeRedesign} from './approved-template-resources.mjs';
import {isDeepStrictEqual} from 'node:util';
import {checkRestore} from './chatgpt-design-history.mjs';
import {applyMoves,checkBookingLink,previewAbsence} from './chatgpt-agenda.mjs';
import {executableOperations,proposalSnapshot,proposalDigest} from './chatgpt-execution.mjs';
import crypto from 'node:crypto';
import {bookingVersion,changePrivateBooking} from './booking-management.mjs';
import {clientOAuthStore,clientCommerceStore,getClientSite,patchClientSite,publicClientSite} from './client-store.mjs';
import {authorizeGrant,parseOperation,operationCapability,redesignSite,safeOutput} from './chatgpt-operations.mjs';
import {key,oauthError,hash,getGrant} from './chatgpt-oauth.mjs';
import {withAuthorizedAction} from './internal-action-auth.mjs';
const handlers={
 'client-kiosk':()=>import('../functions/client-kiosk.mjs'),
 'client-pos-settings':()=>import('../functions/client-pos-settings.mjs'),
 'marketplace-promotions':()=>import('../functions/marketplace-promotions.mjs'),
 'marketplace-ads':()=>import('../functions/marketplace-ads.mjs'),
 'marketplace-messages':()=>import('../functions/marketplace-messages.mjs'),
 'marketplace-reviews':()=>import('../functions/marketplace-reviews.mjs'),
 'client-admin':()=>import('../functions/client-admin.mjs'),
 'client-commerce-admin':()=>import('../functions/client-commerce-admin.mjs'),
 'client-v3-admin':()=>import('../functions/client-v3-admin.mjs'),
 'client-member-access':()=>import('../functions/client-member-access.mjs'),
 'client-integration-management':()=>import('../functions/client-integration-management.mjs'),
 'client-pos-sale-idempotent':()=>import('../functions/client-pos-sale-idempotent.mjs'),
 'create-client-checkout':()=>import('../functions/create-client-checkout.mjs'),
 'cancel-subscription-renewal':()=>import('../functions/cancel-subscription-renewal.mjs'),
 'client-business-accounting':()=>import('../functions/client-business-accounting.mjs'),
 'create-trial-invite':()=>import('../functions/create-trial-invite.mjs'),
 'create-complimentary-invite':()=>import('../functions/create-complimentary-invite.mjs'),
 'manage-complimentary-access':()=>import('../functions/manage-complimentary-access.mjs'),
 'client-delete-account':()=>import('../functions/client-delete-account.mjs'),
 'admin-delete-client-site':()=>import('../functions/admin-delete-client-site.mjs'),
};
export function proposalKey(id){if(!/^[a-f0-9-]{36}$/.test(id||''))throw oauthError('Invalid proposal.');return key('proposals',id);}
function chatConfirmation(op,operation,input,site,snapshot){
 const removesItems=Boolean(snapshot?.requiresAdditionalConfirmation);
 const accountingSensitive=op.confirmation==='accounting'&&['approve','payment','void'].includes(input?.entry?.type);
 if(op.confirmation==='delete'){
  const label=String(site?.business?.name||'BUSINESS').replace(/\s+/g,' ').trim().toUpperCase().slice(0,80);
  return {requiresChatConfirmation:true,requiredConfirmation:op.platform?`DELETE ${label}`:'DELETE BUSINESS'};
 }
 if(removesItems)return {requiresChatConfirmation:true,requiredConfirmation:'CONFIRM DELETION'};
 if(op.confirmation==='sensitive'||accountingSensitive||operation==='redesign'&&input.recipeRef!==undefined)return {requiresChatConfirmation:true,requiredConfirmation:'CONFIRM SENSITIVE ACTION'};
 return {requiresChatConfirmation:false,requiredConfirmation:'CONFIRM'};
}
async function checkCampaign(siteId,operation,input){
 const {adKey,campaignState,discardablePlacement,activePlacement}=await import('./marketplace-ads.mjs');
 const row=await clientCommerceStore().get(adKey(input.id),{type:'json'});
 if(row?.siteId!==siteId || row.id!==input.id || row.kind==='external' || row.revision!==input.campaignRevision ||
    (operation==='pause_ad' ? !activePlacement(row) : campaignState(row)!=='draft'||!discardablePlacement(row)))
   throw oauthError('Refresh the campaign before changing it.',409);
}
export async function prepareProposal(grant,user,{operation,siteId,input,requestId},origin){
 if(!grant.scopes.includes('webfactory.propose')&&!grant.scopes.includes('webfactory.execute'))throw oauthError('This connection is read-only.',403);
 if(!/^[a-f0-9-]{36}$/.test(requestId||''))throw oauthError('A UUID requestId is required for safe retries.');
 const {op,input:parsed}=parseOperation(operation,input),target=grant.platform?siteId:grant.siteId;
 if(op.merchantOnly&&grant.platform)throw oauthError('Owner connection required.',403);
 if(!grant.platform&&siteId&&siteId!==target)throw oauthError('Cross-business access denied.',403);
 if(!target&&!['invite_trial','invite_complimentary'].includes(operation))throw oauthError('Select a business siteId.');
 const {site,membership}=await authorizeGrant(grant,user,target,operationCapability(op,parsed),op);
 const store=clientOAuthStore(),id=crypto.createHash('sha256').update(grant.id+requestId).digest('hex').slice(0,32).replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,'$1-$2-$3-$4-$5');
 const fingerprint=hash(JSON.stringify({operation,siteId:target,input:parsed}));
 const old=await store.get(proposalKey(id),{type:'json'});
 if(old){if(old.fingerprint!==fingerprint)throw oauthError('Use a new requestId for changed instructions.',409);return {id:old.id,status:old.status,approvalUrl:origin+'/chatgpt?proposal='+old.id};}
 if(['pause_ad','cancel_ad_draft'].includes(operation))await checkCampaign(target,operation,parsed);
 if(operation==='change_absence'){
   await authorizeGrant(grant,user,target,'bookings');
   if(!(await previewAbsence(site,parsed)).allowed)throw oauthError('Review agenda conflicts.',409);
 }
 if(operation==='restore_design')await checkRestore(grant,user,site,parsed,membership);
 const recipe=await resolveRecipeRedesign(site,operation,parsed,grant,membership);
 const preview=operation==='redesign'?publicClientSite(redesignSite(site,parsed,recipe)):null;
 const ledger=operation==='accounting_entry'?await clientCommerceStore().get(`${target}/accounting/ledger.json`,{type:'json'}):null;
 const checksBooking=['reschedule_booking','mark_no_show','confirm_attendance'].includes(operation);
 const booking=checksBooking?await clientCommerceStore().get(`${target}/bookings/${parsed.transactionId}.json`,{type:'json'}):null;
 if(checksBooking&&(!booking||booking.siteId!==target||(operation==='reschedule_booking'&&!booking.calendarToken)))throw oauthError('Booking unavailable for online rescheduling.',409);
 const proposal={bookingVersion:booking?bookingVersion(booking):null,id,grantId:grant.id,userId:user.id,siteId:target||'',operation,input:parsed,description:op.description,siteRevision:site?.revision??null,ledgerRevision:ledger?.revision||0,businessName:site?.business?.name||'WebFactory PR',createdAt:Date.now(),expiresAt:Date.now()+3600000,status:'pending',fingerprint,preview};
 const executable=executableOperations.includes(operation);
 const snapshot=executable?proposalSnapshot(site,operation,parsed,user,membership,recipe):{currentState:null,proposedState:safeOutput(parsed),diff:[],requiresAdditionalConfirmation:false};
 const confirmation=chatConfirmation(op,operation,parsed,site,snapshot);
 Object.assign(proposal,{proposalId:id,email:user.email,role:grant.platform?'platform-admin':membership.role,scopes:[...grant.scopes],action:operation,resource:operation.startsWith('update_')?operation.slice(7):operation,executeViaMcp:executable&&grant.scopes.includes('webfactory.execute'),...snapshot,...confirmation});
 proposal.approvalDigest=proposalDigest(proposal);
 const saved=await store.setJSON(proposalKey(id),proposal,{onlyIfNew:true});if(!saved.modified)throw oauthError('Proposal already being prepared. Retry with the same requestId.',409);
 await store.setJSON(`chatgpt/proposal-users/${hash(user.id)}/${id}.json`,{id,userId:user.id});
 return {id,status:'pending',approvalUrl:origin+'/chatgpt?proposal='+id,requiresHumanConfirmation:proposal.requiresChatConfirmation,requiresChatConfirmation:proposal.requiresChatConfirmation,summary:op.description||operation,proposalId:id,currentState:proposal.currentState,proposedState:proposal.proposedState,diff:proposal.diff,executeViaMcp:proposal.executeViaMcp,requiredConfirmation:proposal.requiredConfirmation||'CONFIRM'};
}
export async function executeProposal(id,user,request,context,confirmation,connection){
 const store=clientOAuthStore(),k=proposalKey(id),stored=await store.getWithMetadata(k,{type:'json'}),p=stored?.data;
 if(!p||p.userId!==user.id)throw oauthError('Proposal unavailable.',404);
 if(p.status!=='pending')return {ok:p.status==='completed',status:p.status,result:p.result||null};
 if(p.expiresAt<Date.now())throw oauthError('Proposal expired. Request a new proposal.',409);
 const grant=await getGrant(store,p.grantId);
 if(connection && (connection.id!==grant.id || connection.siteId!==grant.siteId ||
    connection.platform!==grant.platform || !grant.scopes.includes('webfactory.read') ||
    !grant.scopes.includes('webfactory.execute')))throw oauthError('Connection permissions changed.',403);
 const {op,input}=parseOperation(p.operation,p.input);
 // Approved recipe writes must use the existing executable proposal,
 // one-time claim, exact confirmation and read-after-write receipt.
 if(p.operation==='restore_design'||p.operation==='redesign'&&input.recipeRef!==undefined)throw oauthError('Confirm and execute the historical design or approved recipe through the MCP action.',403);
 const {site}=await authorizeGrant(grant,user,p.siteId,operationCapability(op,input),op);
 if(site&&site.revision!==p.siteRevision)throw oauthError('Business changed since this proposal. Generate a fresh preview.',409);
 const destructive=p.operation.includes('delete_business_page');
 if(confirmation!==(p.requiredConfirmation||(destructive?'DELETE PAGE':'CONFIRM')))throw oauthError('Type the required confirmation in WebFactory.');
 const claim=await store.setJSON(k,{...p,status:'processing',approvedAt:Date.now(),approvedBy:user.email},{onlyIfMatch:stored.etag});if(!claim.modified)throw oauthError('Proposal already being processed.',409);
 let result,status;
 try{
  if(op.endpoint==='agenda-batch'){
   if(grant.platform)throw oauthError('Owner connection required.',403);
   result=await applyMoves(site,grant,user,input,authorizeGrant);
  }else if(op.endpoint==='storefront-cancellation'){
   if(grant.platform)throw oauthError('Owner connection required.',403);
   const {membership}=await authorizeGrant(grant,user,p.siteId,'orders',op);
   const {cancelStorefront}=await import('./chatgpt-pos.mjs');
   result=await cancelStorefront(site,membership,input,request.url);
  }else if(op.endpoint==='schedule'){
   const {changeSchedule}=await import('./chatgpt-schedules.mjs');
   result=await changeSchedule(grant,user,input,p.operation==='remove_schedule');
  }else if(p.operation==='reschedule_booking'){
   const booking=await clientCommerceStore().get(`${p.siteId}/bookings/${input.transactionId}.json`,{type:'json'});
   if(!booking||booking.siteId!==p.siteId||bookingVersion(booking)!==p.bookingVersion)throw oauthError('Booking changed. Prepare a fresh proposal.',409);
   await checkBookingLink(site,booking,input.transactionId);
   const moved=await changePrivateBooking(booking.calendarToken,{action:'reschedule',start:input.start,version:p.bookingVersion,acknowledged:'yes'});
   const saved=await clientCommerceStore().get(site.siteId+'/bookings/'+input.transactionId+'.json',{type:'json'});
   if(saved?.siteId!==site.siteId||saved.transactionId!==input.transactionId||saved.managementRevision!==moved.managementRevision||Date.parse(saved.start)!==Date.parse(input.start))throw oauthError('Review booking.',409);
   result={ok:true,verified:true};
  }else if(p.operation==='redesign'){
   if(!['active','trialing','trial','complimentary'].includes(site.servicePlan?.subscriptionStatus))throw oauthError('An active plan is required for redesign.',403);
   const next=redesignSite(site,input);
   const updated=await patchClientSite(site.siteId,{business:next.business,design:next.design,features:next.features},{expectedRevision:p.siteRevision});
   result={ok:true,siteId:updated.siteId,url:new URL(request.url).origin+'/sites/'+updated.slug};
  }else{
   let body={...input,siteId:p.siteId,revision:p.siteRevision,...(op.action?{action:op.action}:{})};
   if(['mark_no_show','confirm_attendance'].includes(p.operation)){
    const booking=await clientCommerceStore().get(p.siteId+'/bookings/'+input.transactionId+'.json',{type:'json'});
    if(booking?.siteId!==p.siteId||bookingVersion(booking)!==p.bookingVersion)throw oauthError('Booking changed.',409);
   }
   if(p.operation.startsWith('update_'))body.section=p.operation.slice(7);
   if(p.operation==='adjust_inventory')body.adjustmentId=p.id;
   if(p.operation==='record_pos_sale')body.saleAttemptId=p.id;
   if(p.operation==='accounting_entry')body={...input.entry,siteId:p.siteId,id:p.id,revision:p.ledgerRevision};
   if(op.endpoint==='client-kiosk'){
    if(grant.platform)throw oauthError('Owner connection required.',403);
    body={...input,siteId:p.siteId,action:'configure'};
   }else if(op.endpoint==='client-pos-settings'){
    if(grant.platform)throw oauthError('Owner connection required.',403);
    const {posRevision,...settings}=input;
    body={...settings,siteId:p.siteId,revision:posRevision};
   }else if(['pause_ad','cancel_ad_draft'].includes(p.operation)){
    const {limitMarketplaceAction}=await import('./chatgpt-marketplace.mjs');
    await limitMarketplaceAction(site.siteId,op.endpoint);
    await checkCampaign(site.siteId,p.operation,input);
    body={siteId:site.siteId,id:input.id,revision:input.campaignRevision,action:op.action,scope:grant.platform?'admin':'owner'};
   }else if(op.merchantOnly){
    if(grant.platform)throw oauthError('Business owner required.',403);
    const {limitMarketplaceAction}=await import('./chatgpt-marketplace.mjs');
    await limitMarketplaceAction(p.siteId,op.endpoint);
    body.scope='owner';
    if(op.endpoint==='marketplace-promotions'){body.revision=input.offerRevision;delete body.offerRevision;}
    if(op.endpoint==='marketplace-ads'){
     body.slug=site.slug;
     if(new Set(input.files?.map(x=>x.slot)).size!==(input.files?.length||0)||input.destination&&input.itemId)throw oauthError('Duplicate media slots or destination.');
    }
    if(op.endpoint==='marketplace-reviews'){body.revision=input.reviewRevision;delete body.reviewRevision;}
   }
   if(destructive)body.confirmation='DELETE PAGE';
   const handler=(await handlers[op.endpoint]()).default;
   const origin=new URL(request.url).origin;
   const response=await withAuthorizedAction({user,siteId:p.siteId,platform:grant.platform},()=>handler(new Request(origin+'/.netlify/functions/'+op.endpoint,{method:op.method,headers:{'Content-Type':'application/json',origin},body:JSON.stringify(body)}),context));
   const output=await response.json();
   if(!response.ok||output.ok===false)throw oauthError(output.message||'Operation requires review.',response.status);
   if(op.endpoint==='client-v3-admin'&&p.operation!=='resend_receipt'){
    const {getV3Record}=await import('./webfactory-v3-store.mjs');
    if(p.operation==='adjust_inventory'){
     const {stockOperationId}=await import('./inventory-operations.mjs');
     const id=stockOperationId('adjustment',p.id);
     const current=await getClientSite(site.siteId);
     const journal=current?.stockOperations?.[id];
     const delta=journal?.deltas?.[0];
     const movementId='stock-'+id+'-'+hash(input.itemId).slice(0,16);
     const movement=await getV3Record(site.siteId,'inventory-movements',movementId);
     if(current?.siteId!==site.siteId || output.operationId!==id || journal?.referenceId!==p.id ||
        journal.deltas?.length!==1 || delta?.itemId!==input.itemId || delta.quantityDelta!==input.quantityDelta ||
        delta.after-delta.before!==input.quantityDelta || movement?.siteId!==site.siteId ||
        movement.operationId!==id || movement.itemId!==input.itemId || movement.after!==delta.after ||
        movement.before!==delta.before || movement.quantityDelta!==input.quantityDelta)
       throw oauthError('Review stock history before retrying.',409);
     delete output.site;
    }else{
     const customer=p.operation==='upsert_customer',field=customer?'customerId':'paymentLinkId';
     const id=output.record?.[field];
     if(!id || (input.paymentLinkId && input.paymentLinkId!==id) ||
        (customer && input.value.customerId && input.value.customerId!==id))throw oauthError('Unexpected record.',409);
     const saved=await getV3Record(site.siteId,customer?'customers':'payment-links',id);
     if(saved?.siteId!==site.siteId || saved[field]!==id ||
        !isDeepStrictEqual(saved,output.record) ||
        (p.operation==='create_payment_link' && (saved.amount!==input.value.amount || saved.currency!=='usd')) ||
        (p.operation==='set_payment_link_active' && saved.active!==input.active))
       throw oauthError('Review the stored record.',409);
     output[field]=id;
     delete output.record;
    }
    output.verified=true;
   }
   if(op.endpoint==='manage-complimentary-access'){
    const current=await getClientSite(p.siteId);
    if(current?.siteId!==p.siteId || current.revision!==p.siteRevision+1 ||
       current.status!=='subscription_required' || current.servicePlan?.billingModel!=='subscription' ||
       current.servicePlan?.subscriptionStatus!=='subscription_required')throw oauthError('Review subscription status.',409);
    output.verified=true;
   }
   if(op.endpoint==='client-kiosk'){
    const {kioskConfigKey,kioskOperationSettings}=await import('./kiosk.mjs');
    const saved=await clientCommerceStore().get(kioskConfigKey(site.siteId),{type:'json'});
    if(!saved||kioskOperationSettings(saved).settingsVersion!==kioskOperationSettings(output).settingsVersion)
      throw oauthError('Verify kiosk settings before retrying.',409);
    result={ok:true,verified:true};
   }else if(op.endpoint==='client-pos-settings'){
    const {readPosOperations}=await import('./pos-operations.mjs');
    const current=await readPosOperations(site.siteId);
    if(current.revision!==output.operations?.revision||['cashierEnabled','displayEnabled','profile'].some(k=>current[k]!==input[k]))throw oauthError('Verify POS settings before retrying.',409);
    output.verified=true;
   }else if(op.endpoint==='marketplace-promotions'){
    const offer=await clientCommerceStore().get('marketplace/organic/'+encodeURIComponent(site.siteId)+'/'+encodeURIComponent(input.itemId),{type:'json'});
    if(offer?.siteId!==site.siteId||offer.itemId!==input.itemId||offer.revision!==input.offerRevision+1||JSON.stringify(offer)!==JSON.stringify(output.offer))throw oauthError('Verify offer before retrying.',409);
    output.verified=true;
   }else if(['pause_ad','cancel_ad_draft'].includes(p.operation)){
    const {adKey}=await import('./marketplace-ads.mjs');
    const ad=await clientCommerceStore().get(adKey(input.id),{type:'json'});
    if(ad?.siteId!==site.siteId || ad.id!==input.id || ad.revision!==input.campaignRevision+1 ||
       ad.status!==(p.operation==='pause_ad'?'paused':'cancelled'))throw oauthError('Verify the campaign before retrying.',409);
    output.verified=true;
   }else if(op.endpoint==='marketplace-ads'){
    const {adKey}=await import('./marketplace-ads.mjs');
    const ad=await clientCommerceStore().get(adKey(output.id),{type:'json'});
    if(ad?.siteId!==site.siteId||ad.status!=='draft'||ad.createdBy!==user.id||ad.offer?.version!==input.offerVersion)throw oauthError('Review draft before retrying.',409);
    output.verified=true;
   }else if(op.merchantOnly){
    const params=new URLSearchParams({scope:'owner',siteId:p.siteId});
    const deletion=op.action==='delete';
    if(deletion){params.set('id',input.id);params.set('before',String(input.sent+1));}
    const read=await withAuthorizedAction({user,siteId:p.siteId,platform:false},()=>handler(new Request(origin+'/.netlify/functions/'+op.endpoint+'?'+params)));
    const data=await read.json();
    const found=deletion?data.messages?.some(m=>m.sender==='business'&&m.sent===input.sent&&m.deleted):data.reviews?.some(r=>r.id===input.id&&(op.action==='resolve'?r.resolved:r.reply===input.text));
    if(!read.ok||!found)throw oauthError('Verify the change in Marketplace before retrying.',409);
    output.verified=true;
   }
   if(p.operation==='recover_pos'){
    const {verifyOrder}=await import('./chatgpt-pos.mjs');
    await verifyOrder(p.siteId,input.transactionId,true);
    result={ok:true,verified:true};
   }else if(p.operation==='kitchen_status'){
    const order=await clientCommerceStore().get(p.siteId+'/orders/'+input.transactionId+'.json',{type:'json'});
    if(order?.siteId!==p.siteId||order.transactionId!==input.transactionId||order.kind!=='order'||order.kitchenStatus!==input.kitchenStatus)
      throw oauthError('Verify kitchen status before retrying.',409);
    result={ok:true,verified:true};
   }else if(['mark_no_show','confirm_attendance'].includes(p.operation)){
    const booking=await clientCommerceStore().get(p.siteId+'/bookings/'+input.transactionId+'.json',{type:'json'});
    if(booking?.siteId!==p.siteId||!(p.operation==='mark_no_show'?booking.status==='no_show':booking.attendanceConfirmedAt))throw oauthError('Booking needs review.',409);
    result={ok:true,verified:true};
   }else if(op.endpoint!=='client-kiosk')result=safeOutput(output);
  }
  status=op.endpoint==='agenda-batch'&&!result.verified?'review_required':'completed';
 }catch(error){status='review_required';result={ok:false,message:error.status&&error.status<500?error.message:'The outcome needs review in the portal. Do not retry automatically.'};}
 await store.setJSON(k,{...p,status,approvedAt:Date.now(),approvedBy:user.email,finishedAt:Date.now(),result});
 return {ok:status==='completed',status,result,...(result?.verified===true?{verified:true}:{})};
}

