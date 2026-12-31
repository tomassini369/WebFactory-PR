import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogProducts,patchProduct,priceRange,productCount,productOptions,renameOption,setProductOptions,variantFor,variantWord} from '../../shared/variants.mjs';
import {eligibleProducts,publicCarousels} from '../../shared/page-carousels.mjs';
import {normalizeClientSection} from '../functions/client-admin.mjs';
import {catalogPatch} from './chatgpt-merchant.mjs';
import {publicClientSite} from './client-store.mjs';
import {directoryEntry} from './marketplace.mjs';

const shirt={id:'shirt',type:'product',name:'T-shirt',nameEn:'T-shirt',nameEs:'Camiseta',description:'',price:20,active:true,inventory:8,trackInventory:true,sku:'TS-1',imageAssetKey:'photo'};
const mug={id:'mug',type:'product',name:'Mug',nameEn:'Mug',nameEs:'Taza',description:'',price:9,active:true,inventory:null};
const ids=()=>{let n=0;return()=>'new'+ ++n};
const sizes=(values,extra=[])=>[{name:'Talla',values},...extra];
const save=(catalog,site={})=>normalizeClientSection(site,'catalog',catalog,{id:'u'},{role:'owner'});

test('the first variant keeps the product: ID, price, stock and SKU; new ones start empty',()=>{
  const rows=setProductOptions([shirt,mug],'shirt',sizes(['S','M']),ids());
  assert.deepEqual(rows.map(row=>[row.id,row.nameEs,row.price,row.inventory,row.sku]),[['shirt','Camiseta · S',20,8,'TS-1'],['new1','Camiseta · M',20,0,''],['mug','Taza',9,null,undefined]]);
  assert.equal(productCount(rows),2);assert.equal(shirt.variant,undefined);
});
test('adding, removing and renaming values never moves stock to another variant',()=>{
  const next=ids();let rows=setProductOptions([mug,shirt],'shirt',sizes(['S','M']),next);
  rows=rows.map(row=>row.id==='new1'?{...row,inventory:5,price:22}:row);
  rows=setProductOptions(rows,'shirt',sizes(['S','M'],[{name:'Color',values:['Negro','Blanco']}]),next);
  const stock=()=>rows.slice(1).map(row=>[row.id,row.nameEn,row.price,row.inventory]);
  assert.deepEqual(stock(),[['shirt','T-shirt · S / Black',20,8],['new2','T-shirt · S / White',20,0],['new1','T-shirt · M / Black',22,5],['new3','T-shirt · M / White',22,0]]);
  rows=renameOption(rows,'shirt',0,'M','Mediano');assert.equal(variantFor(rows.slice(1),['Mediano','Negro']).inventory,5);
  rows=setProductOptions(rows,'shirt',sizes(['Mediano'],[{name:'Color',values:['Blanco','Negro']}]),next);
  assert.deepEqual(stock(),[['new3','T-shirt · Medium / White',22,0],['new1','T-shirt · Medium / Black',22,5]]);
  rows=setProductOptions(rows,'shirt',[],next);
  assert.deepEqual([rows.length,rows[0].id,rows[1].name,rows[1].variant],[2,'mug','T-shirt',undefined]);
});
test('shared changes reach every variant and keep each price',()=>{
  const rows=patchProduct(setProductOptions([shirt],'shirt',sizes(['S','M']),ids()),'shirt',{name:'Tee',nameEn:'Tee',taxable:false});
  assert.deepEqual(rows.map(row=>[row.name,row.nameEs,row.taxable]),[['Tee · S','Camiseta · S',false],['Tee · M','Camiseta · M',false]]);
});
test('a new product photo replaces the shared one and keeps the photo of a color',()=>{
  const rows=setProductOptions([shirt],'shirt',sizes(['S','M','L']),ids()).map((row,index)=>index===1?{...row,imageAssetKey:'own'}:index===2?{...row,imageAssetKey:''}:row);
  assert.deepEqual(patchProduct(rows,'shirt',{imageAssetKey:'new'}).map(row=>row.imageAssetKey),['new','own','new']);
});
test('the server keeps complete names and rejects impossible variants',()=>{
  const rows=setProductOptions([shirt],'shirt',sizes(['S','M']),ids()),saved=save(rows.map(row=>({...row,name:'x',nameEn:'x'})));
  assert.deepEqual(saved.map(row=>row.nameEn),['T-shirt · S','T-shirt · M']);assert.deepEqual(saved[0].variant.options,[{name:'Talla',value:'S'}]);
  assert.equal(save([mug])[0].variant,undefined);
  const bad=change=>assert.throws(()=>save(rows.map((row,index)=>index?change(row):row)),error=>error.status===400);
  bad(row=>({...row,variant:rows[0].variant}));bad(({variant,...row})=>({...row,variant:{...variant,options:[{name:'Color',value:'M'}]}}));
  bad(row=>({...row,type:'service'}));bad(row=>({...row,variant:{...row.variant,options:[]}}));bad(row=>({...row,variant:'M'}));
  assert.throws(()=>save(rows.map(row=>row.id==='shirt'?{...row,variant:undefined}:row)),/Variante|variantes/);
});
test('a product with many sizes counts once toward the limit',()=>{
  const many=Array.from({length:99},(_,n)=>({...mug,id:'p'+n})),rows=setProductOptions([...many,shirt],'shirt',sizes(Array.from({length:40},(_,n)=>'T'+n)),ids());
  assert.equal(save(rows).length,139);
  assert.throws(()=>save([...rows,mug]),error=>error.status===400);
});
test('the public page, the directory and highlights show one product',()=>{
  const catalog=setProductOptions([mug,shirt],'shirt',sizes(['S','XL']),ids()).map(row=>row.id==='new1'?{...row,price:25,inventory:0}:row);
  const site={siteId:'s',slug:'shop',status:'active',business:{name:'Shop',category:'Tienda',carousels:{featured:['shirt']}},features:{products:true,services:true,cart:true},servicePlan:{tier:'premium',code:'complimentary',billingModel:'complimentary',status:'complimentary'},catalog,employees:[]};
  const shown=publicClientSite(site).catalog;assert.deepEqual(shown.map(row=>row.variant?.options[0].value),[undefined,'S','XL']);assert.equal(shown[2].inventory,0);
  assert.equal(eligibleProducts(site).length,2);assert.deepEqual(priceRange(catalogProducts(shown)[1].rows),{min:20,max:25});
  site.catalog=catalog.map(row=>row.id==='shirt'?{...row,active:false}:row);assert.deepEqual(publicCarousels(site).featured,['new1']);
  site.catalog=catalog;const entry=directoryEntry(site,'camiseta');
  assert.ok(entry);assert.deepEqual(entry.services.map(row=>[row.id,row.nameEs,row.price,row.priceFrom]),[['shirt','Camiseta',20,true]]);
});
test('ChatGPT renames the product, not one size, and can price one size',()=>{
  const site={revision:3,catalog:setProductOptions([shirt],'shirt',sizes(['S','M']),ids())};
  const {catalog}=catalogPatch(site,{revision:3,changes:[{itemId:'new1',fields:{nameEn:'Tee',price:30}}]},{id:'u'},{role:'owner'});
  assert.deepEqual(catalog.map(row=>[row.nameEn,row.price]),[['Tee · S',20],['Tee · M',30]]);
});
test('common words follow the language of the page',()=>{
  assert.deepEqual([variantWord('talla','en'),variantWord('Black','es'),variantWord('XL','en'),variantWord('Size','es')],['Size','Negro','XL','Talla']);
  assert.deepEqual(productOptions([mug]),[]);
});
