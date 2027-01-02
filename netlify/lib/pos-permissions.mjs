export function requirePosAdjustments(membership,payload){
 for(const field of ['discountCents','tipCents']){
  const value=Number(payload[field]??0);
  if(!Number.isSafeInteger(value)||value<0)throw Object.assign(new Error('Discount and tip must be nonnegative integer cents.'),{status:400});
  if(value>0&&!['owner','admin'].includes(membership?.role))throw Object.assign(new Error('Discounts and tips require owner permission. / Descuentos y propinas requieren permiso del Dueño.'),{status:403});
 }
}
const manages=membership=>['owner','admin'].includes(membership?.role);
/** People who may be named on a sale. Whoever collects payments sees the names in their branches and nothing else. */
export function saleTeam(site,membership){
 const active=(site.employees||[]).filter(employee=>employee.active!==false),{pos,collect}=membership?.permissions||{};
 if(manages(membership))return active;
 if(pos!==true||collect!==true)return active.filter(employee=>employee.id===membership?.employeeId);
 const branches=membership.locationIds||[];
 return active.filter(employee=>employee.id===membership.employeeId||!employee.locationIds?.length||!branches.length||employee.locationIds.some(id=>branches.includes(id)));
}
/** Who attended a sale, or nobody. */
export function saleProfessional(site,membership,payload){
 const id=payload.employeeId;
 if(id===undefined||id==='')return '';
 if(typeof id!=='string'||!(site.employees||[]).some(employee=>employee.id===id&&employee.active!==false))throw Object.assign(new Error('Choose an active team member. / Elige a una persona activa del equipo.'),{status:400});
 if(!saleTeam(site,membership).some(employee=>employee.id===id))throw Object.assign(new Error('You cannot write sales for this person. / No puedes anotar ventas de esta persona.'),{status:403});
 return id;
}
