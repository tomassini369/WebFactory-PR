import {municipalities} from '../../src/marketplace-model.ts';

// Store a normalized NANP contact number; territory limits commerce, not area code.
export function normalizeConsumerPhone(value){
 if(typeof value!=='string'||value.length>30||!/^\+?[0-9 ().-]+$/.test(value))return '';
 const digits=value.replace(/\D/g,'');
 const local=digits.length===11&&digits[0]==='1'?digits.slice(1):digits;
 return /^[2-9]\d{2}[2-9]\d{6}$/.test(local)?'+1'+local:'';
}
export function registrationContact(payload){
 const phone=normalizeConsumerPhone(payload.phone);
 if(!phone||payload.territory!=='PR'||!municipalities.includes(payload.municipality))return null;
 return {phone,municipality:payload.municipality,territory:'PR'};
}
