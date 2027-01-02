import test from 'node:test';
import assert from 'node:assert/strict';
import {getStore} from '@netlify/blobs';
import {addDays,normalizeQuote,quoteDay,quoteDue,quoteTotals} from '../../shared/quotes.mjs';
import {goesToKitchen} from '../../shared/tables.mjs';
import {answerQuote,cancelQuote,checkoutQuote,createQuote,emailQuote,listQuotes,publicQuote,recordQuotePayment,renderQuoteEmail} from './quotes.mjs';
import {createQuotesHandler} from '../functions/client-quotes.mjs';
import publicAnswer from '../functions/public-quote.mjs';
import publicLink from '../functions/public-payment-link.mjs';
import {calculateTax} from './webfactory-v3-domain.mjs';
import {clientCommerceStore,clientSiteStore,commerceKey} from './client-store.mjs';
import {findPaymentLink} from './webfactory-v3-store.mjs';
import {applyStockOperation} from './inventory-operations.mjs';
import {reserveInventory} from './inventory-reservations.mjs';

const requestId=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,attempt=letter=>letter.repeat(64),requestUrl='https://fixture.example.invalid/.netlify/functions/x';
async function fixture(t,change={}){
 globalThis.netlifyBlobsContext=Buffer.from(JSON.stringify({siteID:'fixture',token:'fixture',deployID:'fixture'})).toString('base64');
 const env={STRIPE_SECRET_KEY:'sk_test_fixture',URL:'https://fixture.example.invalid',CONTEXT:'deploy-preview'};
 globalThis.Netlify={env:{get:name=>env[name]||''}};
 t.after(()=>{delete globalThis.Netlify;delete globalThis.netlifyBlobsContext});
 const rows=new Map();let etag=0;const proto=Object.getPrototypeOf(getStore('fixture'));
 t.mock.method(proto,'get',async function(key){return structuredClone(rows.get(this.name+'/'+key)?.data??null)});
 t.mock.method(proto,'getWithMetadata',async function(key){return structuredClone(rows.get(this.name+'/'+key)??null)});
 t.mock.method(proto,'setJSON',async function(key,data,options={}){const full=this.name+'/'+key,old=rows.get(full);if(options.onlyIfNew&&old||options.onlyIfMatch&&old?.etag!==options.onlyIfMatch)return {modified:false};rows.set(full,{data:structuredClone(data),etag:String(++etag)});return {modified:true}});
 t.mock.method(proto,'delete',async function(key){rows.delete(this.name+'/'+key)});
 t.mock.method(proto,'list',async function({prefix}){return {blobs:[...rows.keys()].filter(key=>key.startsWith(this.name+'/'+prefix)).map(key=>({key:key.slice(this.name.length+1)}))}});
 const site={siteId:'quote-fixture',slug:'quote-shop',status:'active',revision:1,business:{name:'Taller QA',email:'shop@example.invalid',locations:[]},catalog:[{id:'paint',type:'product',name:'Paint',active:true,taxable:true,trackInventory:true,inventory:5},{id:'visit',type:'service',name:'Visit',active:true,taxable:false}],settings:{locale:'es',timezone:'America/Puerto_Rico'},taxConfig:{},paymentRules:{methods:{stripe:true},stripeConnectedAccountId:'acct_fixture'},servicePlan:{subscriptionStatus:'active'},...change};
 await clientSiteStore().setJSON(`sites/${site.siteId}.json`,site);await clientSiteStore().setJSON(`slugs/${site.slug}.json`,{siteId:site.siteId});
 const sessions=new Map(),made=[];
 const client={checkout:{sessions:{
  create:async(params,options)=>{const session={id:'cs_'+(made.length+1),url:'https://checkout.stripe.com/'+(made.length+1),expires_at:Math.floor(Date.now()/1000)+1860,status:'open',payment_status:'unpaid',amount_total:params.line_items.reduce((sum,line)=>sum+Number(line.price_data.unit_amount)*Number(line.quantity),0),metadata:params.metadata};made.push({params,options});sessions.set(session.id,session);return session},
  retrieve:async id=>sessions.get(id),expire:async id=>{sessions.get(id).status='expired';return sessions.get(id)}}}};
 const pay=(id,letter,provider='stripe')=>checkoutQuote(site,id,{paymentProvider:provider},{attempt:attempt(letter),requestUrl,client,merchant:async()=>'active'});
 const input=(extra={})=>({title:'Pintar la casa',customer:{name:'Ana Prueba',email:'ANA@example.invalid'},validUntil:addDays(quoteDay(),15),lines:[{name:'Mano de obra',quantity:1,unitAmount:50000,taxable:false},{name:'Pintura',quantity:2,unitAmount:4000,catalogItemId:'paint'}],...extra});
 const token=async id=>(await clientCommerceStore().get(`${site.siteId}/v3/payment-links/${id}.json`,{type:'json'})).token;
 return {site,client,input,pay,made,sessions,token,transaction:id=>clientCommerceStore().get(commerceKey(site.siteId,'transactions',id),{type:'json'}),
  settle:async id=>{const key=commerceKey(site.siteId,'transactions',id);await clientCommerceStore().setJSON(key,{...await clientCommerceStore().get(key,{type:'json'}),paymentStatus:'paid'})}};
}
test('quote totals follow the same sales tax as every other sale',()=>{
 for(const config of [{},{enabled:false},{pricesIncludeTax:true},{stateRate:6,municipalRate:1},{stateRate:200}])for(const unitAmount of [0,1,999,12345])for(const taxable of [true,false])for(const taxRateOverride of [null,7]){
  const own=quoteTotals([{name:'x',quantity:3,unitAmount,taxable,taxRateOverride}],config),real=calculateTax({amountCents:unitAmount*3,taxable,taxRateOverride,config});
  assert.deepEqual([own.tax,own.total],[real.taxCents,real.totalCents]);assert.equal(own.subtotal+own.tax,own.total);
 }
});
test('a quote is checked by the server before it exists',async t=>{
 const {site,input}=await fixture(t),line=(extra={})=>({name:'x',quantity:1,unitAmount:1000,...extra}),today=quoteDay();
 for(const bad of [{title:''},{customer:{name:''}},{customer:{name:'A',email:'no'}},{validUntil:addDays(today,-1)},{validUntil:addDays(today,366)},{validUntil:'2027-02-31'},{depositPercent:96},{depositPercent:-1},{depositPercent:10.5},{depositPercent:1,lines:[line({unitAmount:5000})]},{lines:[]},{lines:Array(31).fill(line())},{lines:[line({name:' '})]},{lines:[line({quantity:0})]},{lines:[line({quantity:1.5})]},{lines:[line({unitAmount:-1})]},{lines:[line({unitAmount:80})]},{lines:[line({catalogItemId:'missing'})]},{lines:[line({catalogItemId:'paint'}),line({catalogItemId:'paint'})]}])
  assert.throws(()=>normalizeQuote(site,input(bad)),{status:400},JSON.stringify(bad));
 // Whether a catalog item is taxed comes from the catalog, never from the request.
 const {quote}=normalizeQuote(site,input({lines:[line({catalogItemId:'visit',taxable:true}),line({catalogItemId:'paint',taxable:false})]}));
 assert.deepEqual(quote.lines.map(row=>row.taxable),[false,true]);assert.deepEqual([quote.subtotal,quote.tax,quote.total],[2000,115,2115]);
});
test('a repeated request makes one quote, and quotes stay apart from payment links',async t=>{
 const {site,input}=await fixture(t),first=await createQuote(site,input(),{requestId:requestId(1)}),again=await createQuote(site,input(),{requestId:requestId(1)});
 assert.equal(again.quoteId,first.quoteId);assert.equal(first.state,'sent');assert.equal(first.total,58920);assert.match(first.path,/^\/pay\/quote-shop\//);
 await createQuote(site,input(),{requestId:requestId(2)});
 const one=await listQuotes(site,{limit:1}),two=await listQuotes(site,{limit:1,cursor:one.nextCursor});assert.equal(one.quotes.length,1);assert.notEqual(one.quotes[0].quoteId,two.quotes[0].quoteId);
 await assert.rejects(createQuote(site,input(),{requestId:'../x'}),{status:400});
});
test('the private link shows the quote without the email or phone of the customer',async t=>{
 const {site,input,token}=await fixture(t),{quoteId}=await createQuote(site,input(),{requestId:requestId(1)}),key=await token(quoteId);
 const response=await publicLink(new Request(`https://fixture.example.invalid/x?slug=${site.slug}&token=${key}`)),body=await response.json();
 assert.match(response.headers.get('cache-control'),/no-store/);assert.equal(body.quote.customerName,'Ana Prueba');assert.equal(body.quote.hasEmail,true);assert.doesNotMatch(JSON.stringify(body),/ana@example/i);
});
test('the customer answers once and the business hears about it once',async t=>{
 const {site,input,token}=await fixture(t),sent=[],deliver=async(_site,mail)=>{sent.push(mail)},{quoteId}=await createQuote(site,input(),{requestId:requestId(1)}),key=await token(quoteId);
 assert.equal((await answerQuote(site,key,{answer:'accepted'},{deliver})).state,'accepted');assert.equal((await answerQuote(site,key,{answer:'accepted'},{deliver})).state,'accepted');
 assert.equal(sent.length,1);assert.equal(sent[0].to,'shop@example.invalid');assert.match(sent[0].subject,/Ana Prueba aceptó/);
 await assert.rejects(answerQuote(site,key,{answer:'declined'},{deliver}),{status:409});
 const other=await createQuote(site,input(),{requestId:requestId(2)}),otherKey=await token(other.quoteId);
 // A mailbox that fails does not undo the answer.
 await answerQuote(site,otherKey,{answer:'declined',reason:'Muy caro'},{deliver:async()=>{throw new Error('down')}});
 assert.equal((await listQuotes(site)).quotes.find(row=>row.quoteId===other.quoteId).declineReason,'Muy caro');
 await assert.rejects(answerQuote(site,key,{answer:'paid'}),{status:400});await assert.rejects(answerQuote(site,'x'.repeat(24),{answer:'accepted'}),{status:404});
});
test('an expired quote cannot be accepted, and one accepted in time keeps its price',async t=>{
 const {site,input,token}=await fixture(t),deliver=async()=>{},later=Date.now()+20*86400000,a=await createQuote(site,input(),{requestId:requestId(1)}),b=await createQuote(site,input(),{requestId:requestId(2)});
 await answerQuote(site,await token(b.quoteId),{answer:'accepted'},{deliver});
 await assert.rejects(answerQuote(site,await token(a.quoteId),{answer:'accepted'},{now:later,deliver}),/venció/);
 const states=Object.fromEntries((await listQuotes(site,{now:later})).quotes.map(row=>[row.quoteId,row.state]));assert.deepEqual([states[a.quoteId],states[b.quoteId]],['expired','accepted']);
});
test('only an accepted quote is paid, for the exact total, and only once',async t=>{
 const f=await fixture(t),{quoteId}=await createQuote(f.site,f.input(),{requestId:requestId(1)}),key=await f.token(quoteId);
 await assert.rejects(f.pay(quoteId,'a'),/antes de pagar/);await answerQuote(f.site,key,{answer:'accepted'},{deliver:async()=>{}});
 const first=await f.pay(quoteId,'a');assert.equal([...f.sessions.values()][0].amount_total,58920);assert.equal(f.made[0].options.stripeAccount,'acct_fixture');
 const record=await f.transaction(first.transactionId);assert.equal(record.customer.email,'ana@example.invalid');assert.deepEqual(record.items.map(row=>row.id),[`${quoteId}-1`,'paint']);assert.equal(record.inventoryReservationRequired,true);assert.equal(goesToKitchen(true,record),false);
 // Coming back opens the same payment instead of another charge.
 assert.equal((await f.pay(quoteId,'b')).transactionId,first.transactionId);assert.equal(f.made.length,1);
 await f.settle(first.transactionId);await assert.rejects(f.pay(quoteId,'c'),/ya está pagada/);await assert.rejects(cancelQuote(f.site,quoteId,{requestUrl}),/ya pagó/);
 assert.equal((await publicQuote(f.site,await findPaymentLink(f.site.siteId,key))).state,'paid');
});
test('an unsettled charge blocks another payment, and withdrawing closes the open one',async t=>{
 const f=await fixture(t),{quoteId}=await createQuote(f.site,f.input(),{requestId:requestId(1)}),key=await f.token(quoteId);await answerQuote(f.site,key,{answer:'accepted'},{deliver:async()=>{}});
 await f.pay(quoteId,'a');const session=f.sessions.get('cs_1');
 // The card was charged and the notice has not arrived yet.
 session.payment_status='paid';await assert.rejects(f.pay(quoteId,'b','ath_movil'),/confirmando/);await assert.rejects(cancelQuote(f.site,quoteId,{requestUrl,client:f.client}),/confirmando/);assert.equal((await listQuotes(f.site)).quotes[0].state,'accepted');
 session.payment_status='unpaid';assert.equal((await cancelQuote(f.site,quoteId,{requestUrl,client:f.client})).state,'cancelled');assert.equal(session.status,'expired');
 const other=await createQuote(f.site,f.input(),{requestId:requestId(2)});assert.equal((await cancelQuote(f.site,other.quoteId,{requestUrl})).state,'cancelled');
 await assert.rejects(answerQuote(f.site,await f.token(other.quoteId),{answer:'accepted'}),{status:404});
});
test('a promised price is paid even when the stock is not enough; lines written by hand never touch stock',async t=>{
 const f=await fixture(t),{quoteId}=await createQuote(f.site,f.input({lines:[{name:'Pintura',quantity:9,unitAmount:4000,catalogItemId:'paint'}]}),{requestId:requestId(1)});
 await answerQuote(f.site,await f.token(quoteId),{answer:'accepted'},{deliver:async()=>{}});const {transactionId}=await f.pay(quoteId,'a'),{items}=await f.transaction(transactionId);
 assert.equal(items[0].id,quoteId+'-1');const {site,operation}=await applyStockOperation(f.site.siteId,{kind:'sale',referenceId:transactionId,items,reservationRequired:true});
 assert.deepEqual(operation.deltas,[]);assert.equal(site.catalog[0].inventory,5);
});
test('a payment link written by hand can be reserved and settled',async t=>{
 const {site}=await fixture(t),items=[{id:'plink-00000000-0000-4000-8000-000000000001',name:'Deposit',quantity:1,unitAmount:5000}];
 assert.deepEqual((await reserveInventory(site.siteId,'txn_pl_ath_x',items,undefined,'ath_movil')).lines,[]);
 assert.deepEqual((await applyStockOperation(site.siteId,{kind:'sale',referenceId:'txn_pl_ath_x',items,reservationRequired:true})).operation.deltas,[]);
 assert.deepEqual((await applyStockOperation(site.siteId,{kind:'sale',referenceId:'txn_pl_y',items})).operation.deltas,[]);
 await assert.rejects(applyStockOperation(site.siteId,{kind:'sale',referenceId:'z',items:[{id:'gone',quantity:1}]}),{code:'INVENTORY_PRODUCT_MISSING'});
});
test('the email escapes what the business wrote and is not sent twice in a minute',async t=>{
 const {site,input}=await fixture(t),{quoteId}=await createQuote(site,input({title:'<b>Casa</b>',note:'Incluye <script>'}),{requestId:requestId(1)}),sent=[],deliver=async(_site,mail)=>sent.push(mail);
 const quote=await emailQuote(site,quoteId,{language:'es',deliver});assert.ok(quote.emailedAt);assert.equal(sent[0].to,'ana@example.invalid');assert.doesNotMatch(sent[0].html,/<b>Casa|<script>/);assert.match(sent[0].html,/\$589\.20/);
 await assert.rejects(emailQuote(site,quoteId,{language:'es',deliver}),/minuto/);assert.equal(sent.length,1);
 const bare=await createQuote(site,input({customer:{name:'Ana'}}),{requestId:requestId(2)});await assert.rejects(emailQuote(site,bare.quoteId,{deliver}),/no tiene correo/);
 assert.match(renderQuoteEmail(site,{...await clientCommerceStore().get(`${site.siteId}/v3/payment-links/${quoteId}.json`)},'en').subject,/^Quote from/);
});
test('the endpoints need the payments permission, the same origin and an open business',async t=>{
 const {site,input,token}=await fixture(t),asked=[],handler=createQuotesHandler({authorize:async(id,capability)=>{asked.push([id,capability]);return {site,user:{id:'u'}}}});
 const post=(body,origin='https://fixture.example.invalid')=>new Request(requestUrl,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const made=await (await handler(post({siteId:site.siteId,action:'create',requestId:requestId(1),quote:input()}))).json();assert.equal(made.ok,true);assert.deepEqual(asked,[[site.siteId,'payments']]);
 assert.equal((await handler(post({siteId:site.siteId,action:'create'},'https://evil.example'))).status,403);assert.equal((await handler(post({siteId:site.siteId,action:'cancel',quoteId:'plink-other'}))).status,400);
 const key=await token(made.quote.quoteId);assert.equal((await publicAnswer(post({slug:site.slug,token:key,answer:'accepted'},'https://evil.example'))).status,403);
 const closed={...site,servicePlan:{tier:'basic',subscriptionStatus:'active'}};await clientSiteStore().setJSON(`sites/${site.siteId}.json`,closed);assert.equal((await publicAnswer(post({slug:site.slug,token:key,answer:'accepted'}))).status,404);
});
test('the deposit and the balance add up to the cent, tax included',()=>{
 for(const config of [{},{pricesIncludeTax:true},{enabled:false}])for(const unitAmount of [1001,33333,98765])for(const depositPercent of [1,33,50,95]){
  const {quote}=normalizeQuote({catalog:[],taxConfig:config},{title:'x',customer:{name:'A'},validUntil:quoteDay(),depositPercent,lines:[{name:'x',quantity:10,unitAmount}]}),first=quoteDue(quote,'accepted'),last=quoteDue(quote,'deposit');
  assert.deepEqual([first.part,last.part],['deposit','balance']);assert.equal(first.amount+last.amount,quote.total);assert.equal(first.tax+last.tax,quote.tax);
 }
 assert.equal(quoteDue({total:5},'paid'),null);
});
test('the deposit is paid first, takes the products from stock once, and the balance closes the quote',async t=>{
 const f=await fixture(t),{quoteId}=await createQuote(f.site,f.input({depositPercent:50}),{requestId:requestId(1)}),key=await f.token(quoteId),state=async()=>(await listQuotes(f.site)).quotes[0];await answerQuote(f.site,key,{answer:'accepted'},{deliver:async()=>{}});
 const first=await f.pay(quoteId,'a');assert.equal(f.sessions.get('cs_1').amount_total,29460);
 const deposit=await f.transaction(first.transactionId);assert.deepEqual(deposit.items.map(row=>[row.id,row.quantity,row.unitAmount]),[[`${quoteId}-deposit`,1,29000],['paint',2,0]]);assert.equal(deposit.subtotal+deposit.tax,29460);
 await f.settle(first.transactionId);assert.equal((await state()).state,'deposit');await assert.rejects(cancelQuote(f.site,quoteId,{requestUrl}),/depósito/);
 assert.equal((await publicQuote(f.site,await findPaymentLink(f.site.siteId,key))).due.amount,29460);
 const last=await f.pay(quoteId,'b');assert.equal(f.sessions.get('cs_2').amount_total,29460);assert.deepEqual((await f.transaction(last.transactionId)).items.map(row=>row.id),[`${quoteId}-balance`]);
 await f.settle(last.transactionId);assert.equal((await state()).state,'paid');await assert.rejects(f.pay(quoteId,'c'),/ya está pagada/);
});
test('money received by hand is recorded once, closes the open card page and leaves a receipt',async t=>{
 const f=await fixture(t),{quoteId}=await createQuote(f.site,f.input({depositPercent:50}),{requestId:requestId(1)}),mails=[],options={actor:{id:'u',email:'owner@example.invalid'},requestUrl,client:f.client,deliver:async(_site,mail)=>{mails.push(mail)}};
 await answerQuote(f.site,await f.token(quoteId),{answer:'accepted'},{deliver:async()=>{}});await f.pay(quoteId,'a');
 await assert.rejects(recordQuotePayment(f.site,quoteId,{part:'deposit',method:'card'},options),{status:400});await assert.rejects(recordQuotePayment(f.site,quoteId,{part:'balance',method:'cash'},options),/cambió/);
 const quote=await recordQuotePayment(f.site,quoteId,{part:'deposit',method:'cash'},options);assert.equal(f.sessions.get('cs_1').status,'expired');
 assert.equal(quote.state,'deposit');assert.deepEqual(quote.payments.map(row=>[row.part,row.amount,row.method]),[['deposit',29460,'cash']]);assert.equal(mails.length,1);assert.equal(mails[0].to,'ana@example.invalid');
 await assert.rejects(recordQuotePayment(f.site,quoteId,{part:'deposit',method:'cash'},options),/cambió/);
 const done=await recordQuotePayment(f.site,quoteId,{part:'balance',method:'other'},options);assert.equal(done.state,'paid');assert.equal(done.payments.reduce((sum,row)=>sum+row.amount,0),58920);assert.equal(done.payments[1].method,'other');
 assert.equal((await clientSiteStore().get(`sites/${f.site.siteId}.json`)).catalog[0].inventory,3);
});
test('a payment by hand also accepts a quote the customer agreed to in person',async t=>{
 const f=await fixture(t),{quoteId}=await createQuote(f.site,f.input({customer:{name:'Ana'}}),{requestId:requestId(1)}),quote=await recordQuotePayment(f.site,quoteId,{part:'full',method:'manual_ath'},{requestUrl});assert.equal(quote.state,'paid');assert.ok(quote.answeredAt);
});
