export function requirePosAdjustments(membership,payload){
 for(const field of ['discountCents','tipCents']){
  const value=Number(payload[field]??0);
  if(!Number.isSafeInteger(value)||value<0)throw Object.assign(new Error('Discount and tip must be nonnegative integer cents.'),{status:400});
  if(value>0&&!['owner','admin'].includes(membership?.role))throw Object.assign(new Error('Discounts and tips require owner permission. / Descuentos y propinas requieren permiso del Dueño.'),{status:403});
 }
}
/** Who attended a sale, or nobody. Employees may only write their own sales. */
export function saleProfessional(site,membership,payload){
 const id=payload.employeeId;
 if(id===undefined||id==='')return '';
 if(typeof id!=='string'||!(site.employees||[]).some(employee=>employee.id===id&&employee.active!==false))throw Object.assign(new Error('Choose an active team member. / Elige a una persona activa del equipo.'),{status:400});
 if(!['owner','admin'].includes(membership?.role)&&membership?.employeeId!==id)throw Object.assign(new Error('You can only write your own sales. / Solo puedes anotar tus propias ventas.'),{status:403});
 return id;
}
