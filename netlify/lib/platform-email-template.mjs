import {membershipTrialDays} from '../../shared/membership-plans.mjs';
import { emailBrand, emailButton, emailParagraph, renderEmailLayout, renderTextEmail } from './email-design.mjs';
import { publicBaseUrl } from './platform-utils.mjs';

export function renderInvitationEmail({kind = 'trial', builderUrl, language = 'en'}) {
  const es=language==='es',trial=kind==='trial',brand=emailBrand();
  const trialDays=membershipTrialDays;
  const title=trial?(es?`Tu invitación a probar WebFactory por ${trialDays} días`:`Your WebFactory ${trialDays}-day trial invitation`):(es?'Tu acceso de cortesía a WebFactory':'Your complimentary WebFactory access');
  const intro=trial?(es?`Te invitamos a crear tu página y comenzar una prueba gratuita de WebFactory por ${trialDays} días.`:`You have been invited to build your website and start a free ${trialDays}-day WebFactory trial.`):(es?'Te invitamos a crear tu página de WebFactory con acceso de cortesía.':'You have been invited to create a WebFactory website with complimentary access.');
  const label=es?'Abrir mi Builder privado':'Open my private Builder';
  const details=trial?(es?'No necesitas tarjeta. La prueba comienza cuando la actives en tu portal después de configurar el negocio.':'No card is required. Your trial starts when you activate it from your client portal after setup.') : '';
  const expiration=es?'Esta invitación vence en 30 días.':'This invitation expires in 30 days.';
  return {subject:title,text:[intro,`${label}: ${builderUrl}`,details,expiration].filter(Boolean).join('\n\n'),html:renderEmailLayout({brand,language,title,bodyHtml:emailParagraph(intro)+emailButton(brand,builderUrl,label)+(details?emailParagraph(details):'')+emailParagraph(expiration)})};
}

const AREA_NAMES={support:['Soporte','Support'],moderation:['Moderación','Moderation'],finance:['Finanzas','Finance']};
export function renderTeamInvitationEmail({url,areas,created,language='es'}) {
  const es=language==='es',brand=emailBrand(),names=areas.map(area=>AREA_NAMES[area][es?0:1]).join(', ');
  const title=es?'Te añadieron al equipo de WebFactory':'You were added to the WebFactory team';
  const intro=es?`Ya puedes entrar al portal del equipo. Tus permisos: ${names}.`:`You can now enter the team portal. Your permissions: ${names}.`;
  const how=created?(es?'Recibirás otro correo para crear tu contraseña. Ábrelo primero.':'You will receive another email to create your password. Open it first.'):(es?'Entra con la contraseña que ya usas en WebFactory.':'Sign in with the password you already use in WebFactory.');
  const safety=es?'Al entrar te pediremos configurar la verificación en dos pasos. Si no esperabas este correo, ignóralo.':'When you sign in we will ask you to set up two-step verification. If you did not expect this email, ignore it.';
  const label=es?'Abrir el portal del equipo':'Open the team portal';
  return {subject:title,text:[intro,how,`${label}: ${url}`,safety].join('\n\n'),html:renderEmailLayout({brand,language,title,bodyHtml:emailParagraph(intro)+emailParagraph(how)+emailButton(brand,url,label)+emailParagraph(safety)})};
}

export function renderSecurityResetEmail({requestId, at}) {
  const subject='WebFactory PR: Authenticator restablecido / Authenticator reset';
  const text=`Tu Authenticator de WebFactory PR se restableció tras una solicitud de recuperación verificada. Inicia sesión nuevamente y configura un nuevo Authenticator, o usa una passkey existente. Los códigos de recuperación anteriores ya no son válidos. Si no solicitaste este cambio, contacta support@webfactorypr.com inmediatamente.\n\nYour WebFactory PR Authenticator was reset after a verified recovery request. Sign in again and configure a new Authenticator, or use an existing passkey. Previous recovery codes are invalid. If you did not request this, contact support@webfactorypr.com immediately.\n\nReferencia / Reference: ${requestId}\nFecha / Date: ${at}`;
  return renderTextEmail({subject,text,language:'es',actions:[{url:`${publicBaseUrl()}/client-admin/`,label:'Abrir portal / Open portal'}]});
}
