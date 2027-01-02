import {pointsBalance,pointsLeft,pointsFor,pointsReward} from '../../shared/points.mjs';
import {clientCommerceStore,commerceKey} from './client-store.mjs';
import {settledUses} from './coupons.mjs';
import {customerIdentityKey} from './webfactory-v3-domain.mjs';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const whole=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const rulesKey=siteId=>commerceKey(siteId,'points-rules','current');
const customerKey=(siteId,id)=>commerceKey(siteId,'points',id);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const POINTS_EXPIRY=[0,3,6,12,24];

/** The Owner decides everything about points; these limits only catch mistakes. */
export function pointsRules(input) {
  const {enabled,perDollar,rewardPoints,rewardCents,expiryMonths=0}=input||{};
  if(typeof enabled!=='boolean')throw fail('Invalid points settings. / Ajustes de puntos inválidos.');
  if(!whole(perDollar,1,100))throw fail('Points per dollar go from 1 to 100. / Los puntos por dólar van de 1 a 100.');
  if(!whole(rewardPoints,1,100000)||!whole(rewardCents,1,100000))throw fail('Check the reward. / Revisa la recompensa.');
  // A reward worth more than the purchases that earn it is a typing mistake, not a program.
  if(rewardCents*perDollar>rewardPoints*100)throw fail('That reward gives back more than customers spend. / Esa recompensa devuelve más de lo que el cliente gasta.');
  if(!POINTS_EXPIRY.includes(expiryMonths))throw fail('Check when points expire. / Revisa cuándo vencen los puntos.');
  return {enabled,perDollar,rewardPoints,rewardCents,expiryMonths};
}
const readRules=(store,siteId)=>store.getWithMetadata(rulesKey(siteId),{type:'json',consistency:'strong'});
const publicRules=data=>{if(!data)return null;const {enabled,perDollar,rewardPoints,rewardCents,expiryMonths}=data;return {enabled,perDollar,rewardPoints,rewardCents,expiryMonths}};
export const getPointsRules=async(store,site)=>publicRules((await readRules(store,site.siteId))?.data);
export async function savePointsRules(store,site,input,now=Date.now()) {
  const rules=pointsRules(input);
  for(let turn=0;turn<6;turn++) {
    const saved=await readRules(store,site.siteId),old=saved?.data,at=new Date(now).toISOString();
    // Purchases paid before the program was turned on never earn, even if their confirmation arrives late.
    const next={...rules,since:rules.enabled?old?.enabled?old.since:at:old?.since||'',updatedAt:at};
    if((await store.setJSON(rulesKey(site.siteId),next,saved?.data?{onlyIfMatch:saved.etag}:{onlyIfNew:true})).modified)return rules;
  }
  throw fail('The settings are busy. Try again. / Los ajustes están ocupados. Intenta de nuevo.',409);
}

/** The same identity the customer list uses: email first, phone when there is no email. */
export const pointsCustomerId=customer=>{const key=customerIdentityKey(customer||{});return key?`cust-${key.slice(0,24)}`:''};
async function change(store,siteId,id,update) {
  for(let turn=0;turn<6;turn++) {
    const key=customerKey(siteId,id),saved=await store.getWithMetadata(key,{type:'json',consistency:'strong'}),before=saved?.data||{customerId:id,earned:[],spent:[]};
    const next=await update(structuredClone(before));
    if(!next||same(next,before))return before;
    if((await store.setJSON(key,next,saved?.data?{onlyIfMatch:saved.etag}:{onlyIfNew:true})).modified)return next;
  }
  throw fail('The points are busy. Try again. / Los puntos están ocupados. Intenta de nuevo.',409);
}
const monthsLater=(at,months)=>{
  const date=new Date(at),day=date.getUTCDate();date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()+months);
  date.setUTCDate(Math.min(day,new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate()));return date.toISOString();
};
/** What the customer paid for the items: no tax, tip, coupon or points already used. */
export function pointsBase(record) {
  const tax=Number(record.tax||0),tip=Number(record.tip||0);
  if(!Number.isSafeInteger(record.subtotal))return Math.max(0,Number(record.amountTotal||0)-tax-tip);
  return Math.max(0,record.subtotal-Number(record.discounts||0)-(record.pricesIncludeTax?tax:0));
}
/** Adds the points of one confirmed payment, once, however many times its confirmation arrives. */
export async function earnPoints(siteId,record,customerId,store=clientCommerceStore()) {
  const rules=(await readRules(store,siteId))?.data,at=record.paidAt||record.createdAt;
  if(!rules?.enabled||!customerId||!at||Date.parse(at)<Date.parse(rules.since))return 0;
  const points=pointsFor(rules,pointsBase(record));
  if(!points)return 0;
  await change(store,siteId,customerId,data=>data.earned.some(row=>row.id===record.transactionId)?null:{...data,earned:[...data.earned,{id:record.transactionId,at,points,...(rules.expiryMonths?{expiresAt:monthsLater(at,rules.expiryMonths)}:{})}]});
  return points;
}
/** A refund takes back its share of the points. A full one also returns the points used in that sale. */
export async function refundPoints(siteId,record,store=clientCommerceStore()) {
  const part=Math.min(1,Number(record.refundedAmount||0)/(Number(record.amountTotal)||1)),id=record.customerId||pointsCustomerId(record.customer);
  if(!id||!part||!await store.get(customerKey(siteId,id),{type:'json',consistency:'strong'}))return;
  await change(store,siteId,id,data=>({...data,
    earned:data.earned.map(row=>{if(row.id!==record.transactionId)return row;const was=row.was??row.points;return {...row,was,points:Math.floor(was*(1-part)+1e-9)}}),
    spent:data.spent.filter(use=>part<1||use.id!==record.transactionId)}));
}

const settle=async(store,siteId,data,now)=>({...data,spent:await settledUses(store,siteId,data.spent,now)});
/** Balance of one customer, with the rules needed to show the reward. */
export async function customerPoints(store,site,customer,now=Date.now()) {
  const rules=await getPointsRules(store,site),id=pointsCustomerId(customer);
  if(!rules?.enabled||!id)return {rules,balance:0,expires:''};
  const saved=await store.get(customerKey(site.siteId,id),{type:'json',consistency:'strong'});
  return {rules,...saved?pointsLeft(saved.earned,(await settle(store,site.siteId,saved,now)).spent,now):{balance:0,expires:''}};
}
/** Reward for this sale, or null. Whole rewards only, checked again when it is held. */
export async function quotePoints(store,site,payload,{subtotal,customer,transactionId='',now=Date.now()}) {
  if(payload.points===undefined||payload.points===0)return null;
  const rules=await getPointsRules(store,site),id=pointsCustomerId(customer),points=payload.points;
  if(!rules?.enabled)throw fail('This business is not using points now. / Este negocio no está usando puntos ahora.');
  if(!id)throw fail('Points need the customer email or phone. / Los puntos necesitan el email o teléfono del cliente.');
  if(!whole(points,1,1e7)||points%rules.rewardPoints)throw fail('The points changed. Check them again. / Los puntos cambiaron. Revísalos de nuevo.');
  const cents=points/rules.rewardPoints*rules.rewardCents;
  if(cents>subtotal||payload.pointsCents!==undefined&&payload.pointsCents!==cents)throw fail('The points or the prices changed. Check them again. / Los puntos o los precios cambiaron. Revísalos de nuevo.');
  const saved=await store.get(customerKey(site.siteId,id),{type:'json',consistency:'strong'});
  if(!saved?.spent.some(use=>use.id===transactionId)&&(await customerPoints(store,site,customer,now)).balance<points)throw lacking();
  return {id,points,cents};
}
const lacking=()=>fail('This customer does not have enough points. / Este cliente no tiene suficientes puntos.');
/** Holds the points for the sale. Two registers can never spend the same ones. */
export async function holdPoints(store,site,quote,{transactionId,now=Date.now()}) {
  if(!quote)return;
  await change(store,site.siteId,quote.id,async data=>{
    const next=await settle(store,site.siteId,data,now);
    if(next.spent.some(use=>use.id===transactionId))return next;
    if(pointsBalance(next.earned,next.spent,now)<quote.points)throw lacking();
    return {...next,spent:[...next.spent,{id:transactionId,at:new Date(now).toISOString(),points:quote.points,cents:quote.cents,held:true}]};
  });
}
/** Returns points held for a sale that was never saved. */
export async function dropPoints(store,site,quote,transactionId) {
  if(!quote||await store.get(commerceKey(site.siteId,'transactions',transactionId),{type:'json',consistency:'strong'}))return;
  await change(store,site.siteId,quote.id,data=>({...data,spent:data.spent.filter(use=>use.id!==transactionId||!use.held)}));
}
async function everyCustomer(store,siteId) {
  const keys=[];
  for await(const page of store.list({prefix:`${siteId}/points/`,paginate:true}))keys.push(...(page.blobs||[]).map(blob=>blob.key));
  return (await Promise.all(keys.map(key=>store.get(key,{type:'json',consistency:'strong'})))).filter(Boolean);
}
/** What the Owner still owes in rewards, and what customers already used. */
export async function pointsSummary(store,site,rules,now=Date.now()) {
  const rows=await Promise.all((await everyCustomer(store,site.siteId)).map(async saved=>{const data=await settle(store,site.siteId,saved,now);return {balance:pointsBalance(data.earned,data.spent,now),used:data.spent.reduce((sum,use)=>sum+(use.held?0:use.cents),0)}}));
  const withPoints=rows.filter(row=>row.balance>0),worth=balance=>rules?Math.floor(balance/rules.rewardPoints)*rules.rewardCents:0;
  return {customers:withPoints.length,points:withPoints.reduce((sum,row)=>sum+row.balance,0),worthCents:withPoints.reduce((sum,row)=>sum+worth(row.balance),0),usedCents:rows.reduce((sum,row)=>sum+row.used,0)};
}
/** Balances for the customers already on screen. */
export async function pointsBalances(store,site,ids,now=Date.now()) {
  const rows=await Promise.all(ids.map(async id=>{const saved=await store.get(customerKey(site.siteId,id),{type:'json',consistency:'strong'});return [id,saved?pointsBalance(saved.earned,(await settle(store,site.siteId,saved,now)).spent,now):0]}));
  return Object.fromEntries(rows.filter(([,balance])=>balance>0));
}
