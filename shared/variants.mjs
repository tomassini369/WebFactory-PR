// A variant is a normal catalog row with its own ID, price and stock, so carts, payments,
// inventory, refunds and receipts treat it like any other product. `variant.of` ties the
// rows of one product together; only the screens where people choose show them as one.
export const PRODUCT_LIMIT=100
export const ROW_LIMIT=400
export const VARIANT_LIMIT=50
export const OPTION_LIMIT=3

const pairs=[['Talla','Size'],['Tamaño','Size'],['Color','Color'],['Material','Material'],['Sabor','Flavor'],['Estilo','Style'],['Peso','Weight'],['Largo','Length'],['Presentación','Pack'],
  ['Negro','Black'],['Blanco','White'],['Rojo','Red'],['Azul','Blue'],['Verde','Green'],['Amarillo','Yellow'],['Gris','Gray'],['Rosado','Pink'],['Rosa','Pink'],['Violeta','Purple'],['Anaranjado','Orange'],['Marrón','Brown'],['Crema','Cream'],['Dorado','Gold'],['Plateado','Silver'],
  ['Pequeño','Small'],['Mediano','Medium'],['Grande','Large'],['Algodón','Cotton'],['Cuero','Leather'],['Única','One size']]
const fold=value=>value.trim().toLocaleLowerCase('es')
const english=new Map(pairs.map(([es,en])=>[fold(es),en]))
const spanish=new Map([...pairs].reverse().map(([es,en])=>[fold(en),es]))
/** Common sizes and colors change with the page; anything else stays as the owner wrote it. */
export const variantWord=(value,lang)=>(lang==='es'?spanish:english).get(fold(String(value||'')))||value

export const productKey=item=>item.variant?.of||item.id
export const variantLabel=(item,lang)=>(item.variant?.options||[]).map(option=>variantWord(option.value,lang)).join(' / ')
export const productName=(item,lang)=>{
  const row=item.variant||item
  return (lang==='es'?row.nameEs||row.nameEn||row.name:row.nameEn||row.name||row.nameEs)||item.id
}
const joined=(name,label,limit=220)=>name?name.slice(0,Math.max(0,limit-label.length-3)).trimEnd()+' · '+label:''
/** Orders and receipts keep only a name, so each row carries the complete one. */
export function withVariantName(item){
  if(!item.variant)return item
  const {name,nameEn,nameEs}=item.variant,en=variantLabel(item,'en'),es=variantLabel(item,'es')
  return {...item,name:joined(nameEn||name||nameEs,en),nameEn:joined(nameEn||name,en),nameEs:joined(nameEs,es)}
}

/** One entry per product, in catalog order. `item` is the first row. */
export function catalogProducts(rows){
  const groups=new Map()
  for(const row of rows||[]){
    const key=productKey(row),group=groups.get(key)
    if(group)group.rows.push(row)
    else groups.set(key,{key,item:row,rows:[row],hasVariants:Boolean(row.variant)})
  }
  return [...groups.values()]
}
export const productCount=rows=>new Set((rows||[]).map(productKey)).size
export function priceRange(rows){
  const prices=rows.map(row=>Number(row.price)).filter(price=>Number.isFinite(price)&&price>=0)
  return prices.length?{min:Math.min(...prices),max:Math.max(...prices)}:{min:0,max:0}
}
/** Options in the order the owner wrote them: [{name:'Talla',values:['S','M']}] */
export function productOptions(rows){
  return (rows[0]?.variant?.options||[]).map(({name},index)=>({name,values:[...new Set(rows.map(row=>row.variant?.options[index]?.value).filter(Boolean))]}))
}
export const variantFor=(rows,values)=>rows.find(row=>row.variant?.options.every((option,index)=>option.value===values[index]))

/** Applies what is shared by the whole product to each of its rows. A size or color with its own photo keeps it. */
export function patchProduct(catalog,key,patch){
  const photo=catalog.find(row=>productKey(row)===key)?.imageAssetKey
  return catalog.map(row=>{
    if(productKey(row)!==key)return row
    if(!row.variant)return {...row,...patch}
    const {name,nameEn,nameEs,...shared}=patch
    if(row.imageAssetKey&&row.imageAssetKey!==photo){delete shared.image;delete shared.imageAssetKey}
    const variant={...row.variant}
    if(nameEn!==undefined||name!==undefined)variant.name=variant.nameEn=nameEn??name
    if(nameEs!==undefined)variant.nameEs=nameEs
    return withVariantName({...row,...shared,variant})
  })
}

/** Rebuilds the rows of a product for these options. Rows that still apply keep their ID, price and stock. */
export function setProductOptions(catalog,key,options,newId){
  const current=catalog.filter(row=>productKey(row)===key),first=current[0]
  if(!first)return catalog
  const active=options.filter(option=>option.values.length)
  const base=first.variant||{of:first.id,name:first.nameEn||first.name||'',nameEn:first.nameEn||first.name||'',nameEs:first.nameEs||''}
  let rows
  if(!active.length){
    const {variant:_,...plain}=first
    rows=[{...plain,name:base.nameEn||base.name,nameEn:base.nameEn,nameEs:base.nameEs}]
  }else{
    const names=(first.variant?.options||[]).map(option=>option.name)
    // For each option the product already had, its place in the new list (-1 when it was removed).
    const places=names.map(name=>active.findIndex(option=>option.name===name)),used=new Set()
    const agrees=(row,values)=>places.every((place,index)=>place<0||row.variant?.options[index]?.value===values[place])
    rows=active.reduce((list,option)=>list.flatMap(values=>option.values.map(value=>[...values,value])),[[]]).map(values=>{
      const match=current.find(row=>!used.has(row.id)&&agrees(row,values)),source=match||current.find(row=>agrees(row,values))||first
      if(match)used.add(match.id)
      const row=match||{...source,id:newId(),sku:'',active:true,inventory:source.trackInventory?0:null}
      return withVariantName({...row,variant:{...base,options:active.map((option,index)=>({name:option.name,value:values[index]}))}})
    })
  }
  const at=catalog.findIndex(row=>productKey(row)===key)
  const rest=catalog.filter(row=>productKey(row)!==key),before=catalog.slice(0,at).filter(row=>productKey(row)!==key).length
  return [...rest.slice(0,before),...rows,...rest.slice(before)]
}
/** Fixes the spelling of an option or value without touching stock. */
export function renameOption(catalog,key,index,from,to){
  return catalog.map(row=>productKey(row)!==key||!row.variant?row:withVariantName({...row,variant:{...row.variant,options:row.variant.options.map((option,at)=>at!==index?option:
    from===null?{...option,name:to}:option.value===from?{...option,value:to}:option)}}))
}

const clean=(value,limit)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,limit):''
const fail=message=>{throw Object.assign(new Error(message),{status:400})}
export function cleanVariant(item){
  const raw=item.variant
  if(raw===undefined||raw===null)return undefined
  if(typeof raw!=='object'||Array.isArray(raw)||item.type==='service'||!clean(raw.of,120)||!Array.isArray(raw.options)||!raw.options.length||raw.options.length>OPTION_LIMIT)
    fail('Invalid product variant. / Variante de producto inválida.')
  const options=raw.options.map(option=>({name:clean(option?.name,40),value:clean(option?.value,40)}))
  if(options.some(option=>!option.name||!option.value)||new Set(options.map(option=>fold(option.name))).size!==options.length)
    fail('Every variant needs a name and value. / Cada variante necesita nombre y valor.')
  const name=clean(raw.nameEn||raw.name||raw.nameEs,220)
  return {of:clean(raw.of,120),name,nameEn:clean(raw.nameEn||raw.name,220),nameEs:clean(raw.nameEs,220),options}
}
/** Rows of one product must describe the same options, once each. */
export function checkCatalogSize(rows){
  if(rows.length>ROW_LIMIT||productCount(rows)>PRODUCT_LIMIT)fail(`The catalog limit is ${PRODUCT_LIMIT} products and services and ${ROW_LIMIT} variants. / El límite es ${PRODUCT_LIMIT} productos y servicios y ${ROW_LIMIT} variantes.`)
  for(const {key,rows:group,hasVariants} of catalogProducts(rows)){
    if(!hasVariants&&group.length===1)continue
    if(group.length>VARIANT_LIMIT)fail(`A product can have up to ${VARIANT_LIMIT} variants. / Un producto puede tener hasta ${VARIANT_LIMIT} variantes.`)
    const names=JSON.stringify(group[0].variant?.options.map(option=>option.name)),seen=new Set()
    for(const row of group){
      const values=JSON.stringify(row.variant?.options.map(option=>fold(option.value)))
      if(!row.variant||JSON.stringify(row.variant.options.map(option=>option.name))!==names||seen.has(values))
        fail('Review the variants of this product: '+(group[0].variant?.name||key)+'. / Revisa las variantes de este producto.')
      seen.add(values)
    }
  }
}
