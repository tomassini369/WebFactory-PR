import crypto from 'node:crypto';
import {admin,requestPasswordRecovery} from '@netlify/identity';
import {assertSameOrigin,errorResponse,isPlatformAdmin,requirePlatformAdmin} from '../lib/client-auth.mjs';
import {authJson,readAuthPayload} from '../lib/auth-gateway.mjs';
import {normalizeEmail} from '../lib/client-store.mjs';
import {validEmail} from '../lib/platform-utils.mjs';
import {findIdentity} from '../lib/confirmation-email.mjs';
import {emailConfigured,sendEmail} from '../lib/email.mjs';
import {renderTeamInvitationEmail} from '../lib/platform-email-template.mjs';
import {listStaff,platformHistory,platformStaffStore,recordPlatformAction,requireSecondFactorOf,staffKey} from '../lib/platform-staff.mjs';
import {platformAreas} from '../../shared/platform-areas.mjs';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const view=row=>({id:staffKey(row.userId).slice(6,-5),email:row.email,areas:row.areas,revision:row.revision,addedAt:row.addedAt,addedBy:row.addedBy});
/** Only the platform owner sees the team and decides what each person may do. */
export function createPlatformTeamHandler({authorize=requirePlatformAdmin,getStore=platformStaffStore,findUser=findIdentity,createUser=input=>admin.createUser(input),startPassword=requestPasswordRecovery,configured=emailConfigured,send=sendEmail,secure=requireSecondFactorOf,clock=Date.now}={}){return async req=>{
 try{
  if(!['GET','POST'].includes(req.method))return new Response(null,{status:405,headers:{Allow:'GET, POST','Cache-Control':'no-store'}});
  assertSameOrigin(req);const actor=await authorize(),store=getStore();
  const answer=async extra=>{const [people,history]=await Promise.all([listStaff(store),platformHistory(store,clock())]);return authJson({ok:true,people:people.map(view),history,...extra})};
  if(req.method==='GET')return answer();
  const input=await readAuthPayload(req),record=(action,target,areas)=>recordPlatformAction(actor,action,target,{store:()=>store,clock,areas}),lang=input.lang==='en'?'en':'es';
  // Access never depends on the email: a failed one is reported, and can be sent again.
  const invite=async(email,areas,created)=>{
   try{
    await send({category:'team',to:email,language:lang,...renderTeamInvitationEmail({url:new URL('/webfactory-admin/',req.url).href,areas,created,language:lang})});
    if(created)await startPassword(email);
    return true;
   }catch{return false}
  };
  if(input.action==='add'){
   const email=normalizeEmail(input.email),areas=platformAreas(input.areas);
   if(!validEmail(email))throw fail('Write a valid email. / Escribe un email válido.');
   if(!areas)throw fail('Choose at least one permission. / Marca al menos un permiso.');
   if(isPlatformAdmin({email})||email===normalizeEmail(actor.email))throw fail('This account already has full access. / Esta cuenta ya tiene acceso completo.',409);
   if(!configured())throw fail('Email is not ready, so the invitation cannot be sent. / El correo no está listo, así que no se puede enviar la invitación.',503);
   let person=await findUser(email),created=false;
   if(person&&isPlatformAdmin(person))throw fail('This account already has full access. / Esta cuenta ya tiene acceso completo.',409);
   // An unconfirmed account may belong to someone who only typed this address.
   if(person&&!person.confirmedAt)throw fail('This person has an account without a confirmed email. Ask them to confirm it first. / Esta persona tiene una cuenta con el email sin confirmar. Pídele que lo confirme primero.',409);
   if(!person){person=await createUser({email,password:crypto.randomBytes(48).toString('base64url'),data:{role:'client',app_metadata:{roles:['client']}}});created=true}
   if(!person?.id)throw fail('The account could not be prepared. / No se pudo preparar la cuenta.',503);
   await secure(person);
   const at=new Date(clock()).toISOString(),saved=await store.setJSON(staffKey(person.id),{userId:person.id,email,areas,revision:1,addedAt:at,addedBy:actor.email||'',newAccount:created},{onlyIfNew:true});
   if(!saved.modified)throw fail('This person is already on the team. / Esta persona ya está en el equipo.',409);
   await record('team.add',email,areas);
   return answer({invited:await invite(email,areas,created)});
  }
  if(!['update','remove','resend'].includes(input.action)||typeof input.id!=='string'||!/^[a-f0-9]{64}$/.test(input.id))throw fail('Invalid request.');
  const key=`staff/${input.id}.json`,saved=await store.getWithMetadata(key,{type:'json'}),row=saved?.data;
  if(!row)throw fail('This person is no longer on the team. / Esta persona ya no está en el equipo.',404);
  if(input.action==='remove'){
   // Removing wins over any change made elsewhere: it always takes access away.
   await store.delete(key);await record('team.remove',row.email);return answer();
  }
  if(input.action==='resend')return answer({invited:await invite(row.email,row.areas,row.newAccount===true)});
  const areas=platformAreas(input.areas);
  if(!areas)throw fail('Choose at least one permission. / Marca al menos un permiso.');
  if(input.revision!==row.revision)throw fail('This person’s permissions changed. Reload and try again. / Los permisos de esta persona cambiaron. Recarga e intenta otra vez.',409);
  if(!saved.etag)throw fail('Try again later. / Intenta más tarde.',503);
  const result=await store.setJSON(key,{...row,areas,revision:row.revision+1,updatedAt:new Date(clock()).toISOString(),updatedBy:actor.email||''},{onlyIfMatch:saved.etag});
  if(!result.modified)throw fail('This person’s permissions changed. Reload and try again. / Los permisos de esta persona cambiaron. Recarga e intenta otra vez.',409);
  await record('team.update',row.email,areas);
  return answer();
 }catch(error){return errorResponse(error)}
}}
export default createPlatformTeamHandler();
export const config={rateLimit:{windowLimit:30,windowSize:60,aggregateBy:['ip']}};
