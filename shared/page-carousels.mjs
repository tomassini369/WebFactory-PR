import {catalogProducts,productKey} from './variants.mjs'
import {basicProfessional,isBasicMembership} from './membership-plans.mjs'

export function eligibleMembers(site){
  const restricted=isBasicMembership(site)&&site.settings?.teamBookingEnabled!==true
  const professional=restricted?basicProfessional(site):null
  return (site.employees||[]).filter(member=>member.active!==false&&member.name?.trim()&&(!restricted||member.id===professional))
}

export function eligibleProducts(site){
  const rows=(site.catalog||[]).filter(item=>item.active!==false&&site.features?.[item.type==='product'?'products':'services']!==false)
  return catalogProducts(rows).map(({item})=>item)
}
// A product keeps its place when the size that represented it is hidden.
function shownProduct(site,id){
  const row=(site.catalog||[]).find(item=>item.id===id),key=row&&productKey(row)
  return key?eligibleProducts(site).find(item=>productKey(item)===key)?.id||id:id
}

export function orderedRows(rows,selection,automatic){
  if(!Array.isArray(selection))return rows.slice(0,automatic)
  const byId=new Map(rows.map(row=>[row.id,row]))
  return [...new Set(selection)].map(id=>byId.get(id)).filter(Boolean)
}

export function publicCarousels(site){
  const saved=site.business?.carousels
  const result={}
  for(const key of ['featured','team']){
    if(!Array.isArray(saved?.[key]))continue
    const rows=key==='featured'?eligibleProducts(site):eligibleMembers(site)
    result[key]=orderedRows(rows,key==='featured'?saved[key].map(id=>shownProduct(site,id)):saved[key]).slice(0,key==='featured'?10:100).map(row=>row.id)
  }
  return result
}

export function updateCarousels(site,changes){
  const invalid=()=>{throw Object.assign(Error('Invalid carousel selection. Reload the business and check visible items.'),{status:400})}
  if(!changes||typeof changes!=='object'||Array.isArray(changes))invalid()
  const next={...site.business?.carousels}
  for(const [key,ids] of Object.entries(changes)){
    if(!['featured','team'].includes(key))invalid()
    if(ids===null){delete next[key];continue}
    const rows=key==='featured'?eligibleProducts(site):eligibleMembers(site)
    if(!Array.isArray(ids)||ids.length>(key==='featured'?10:100)||
       ids.some(id=>typeof id!=='string'||!id)||orderedRows(rows,ids).length!==ids.length)invalid()
    next[key]=ids.slice()
  }
  return next
}
