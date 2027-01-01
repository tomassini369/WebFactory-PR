import {applyRecipeDesign,validateRecipeRedesignInput} from './approved-template-resources.mjs';
import {businessDirectory} from './chatgpt-business-directory.mjs';
import {restoreFields} from './chatgpt-design-history.mjs';
import {importFields} from './chatgpt-catalog.mjs';
import {reportCapabilities} from './chatgpt-reporting.mjs';
import {moves,absenceFields} from './chatgpt-agenda.mjs';
import {POS_PROFILES} from './pos-capabilities.mjs';
import {membershipAllowsCapability} from '../../shared/membership-plans.mjs';
import {professionalFields,batchFields,imageFields,mediaCapability,playlistFields,galleryFields} from './chatgpt-merchant.mjs';
import {z} from 'zod';
import {isPlatformAdmin,authorizeSiteUser,siteRoleCapabilities} from './client-auth.mjs';
import {getClientSite,publicClientSite,clientCommerceStore,clientSiteStore} from './client-store.mjs';
import {oauthError} from './chatgpt-oauth.mjs';
import {accountingReport,emptyLedger,localDay} from './business-accounting.mjs';
import {loadAccountingTransactions} from '../functions/client-business-accounting.mjs';
import {sanitizeFactoryProposal,factoryDesignOptions} from '../functions/builder-ai.mjs';
const value=z.record(z.string(),z.unknown());
const entryBase={date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),note:z.string().max(300).optional()};
const cents=z.number().int().min(0).max(100000000).describe('USD cents; 1250 means $12.50'),employeeId=z.string().min(1).max(120),targetId=z.string().min(1).max(120);
const accountingEntry=z.discriminatedUnion('type',[
 z.object({...entryBase,type:z.literal('expense'),category:z.enum(['operations','material_consumption','inventory_purchase']),description:z.string().min(1).max(300),amountCents:cents,itemId:z.string().max(120).optional(),quantity:z.number().int().min(0).max(1000000).default(0),reference:z.string().max(300).optional(),employeeId:employeeId.optional()}),
 z.object({...entryBase,type:z.literal('allocation'),employeeId,transactionId:z.string().min(1).max(120)}),
 z.object({...entryBase,type:z.literal('void'),targetId,note:z.string().min(1).max(300)})
].map(schema=>schema.strict()));
const redesignInput=z.object({
 recipeRef:z.string().regex(/^native:[a-f0-9]{64}:[a-f0-9]{64}$/).optional(),
 revision:z.number().int().nonnegative().optional(),
 business:z.object({nameEn:z.string().trim().min(1).max(180).optional(),nameEs:z.string().max(180).optional(),descriptionEn:z.string().max(1800).optional(),descriptionEs:z.string().max(1800).optional(),category:z.string().max(180).optional()}).strict().optional(),
 design:z.object({templateSlug:z.enum(['',...factoryDesignOptions.templates]).optional(),style:z.enum(factoryDesignOptions.styles).optional(),primary:z.string().regex(/^#[a-fA-F0-9]{6}$/).optional(),secondary:z.string().regex(/^#[a-fA-F0-9]{6}$/).optional()}).strict(),
 features:z.object(Object.fromEntries(factoryDesignOptions.features.map(k=>[k,z.boolean().optional()]))).strict().optional()
}).strict();
export const operations={};
function add(name,capability,endpoint,fields,{action,method='POST',platform=false,owner=false,description='',confirmation='none'}={}){operations[name]={name,capability,endpoint,fields,action,method,platform,owner,description,confirmation};}
add('cancel_storefront_checkout','payments','storefront-cancellation',z.object({
 transactionId:z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/),checkoutVersion:z.string().regex(/^[a-f0-9]{64}$/)
}).strict(),{owner:true,confirmation:'sensitive',description:'Cancel one unpaid storefront Stripe checkout after explicit owner confirmation. First read wf_storefront_pending and show the exact order and amount. Does not refund or charge.'});
operations.cancel_storefront_checkout.merchantOnly=true;
add('configure_kiosk','pos','client-kiosk',z.object({
 settingsVersion:z.string().regex(/^[a-f0-9]{64}$/),enabled:z.boolean(),checkoutMode:z.enum(['screen','qr']).optional(),
 touchKeyboard:z.boolean().optional(),bookingModes:z.object({newBookings:z.boolean(),existingBookings:z.boolean()}).strict().optional()
}).strict(),{owner:true,action:'configure',confirmation:'sensitive',description:'Read wf_pos_status first. Use kiosk.settingsVersion and retain the current enabled value unless instructed. Configure touch keyboard, checkout or booking modes after confirmation. Does not pair devices or process payments.'});
operations.configure_kiosk.merchantOnly=true;
add('configure_pos','pos','client-pos-settings',z.object({
 posRevision:z.number().int().nonnegative(),cashierEnabled:z.boolean(),displayEnabled:z.boolean(),profile:z.enum(POS_PROFILES)
}).strict(),{owner:true,confirmation:'sensitive',description:'Owner only. Read wf_pos_status first and preserve fields the owner did not request. Use operations.revision as posRevision. Confirm before changing cashier, display or profile. Never use to cancel a sale.'});
operations.configure_pos.merchantOnly=true;
add('arrange_gallery','website','client-admin',galleryFields,{method:'PATCH',description:'Order existing gallery photos using the complete list of zero-based indexes from wf_business. Omission detaches photos after confirmation.'});
add('arrange_playlist','website','client-admin',playlistFields,{method:'PATCH',description:'Edit music titles, autoplay, welcome track, or order on artist and DJ sites. List all track IDs. Omitted tracks are detached after confirmation.'});
add('assign_uploaded_image','website','client-admin',imageFields,{method:'PATCH'});
operations.assign_uploaded_image.internal=true;
add('change_absence','employees','client-admin',absenceFields,{owner:true,method:'PATCH',confirmation:'sensitive',description:'Add one conflict-free absence or remove an exact period. Preview first. Date ranges include the last local day. Timed intervals require offsets. No cancellations or notices.'});
operations.change_absence.merchantOnly=true;
add('patch_employee','employees','client-admin',professionalFields,{method:'PATCH',description:'Edit one professional at the exact business revision. Preserve their calendar, photo, schedule, and other staff. Supplied timeOff and assignments replace those arrays in full.'});
add('import_catalog','catalog','client-admin',importFields,{method:'PATCH',owner:true,confirmation:'sensitive',description:'Append products or services at the exact revision using either items or CSV text with the wf_export_catalog header. Defaults to inactive. Does not import inventory counts, tax overrides or images. Existing IDs and duplicate SKUs rejected. Confirm once for the batch.'});
operations.import_catalog.merchantOnly=true;
add('patch_catalog','catalog','client-admin',batchFields,{method:'PATCH',description:'Atomically edit up to 100 existing products/services by ID at the exact wf_business revision. Price in USD. Omitted fields are preserved. Never repeat with a different requestId after a timeout.'});
const offerFields={itemId:z.string().min(1).max(160),offerRevision:z.number().int().nonnegative()};
add('publish_item_promotion','marketing','marketplace-promotions',z.object({...offerFields,title:z.string().trim().min(1).max(90),terms:z.string().trim().min(1).max(500),start:z.number().int().positive(),end:z.number().int().positive()}).strict(),{action:'publish',description:'Publish an expressly authorized organic catalog offer, using the real item price and Unix milliseconds. Future start schedules visibility.'});
add('withdraw_item_promotion','marketing','marketplace-promotions',z.object(offerFields).strict(),{action:'withdraw',confirmation:'sensitive',description:'Withdraw an existing organic item offer.'});
add('create_ad_draft','marketing','marketplace-ads',z.object({
 offerVersion:z.string().min(1).max(180),accepted:z.literal(true),title:z.string().trim().min(5).max(80),body:z.string().trim().min(10).max(350),
 itemId:z.string().max(160).optional(),destination:z.string().url().max(1500).optional(),
 files:z.array(z.object({slot:z.number().int().min(0).max(3),id:z.string().uuid(),coverTime:z.number().min(0).max(60).optional()}).strict()).max(4).optional()
}).strict(),{action:'apply',confirmation:'sensitive',description:'Create a sponsored draft only. Show current offer terms, duration and price from wf_ad_campaigns first. Only after explicit acceptance. No checkout or payment.'});
const campaignChange=z.object({id:z.string().uuid(),campaignRevision:z.number().int().positive()}).strict();
add('pause_ad','marketing','marketplace-ads',campaignChange,{action:'pause',confirmation:'sensitive',description:'Pause one paid ad for the selected site at its exact campaignRevision from wf_ad_campaigns. Does not issue a refund or extend the term.'});
add('cancel_ad_draft','marketing','marketplace-ads',campaignChange,{action:'cancel_unpaid',confirmation:'sensitive',description:'Cancel one unpaid draft without checkout, using its exact revision from wf_ad_campaigns. Cannot cancel a payment.'});
operations.cancel_ad_draft.merchantOnly=true;
for(const name of ['publish_item_promotion','withdraw_item_promotion','create_ad_draft'])operations[name].merchantOnly=true;
const threadId=z.string().regex(/^[a-f0-9]{64}$/);
add('delete_message','marketing','marketplace-messages',z.object({id:threadId,messageId:z.string().uuid(),sent:z.number().int().positive(),generation:z.union([z.literal('legacy'),z.string().uuid()])}).strict(),{action:'delete',confirmation:'sensitive',description:'Delete one own Marketplace message after explicit confirmation.'});
add('reply_review','marketing','marketplace-reviews',z.object({id:threadId,reviewRevision:z.number().int().nonnegative(),text:z.string().trim().min(1).max(2000)}).strict(),{action:'reply',description:'Publish one expressly requested business response on an existing review.'});
add('resolve_review','marketing','marketplace-reviews',z.object({id:threadId,reviewRevision:z.number().int().nonnegative()}).strict(),{action:'resolve',description:'Mark one review resolved.'});
for(const name of ['delete_message','reply_review','resolve_review'])operations[name].merchantOnly=true;
const scheduleKey={kind:z.enum(['summary','inventory','integrations',...Object.keys(reportCapabilities)]),frequency:z.enum(['daily','weekly','monthly']),revision:z.number().int().nonnegative()};
add('save_schedule','overview','schedule',z.object({...scheduleKey,paused:z.boolean(),threshold:z.number().int().min(0).max(1000000).optional()}).strict(),{description:'Save or pause one recurring internal report. Productivity covers a closed period. Upcoming shows the next 24 hours at run time. Unpaid and exceptions are local snapshots. Threshold applies to inventory. Use revision 0 to create, otherwise the current revision. No emails or charges. Read results in wf_schedules.'});
add('remove_schedule','overview','schedule',z.object(scheduleKey).strict(),{confirmation:'sensitive',description:'Remove a recurring report and its saved result after confirmation.'});
for(const name of ['save_schedule','remove_schedule'])operations[name].merchantOnly=true;
add('update_slug','website','client-admin',z.object({value:z.string().min(3).max(64)}).strict(),{method:'PATCH',description:'Change this business public website address. Validates availability and preserves old shared links as aliases. Does not rename the business or create a new site.'});
for(const [section,capability] of Object.entries({business:'website',design:'website',features:'website',catalog:'catalog',employees:'employees',hours:'employees',paymentRules:'payments',settings:'settings',taxConfig:'settings',reviewSettings:'marketing'}))add('update_'+section,capability,'client-admin',z.object({value:['catalog','employees','members'].includes(section)?z.array(value).max(100):value}).strict(),{method:'PATCH',owner:['members','paymentRules'].includes(section),confirmation:section==='members'?'sensitive':'none',description:section==='design'?'Edit native design settings without passing composition or publishedComposition. Preserve existing variants on the same base. For approved recipes use wf_redesign; to restore variants use wf_restore_design.':section==='business'?'Update business details. Owners with active website access can set value.carouselChanges.featured (up to 10 eligible catalog IDs) and/or value.carouselChanges.team (eligible professional IDs) in display order. Empty arrays hide cards, null restores automatic order. Does not change booking access.':`Replace the ${section} settings. Lists replace the complete list; preserve existing items.`});
for(const action of ['complete','cancel','mark_paid','refund','recover_pos','recover_ath','kitchen_status','invite_customer','sync_calendar'])add(action,action==='refund'?'refunds':action==='kitchen_status'?'kitchen':action==='recover_pos'?'pos':'orders','client-commerce-admin',z.object({kind:z.enum(['order','booking']),transactionId:z.string().min(1).max(120).regex(/^[^\/\\\x00-\x1f]+$/),kitchenStatus:z.enum(['received','preparing','ready','completed']).optional(),amount:z.number().positive().describe('Refund amount in USD dollars, e.g. 12.50.').optional()}).strict(),{action,confirmation:['complete','cancel','mark_paid','refund','recover_pos','recover_ath'].includes(action)?'sensitive':'none',description:`${action} one existing order or booking. May affect payments, inventory or send notifications.`});
for(const [name,action] of [['confirm_attendance','confirm'],['mark_no_show','no_show']]){
 add(name,'bookings','client-commerce-admin',z.object({kind:z.literal('booking'),transactionId:z.string().regex(/^[a-zA-Z0-9_.-]{1,120}$/)}).strict(),{action,confirmation:action==='no_show'?'sensitive':'none',description:action==='confirm'?'Acknowledge attendance on an already confirmed booking, not approval of a pending appointment.':'Mark one eligible confirmed booking as a no-show after its start.'});
}
add('adjust_inventory','catalog','client-v3-admin',z.object({itemId:z.string().trim().min(1).max(120),quantityDelta:z.number().int().min(-1000000).max(1000000).refine(v=>v!==0),reason:z.string().trim().max(80)}).strict(),{action:'adjust_inventory',description:'Adjust physical inventory; this does not record an accounting cost.'});
const v3Id=z.string().regex(/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,179}$/);
const contact=z.object({
 customerId:v3Id.optional(),name:z.string().trim().min(1).max(220).optional(),
 email:z.string().trim().email().max(320).optional(),phone:z.string().trim().min(7).max(40).optional(),
 tags:z.array(z.string().trim().min(1).max(80)).max(50).optional(),notes:z.string().max(4000).optional()
}).strict().refine(v=>v.customerId?Object.keys(v).length>1:!!(v.name||v.email||v.phone));
add('upsert_customer','customers','client-v3-admin',z.object({value:contact}).strict(),{action:'upsert_customer',description:'Create a customer or patch one exact customerId. Search first. Tags replace all tags. Never supply totals or transaction history.'});
const link=z.object({
 title:z.string().trim().min(1).max(220),amount:z.number().int().positive().describe('USD cents, e.g. 1250 for $12.50'),
 currency:z.literal('usd').optional(),description:z.string().max(2000).optional(),
 catalogItemId:z.string().trim().min(1).max(120).optional(),allowQuantity:z.boolean().optional(),
 active:z.boolean().optional(),expiresAt:z.string().datetime({offset:true}).optional()
}).strict();
add('create_payment_link','payments','client-v3-admin',z.object({value:link}).strict(),{action:'create_payment_link',confirmation:'sensitive',description:'Create a USD payment link in the portal. Specify amount in whole cents. Confirm the amount and title. No card entry or charging.'});
add('set_payment_link_active','payments','client-v3-admin',z.object({paymentLinkId:v3Id,active:z.boolean()}).strict(),{action:'set_payment_link_active',confirmation:'sensitive'});
add('resend_receipt','payments','client-v3-admin',z.object({receiptId:z.string().max(180)}).strict(),{action:'resend_receipt',description:'Send one receipt through the connected business email.'});
for(const action of ['invite','revoke'])add('member_'+action,'settings','client-member-access',z.object({email:z.string().email(),role:z.literal('employee').optional(),employeeId:z.string().max(120).optional()}).strict(),{action,owner:true,confirmation:action==='revoke'?'sensitive':'none',description:'Change membership in this business only. Invitation recipients set their own credentials.'});
for(const action of ['disconnect_business_email','disconnect_google','disconnect_stripe','disconnect_ath','enable_stripe'])add(action,'integrations','client-integration-management',z.object({}).strict(),{action,owner:true,confirmation:action.startsWith('disconnect_')?'sensitive':'none'});
add('record_pos_sale','pos','client-pos-sale-idempotent',z.object({items:z.array(z.object({id:z.string(),quantity:z.number().int().min(1).max(20),modifiers:z.array(z.string().max(60)).max(15).optional()}).strict()).min(1).max(50),customer:value.optional(),discountCents:z.number().int().nonnegative().optional(),tipCents:z.number().int().nonnegative().optional(),paymentMethod:z.enum(['cash','manual_ath','other']),locationId:z.string().optional(),tableNumber:z.number().int().min(1).max(200).optional()}).strict(),{confirmation:'sensitive',description:'Record a sale already paid outside WebFactory; does not charge a card. modifiers lists the option IDs of the extras chosen for that item.'});
add('reschedule_batch','bookings','agenda-batch',z.object({moves,planVersion:z.string().regex(/^[a-f0-9]{64}$/)}).strict(),{
 owner:true,confirmation:'sensitive',description:'Use wf_preview_reschedule first and show each old and new time with timezone. Confirm once. Sends normal booking notifications. Sequential changes can partially succeed. Read wf_reschedule_status before any retry.'});
operations.reschedule_batch.merchantOnly=true;
add('reschedule_booking','bookings','reschedule',z.object({transactionId:z.string().regex(/^[A-Za-z0-9_-]{1,120}$/),start:z.string().datetime({offset:true})}).strict(),{description:'Reschedule one booking using current availability and booking rules. Sends connected business email notifications.'});
add('create_checkout','orders','create-client-checkout',z.object({customer:value,items:z.array(value).optional(),booking:value.optional(),locationId:z.string().optional(),paymentMethod:z.enum(['stripe','ath','in_person']).optional(),lang:z.enum(['en','es']).optional()}).strict(),{confirmation:'sensitive',description:'Create an order/booking using current price, availability and payment rules. External checkout remains manual.'});
add('cancel_subscription_renewal','billing','cancel-subscription-renewal',z.object({}).strict(),{owner:true,confirmation:'sensitive'});
add('accounting_entry','analytics','client-business-accounting',z.object({entry:accountingEntry}).strict(),{owner:true,confirmation:'accounting',description:'Record operating costs or commercial allocations. Salary and workforce writes are archived.'});
add('restore_design','website','client-admin',restoreFields,{method:'PATCH',owner:true,confirmation:'sensitive',description:'Restore only the earlier template, style, colors, template overrides and composition from wf_design_history using its complete exact before object as design, including null composition and empty overrides. Requires owner Execute scope and exact CONFIRM SENSITIVE ACTION via wf_confirm_action. Content and business records are preserved.'});
operations.restore_design.merchantOnly=true;
add('redesign','website','redesign',redesignInput,{description:'Apply Factory AI-compatible website configuration. For an approved recipe, first use wf_preview_redesign with recipeRef, then send input {revision,recipeRef,design:{}} without other edits. Owner Execute permission and exact CONFIRM SENSITIVE ACTION via wf_confirm_action are required. Never replace catalog, employees, transactions or integrations.'});
for(const [name,endpoint] of [['invite_trial','create-trial-invite'],['invite_complimentary','create-complimentary-invite']])add(name,'platform',endpoint,z.object({email:z.string().email(),language:z.enum(['en','es']).optional()}).strict(),{platform:true,confirmation:'sensitive',description:'Send one platform invitation email after confirmation. SMTP acceptance is not delivery. Reuse requestId on retry.'});
add('revoke_complimentary','platform','manage-complimentary-access',z.object({}).strict(),{platform:true,action:'revoke',confirmation:'sensitive'});
add('delete_business_page','billing','client-delete-account',z.object({}).strict(),{owner:true,action:'delete_site',confirmation:'delete',description:'Permanently delete the selected business page. Requires explicit in-chat confirmation.'});
add('admin_delete_business_page','platform','admin-delete-client-site',z.object({}).strict(),{platform:true,confirmation:'delete',description:'Permanently delete the selected business page. Requires explicit in-chat confirmation.'});
export function assertSafeInput(input,depth=0){if(depth>20)throw oauthError('Input too deeply nested.');if(input&&typeof input==='object')for(const [k,v] of Object.entries(input)){if(/^(?:__proto__|constructor|prototype|password|newPassword|secret|apiKey|accessToken|refreshToken|authorization|command|script|sourceCode|endpoint|urlToFetch)$/i.test(k))throw oauthError('Credentials and executable instructions are not accepted.');if(/(?:password|secret|apikey|accesstoken|refreshtoken|credential|authorization)/i.test(k.replace(/[^a-z]/gi,'')))throw oauthError('Private credentials are not accepted.');assertSafeInput(v,depth+1);}}
export function safeOutput(value,depth=0){if(depth>15)return null;if(Array.isArray(value))return value.slice(0,500).map(v=>safeOutput(v,depth+1));if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([k])=>!/(?:token|secret|password|authorization|credential|api[_-]?key|manageUrl|calendarUrl|^pin$|kioskPin|deviceHash|pairHash|invitationHash|identityKey|appliedTransactions|stripeSessionId|stripeAccountId|clientSecret|privateKey|refreshKey|passcode|^otp$)/i.test(k)).map(([k,v])=>[k,safeOutput(v,depth+1)]));return typeof value==='string'?value.slice(0,12000):value;}
export async function authorizeGrant(grant,user,siteId='',capability='overview',{owner=false,platform=false}={}){
 if(!user||Date.parse(user.banned_until||'')>Date.now()||user.id!==grant.userId||String(user.email||'').toLowerCase()!==grant.email)throw oauthError('Account unavailable. Reconnect.',401);
 if(grant.platform){if(!isPlatformAdmin(user))throw oauthError('Administrator access revoked.',403);if(!siteId)return {user,membership:{role:'admin'},site:null};}
 else if(platform||!siteId||siteId!==grant.siteId)throw oauthError('This connection cannot access another business or platform administration.',403);
 if(platform&&!grant.platform)throw oauthError('Platform access required.',403);
 const site=await getClientSite(siteId);if(!site||site.siteId!==siteId||site.status==='deleted')throw oauthError('Business unavailable.',404);
 const access=authorizeSiteUser(user,site,['owner']);
 if(!membershipAllowsCapability(site,capability))throw oauthError('Unavailable on current membership.',403);
 if(access.membership.role!=='admin'&&!siteRoleCapabilities(access.membership.role).includes(capability))throw oauthError('This role cannot perform this operation.',403);
 return access;
}
export function parseOperation(name,input){const op=Object.hasOwn(operations,name)&&operations[name];if(!op)throw oauthError('Operation not available.');assertSafeInput(input);const parsed=op.fields.safeParse(input);if(!parsed.success)throw oauthError('Invalid operation fields: '+parsed.error.issues.map(i=>i.path.join('.')+': '+i.message).join('; ').slice(0,600));if(name==='redesign'&&parsed.data.recipeRef!==undefined)validateRecipeRedesignInput(parsed.data);if(name==='update_design'&&['composition','publishedComposition'].some(k=>Object.hasOwn(parsed.data.value,k)))throw oauthError('Omit composition fields. Use an approved recipe or historical design restore.');return {op,input:parsed.data};}
export function operationCapability(op,input){if(op.internal)return mediaCapability(input.target.kind);if(['complete','cancel','mark_paid','recover_ath','invite_customer','sync_calendar'].includes(op.name))return input.kind==='booking'?'bookings':'orders';if(op.name==='create_checkout'&&input.booking)return 'bookings';return op.capability;}
export function redesignSite(site,input,recipe){
 if(input.recipeRef!==undefined)return applyRecipeDesign(site,input,recipe);
 if(input.revision!==undefined && input.revision!==site.revision)throw oauthError('Refresh design preview.',409);
 const proposal=sanitizeFactoryProposal({business:{...site.business,nameEn:site.business?.nameEn||site.business?.name,descriptionEn:site.business?.descriptionEn||site.business?.description,...input.business},design:{...site.design,...input.design},features:{...site.features,...input.features}});
 const business={...site.business},design={...site.design},features={...site.features};
 for(const field of Object.keys(input.business||{}))business[field]=proposal.business[field];
 if(input.business?.nameEn!==undefined)business.name=business.nameEn||site.business.name;
 if(input.business?.descriptionEn!==undefined)business.description=business.descriptionEn;
 for(const field of Object.keys(input.features||{}))features[field]=proposal.features[field];
 for(const field of Object.keys(input.design||{}))design[field]=proposal.design[field];
 if(input.design?.templateSlug!==undefined && design.templateSlug!==site.design?.templateSlug){
  const slug=design.templateSlug;
  // A manifest is pinned to its base; do not carry it into another design.
  delete design.composition;
  delete design.publishedComposition;
  Object.assign(design,{templateRoute:slug?'/templates/'+slug:'',mode:slug?'template_base':'custom',
    preserveTemplateStructure:Boolean(slug),templateName:'',templateCategory:''});
 }
 return {...site,business,design,features};
}
export const readCollections={kitchen:'kitchen',waitlist:'bookings',orders:'orders',bookings:'bookings',customers:'customers',receipts:'payments','payment-links':'payments','inventory-movements':'catalog','review-requests':'marketing'};
export async function listRecords(siteId,collection,{limit=50,offset=0,query='',includeCompleted=false,locationId:locationFilter}={},timezone='America/Puerto_Rico'){
 if(!Object.hasOwn(readCollections,collection))throw oauthError('Invalid collection.');
 const today=collection==='kitchen'?localDay(new Date().toISOString(),timezone):null;
 const pageResult=nextOffset=>{
  if(collection!=='kitchen')return {records:rows,nextOffset,order:'storage key order'};
  rows.sort((a,b)=>Date.parse(a.paidAt||a.createdAt)-Date.parse(b.paidAt||b.createdAt));
  return {records:rows,nextOffset,date:today,order:'payment time within each page; merge pages by paidAt or createdAt'};
 };
 const prefix=collection==='kitchen'?siteId+'/orders/':siteId+'/'+(['orders','bookings','waitlist'].includes(collection)?'':'v3/')+collection+'/';
 const store=clientCommerceStore(),rows=[];
 let index=0,scanned=0;
 const needle=query.trim().toLowerCase(),digits=needle.replace(/\D/g,'');
 for await(const page of store.list({prefix,paginate:true})){
  for(const blob of page.blobs||[]){
   if(index<offset){index++;continue;}
   if(rows.length>=limit||scanned>=150)return pageResult(index);
   index++;scanned++;
   if(!blob.key.startsWith(prefix)||!blob.key.endsWith('.json'))continue;
   const row=await store.get(blob.key,{type:'json'});
   if(!row)continue;
   if(row.siteId&&row.siteId!==siteId)throw oauthError('Invalid tenant record.',409);
   if(collection==='kitchen'){
    if(row.siteId!==siteId||row.kind!=='order'||!row.queueNumber||!row.transactionId||
       blob.key!==prefix+row.transactionId+'.json'||!['paid','paid_in_person'].includes(row.paymentStatus)||
       ['cancelled','refunded','failed'].includes(row.status)||(!includeCompleted&&row.kitchenStatus==='completed'))continue;
    if(localDay(row.paidAt||row.createdAt,timezone)!==today||(locationFilter&&row.locationId!==locationFilter))continue;
    if(needle&&![row.queueNumber,row.transactionId,row.locationId].some(v=>String(v||'').toLowerCase().includes(needle)))continue;
    const {transactionId,queueNumber,tableNumber,kitchenStatus,locationId,paidAt,createdAt,updatedAt}=row;
    const items=(Array.isArray(row.items)?row.items:[]).map(({id,name,quantity})=>({id,name,quantity}));
    rows.push(safeOutput({transactionId,queueNumber,...(tableNumber?{tableNumber}:{}),kitchenStatus,locationId,paidAt,createdAt,updatedAt,items}));
    continue;
   }
   const customer=row.customer||row;
   if(needle&&![customer.name,customer.email,customer.phone,row.transactionId].some(v=>String(v||'').toLowerCase().includes(needle))&&
      !(digits.length>=4&&String(customer.phone||'').replace(/\D/g,'').includes(digits)))continue;
   if(collection==='waitlist'){
    if(row.siteId!==siteId||!(Date.parse(row.expiresAt)>Date.now()))continue;
    const {status,serviceId,employeeId,locationId,from,until,deliveryStatus}=row;
    rows.push({status,serviceId,employeeId,locationId,from,until,deliveryStatus});
   }else{
    const {checkoutUrl,cardUrl,...record}=row;
    rows.push(safeOutput(record));
   }
  }
 }
 return pageResult(null);
}
export async function platformBusinesses(options){
 return businessDirectory(clientSiteStore(),options);
}
export async function accountingForSite(site,args){const store=clientCommerceStore();return accountingReport(await store.get(`${site.siteId}/accounting/ledger.json`,{type:'json'})||emptyLedger(),await loadAccountingTransactions(store,site.siteId),site,args.from,args.to,args.employeeId||'');}
export function businessView(site,membership){const publicSite=publicClientSite(site);return safeOutput({...publicSite,configuration:Object.fromEntries(['business','design','features','catalog','employees','hours','paymentRules','settings','taxConfig','members','reviewSettings','music'].map(k=>[k,site[k]])),revision:site.revision,role:membership.role,integrationStatus:{googleCalendar:Boolean(site.googleCalendar?.connected),businessEmail:Boolean(site.businessEmail?.connected),stripe:Boolean(site.paymentRules?.stripeConnectedAccountId)},subscription:{status:site.servicePlan?.subscriptionStatus,model:site.servicePlan?.billingModel},portalUrl:'/client-admin',credentials:'Only available manually in WebFactory'});}

