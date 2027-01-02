import test from 'node:test'
import assert from 'node:assert/strict'
import {finishFactoryProposal} from '../functions/builder-ai.mjs'
import {sanitizeBuilderRequest} from './builder-request.mjs'
import {cleanModifiers} from '../../shared/modifiers.mjs'
import {applyProposedExtras,compactExtras,dropUnpriced,isFoodBusiness,priceExtra,pricedExtras,readProposedExtras,statedAmounts,unpricedCount} from '../../shared/proposed-extras.mjs'

const dish=(nameEs,price)=>({type:'product',nameEn:nameEs,nameEs,price})
const answer={language:'es',reply:'Listo',catalog:[dish('Hamburguesa',12),dish('Sin precio',null),dish('Taco',9)],extras:[
 {for:[0],kind:'choose',nameEn:'How it is cooked',nameEs:'Término de la carne',options:[['Medium','Término medio',null],['Well done','Bien cocida',null]]},
 {for:[0,2],kind:'remove',options:[['No onion','Sin cebolla',5],['No onion','Sin cebolla',null]]},
 {for:[0,1,2,9,'other'],kind:'add',options:[['Extra cheese','Queso extra',1],['Bacon','Tocineta',2.75]]},
 {for:[1],kind:'add',options:[['Lost','Perdido',null]]},{for:[0],kind:'html',options:[['x','x']]},{for:[0],kind:'choose',options:[['x','x']]},
]}
let serial=0
const newId=kind=>kind+'_'+(++serial),draft=()=>[{id:'burger',type:'product',name:'Hamburguesa',nameEs:'Hamburguesa',price:12},{id:'taco',type:'product',name:'Taco',nameEs:'Taco',price:9}]
const apply=(catalog,proposal)=>applyProposedExtras(catalog,proposal,index=>['burger','taco'][index],newId)

test('extras follow the accepted dishes and only the amounts the owner wrote become prices',async()=>{
 const proposal=await finishFactoryProposal(structuredClone(answer),{catalog:[]},{conversation:true,stated:'Hamburguesa 12 y taco 9. El queso extra a $1.'})
 assert.equal(proposal.catalog.length,2);assert.equal(proposal.extras.length,3)
 assert.deepEqual(proposal.extras.map(row=>row.targets),[[0],[0,1],[0,1]],'positions skip the dish that was not accepted')
 assert.deepEqual(proposal.extras[1].options,[{nameEn:'No onion',nameEs:'Sin cebolla',price:0}],'leaving something out is free and never repeated')
 assert.deepEqual(proposal.extras[2].options.map(row=>row.price),[1,null],'a price the owner never wrote is not used')
 assert.deepEqual(proposal.extras[0].options.map(row=>row.price),[0,0])
 const quiet=await finishFactoryProposal({language:'es',reply:'Hola',catalog:[]},{catalog:[]},{conversation:true})
 assert.equal('extras' in quiet||'extraPrices' in quiet,false)
})
test('existing dishes are reached by ID only when the draft has them',async()=>{
 const raw={language:'es',reply:'',extras:[{for:['burger','ghost'],kind:'add',options:[['Egg','Huevo',null]]}],extraPrices:[{name:'Huevo',price:1.5},{name:'Tocineta',price:3}]}
 const proposal=await finishFactoryProposal(raw,{catalog:[{id:'burger',price:12}]},{conversation:true,stated:'el huevo 1,50'})
 assert.deepEqual(proposal.extras[0].targets,['burger']);assert.deepEqual(proposal.extraPrices,[{name:'Huevo',price:1.5}])
})
test('the owner amounts are read in the ways people write them',()=>{
 assert.deepEqual([...statedAmounts('queso $1, tocineta 1.50 y huevo 2,25; salsa 75 centavos')],[1,1.5,2.25,.75])
 assert.equal(statedAmounts('787-555-0100').has(1),false)
})
test('a dish waits for the owner price, keeps it, and can be published only then',()=>{
 const proposal=readProposedExtras(answer,{indexOf:index=>[0,-1,1][index]??-1,stated:''})
 let catalog=apply(draft(),proposal)
 assert.deepEqual(catalog[0].modifiers.map(group=>[group.nameEs,group.min,group.max]),[['Término de la carne',1,1],['Quitar ingredientes',0,0],['Añadir extras',0,0]])
 assert.equal(unpricedCount(catalog),2);assert.throws(()=>cleanModifiers(catalog[0]),{status:400})
 const order=rows=>sanitizeBuilderRequest({draftId:'a'.repeat(22),orderData:{business:{name:'QA',contactName:'QA',email:'qa@example.invalid'},catalog:rows,payments:{methods:{inPerson:true}}}})
 assert.throws(()=>order(catalog),/precio de cada extra/)
 const ids=catalog[0].modifiers.map(group=>group.id)
 catalog=priceExtra(catalog,'queso extra',0);assert.equal(unpricedCount(catalog),1)
 catalog=priceExtra(catalog,'Bacon',2);assert.equal(unpricedCount(catalog),0)
 assert.deepEqual(pricedExtras(catalog).map(row=>[row.nameEs,row.price,row.items.length]),[['Queso extra',0,2],['Tocineta',2,2]])
 const saved=order(catalog).catalog
 assert.deepEqual(saved[0].modifiers[2].options.map(row=>[row.nameEs,row.price]),[['Queso extra',0],['Tocineta',2]]);assert.equal('unpriced' in saved[0].modifiers[2].options[0],false)
 // Asking again does not forget what was confirmed.
 catalog=apply(catalog,proposal);assert.equal(unpricedCount(catalog),0);assert.deepEqual(catalog[0].modifiers.map(group=>group.id),ids)
 catalog=apply(catalog,{extraPrices:[{name:'tocineta',price:3}]});assert.equal(pricedExtras(catalog)[1].price,3)
 catalog=apply(catalog,{extras:[{targets:['burger'],kind:'remove',nameEn:'Leave out',nameEs:'Quitar ingredientes',options:[]}]})
 assert.deepEqual(catalog.map(row=>row.modifiers.length),[2,2],'an empty list removes the group of that dish')
})
test('what has no price can be taken out without touching the rest',()=>{
 const catalog=apply(draft(),readProposedExtras(answer,{indexOf:index=>[0,-1,1][index]??-1,stated:'1'}))
 const left=dropUnpriced(catalog);assert.equal(unpricedCount(left),0);assert.deepEqual(left[1].modifiers.map(group=>group.options.length),[1,1])
 assert.deepEqual(compactExtras(catalog[1].modifiers),[{kind:'remove',options:[['No onion','Sin cebolla']]},{kind:'add',options:[['Extra cheese','Queso extra',1],['Bacon','Tocineta',null]]}])
})
test('only food businesses are asked for extras',()=>{
 for(const templateSlug of ['brisa-cocina','mesa-viva','sazon-en-ruedas','masa-y-miga'])assert.ok(isFoodBusiness({templateSlug}))
 assert.ok(isFoodBusiness({category:'Catering'}));assert.equal(isFoodBusiness({templateSlug:'luna-market',category:'Retail'}),false)
 assert.equal(apply([{...draft()[0],requiresAppointment:true}],{extras:[{targets:['burger'],kind:'add',nameEn:'A',nameEs:'A',options:[{nameEn:'x',nameEs:'x',price:1}]}]})[0].modifiers,undefined)
})
