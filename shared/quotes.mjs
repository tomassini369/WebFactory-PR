// A quote is a price the business sends: the customer reads it, accepts it and pays it. Amounts are whole cents.
export const QUOTE_LINES=30,QUOTE_MAX_CENTS=99999999,QUOTE_DAYS=15;
const fail=(es,en)=>Object.assign(new Error(`${en} / ${es}`),{status:400});
const text=(value,limit)=>String(value??'').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g,' ').trim().slice(0,limit);
const rate=value=>{const n=Number(value);return Number.isFinite(n)?Math.min(100,Math.max(0,Math.round(n*10000)/10000)):0};
/** What the customer pays for these lines, with the same sales tax rules as every other sale. */
export function quoteTotals(lines,config={}){
 let sum=0,tax=0;const included=Boolean(config?.pricesIncludeTax);
 for(const line of lines){
  const amount=line.quantity*line.unitAmount;sum+=amount;
  if(config?.enabled===false||line.taxable===false||amount<=0)continue;
  const percent=line.taxRateOverride==null?rate(config?.stateRate??10.5)+rate(config?.municipalRate??1):rate(line.taxRateOverride);
  tax+=included?amount-Math.round(amount/(1+percent/100)):Math.round(amount*percent/100);
 }
 return {subtotal:included?sum-tax:sum,tax,total:included?sum:sum+tax};
}
/** The first payment of a quote, or 0 when it is paid all at once. */
export const quoteDeposit=(total,percent)=>percent?Math.round(total*percent/100):0;
export const quoteDay=(now=Date.now(),timeZone='America/Puerto_Rico')=>new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
export const addDays=(day,days)=>new Date(Date.parse(day+'T12:00:00Z')+days*86400000).toISOString().slice(0,10);
const validDay=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
/** The business writes the price of each line; the catalog only says whether it is taxed and keeps its stock. */
export function normalizeQuote(site,input={},now=Date.now()){
 const title=text(input.title,220),name=text(input.customer?.name,180),email=text(input.customer?.email,320).toLowerCase(),phone=text(input.customer?.phone,80),today=quoteDay(now,site.settings?.timezone||undefined),validUntil=text(input.validUntil,10);
 if(!title)throw fail('Escribe qué vas a cotizar.','Write what the quote is for.');
 if(!name)throw fail('Escribe el nombre del cliente.','Write the customer name.');
 if(email&&!/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(email))throw fail('Revisa el correo del cliente.','Check the customer email.');
 if(!validDay(validUntil)||validUntil<today||validUntil>addDays(today,365))throw fail('Escoge hasta cuándo vale el precio: de hoy a un año.','Choose how long the price is valid: from today up to one year.');
 if(!Array.isArray(input.lines)||!input.lines.length||input.lines.length>QUOTE_LINES)throw fail(`Añade entre 1 y ${QUOTE_LINES} líneas.`,`Add between 1 and ${QUOTE_LINES} lines.`);
 const seen=new Set(),lines=input.lines.map(raw=>{
  const line={name:text(raw?.name,250),quantity:raw?.quantity,unitAmount:raw?.unitAmount},catalogItemId=text(raw?.catalogItemId,120);
  if(!line.name)throw fail('Cada línea necesita una descripción.','Every line needs a description.');
  if(!Number.isSafeInteger(line.quantity)||line.quantity<1||line.quantity>9999)throw fail('La cantidad debe ser un número entero.','The quantity must be a whole number.');
  if(!Number.isSafeInteger(line.unitAmount)||line.unitAmount<0||line.unitAmount>QUOTE_MAX_CENTS)throw fail('Revisa el precio de cada línea.','Check the price of every line.');
  if(!catalogItemId)return {...line,taxable:raw.taxable!==false};
  const item=(site.catalog||[]).find(item=>item.id===catalogItemId&&item.active!==false);
  if(!item)throw fail('Un artículo del catálogo ya no está disponible.','A catalog item is no longer available.');
  if(seen.has(catalogItemId))throw fail('Junta en una sola línea el artículo repetido.','Put the repeated item in one line.');
  seen.add(catalogItemId);
  return {...line,catalogItemId,taxable:item.taxable!==false,...(item.taxRateOverride==null?{}:{taxRateOverride:Number(item.taxRateOverride)})};
 });
 const totals=quoteTotals(lines,site.taxConfig||{});
 if(totals.total<100||totals.total>QUOTE_MAX_CENTS)throw fail('El total debe ser de $1.00 a $999,999.99.','The total must be from $1.00 to $999,999.99.');
 const depositPercent=input.depositPercent||0,deposit=quoteDeposit(totals.total,depositPercent);
 if(!Number.isInteger(depositPercent)||depositPercent<0||depositPercent>95)throw fail('El depósito debe ser un por ciento entero, de 1 a 95.','The deposit must be a whole percent, from 1 to 95.');
 if(depositPercent&&(deposit<100||totals.total-deposit<100))throw fail('El depósito y el balance deben ser de al menos $1.00 cada uno.','The deposit and the balance must be at least $1.00 each.');
 return {title,quote:{customer:{name,email,phone},lines,...totals,...(deposit?{deposit,depositPercent}:{}),note:text(input.note,2000),validUntil,status:'sent'}};
}
const PAID=['paid','paid_in_person','partially_refunded'];
/** One word for where the quote is. Payments decide before anything else. */
export function quoteState(link,payments=[],{now=Date.now(),timeZone}={}){
 const quote=link.quote,paid=part=>payments.some(row=>PAID.includes(row?.paymentStatus)&&(row.quotePart||'full')===part);
 if(paid('full')||paid('deposit')&&paid('balance'))return 'paid';
 if(payments.some(row=>row?.paymentStatus==='refunded'))return 'refunded';
 if(paid('deposit'))return 'deposit';
 if(link.active===false)return 'cancelled';
 if(quote.status!=='sent')return quote.status;
 return quote.validUntil<quoteDay(now,timeZone||undefined)?'expired':'sent';
}
/** The payment that comes next: all of it, the deposit or the balance. Its sales tax is a fair share, and both parts add up to the cent. */
export function quoteDue(quote,state){
 if(!['sent','accepted','deposit'].includes(state))return null;
 if(!quote.deposit)return {part:'full',amount:quote.total,tax:quote.tax};
 const tax=Math.round(quote.tax*quote.deposit/quote.total);
 return state==='deposit'?{part:'balance',amount:quote.total-quote.deposit,tax:quote.tax-tax}:{part:'deposit',amount:quote.deposit,tax};
}
export const quoteNumber=id=>String(id).replace(/[^a-z0-9]/gi,'').slice(-6).toUpperCase();
