// Table service: how many tables a business has and which one an order is for.
export const TABLE_LIMIT=200;
const fail=message=>Object.assign(new Error(message),{status:400});
const whole=value=>Number.isSafeInteger(value)&&value>=1&&value<=TABLE_LIMIT;
/** How many tables can be chosen now; 0 when the business does not serve at tables. */
export function tableCount(site){
 const tables=site?.settings?.tables;
 return tables?.enabled===true&&whole(tables.count)?tables.count:0;
}
export function normalizeTables(value){
 if(!value||typeof value.enabled!=='boolean'||!whole(value.count))throw fail(`Enter between 1 and ${TABLE_LIMIT} tables. / Escribe entre 1 y ${TABLE_LIMIT} mesas.`);
 return {enabled:value.enabled,count:value.count};
}
/** The table of an order, checked against the saved settings. Nothing chosen gives undefined. */
export function orderTable(site,value){
 if(value===undefined||value===null||value===''||value===0)return undefined;
 if(!Number.isSafeInteger(value)||value<1||value>tableCount(site))throw Object.assign(fail('That table is not available. Choose another one. / Esa mesa no está disponible. Escoge otra.'),{status:409});
 return value;
}
export const tableName=(table,lang)=>table?`${lang==='es'?'Mesa':'Table'} ${table}`:'';
/** What a table QR opens. The branch travels along, so nobody orders to table 5 of another one. */
export const tablePath=(slug,table,locationId='')=>`/sites/${encodeURIComponent(slug)}?mesa=${table}${locationId?`&sucursal=${encodeURIComponent(locationId)}`:''}`;
/** Food goes to the kitchen; so does anything that has to reach a table. A paid quote waits for its own date. */
export const goesToKitchen=(food,record)=>Boolean(food&&!record?.quoteNumber||record?.tableNumber);
