import {alertStore,reviewFailures} from '../lib/error-alerts.mjs';
import {sendEmail} from '../lib/email.mjs';
import {renderTextEmail} from '../lib/email-design.mjs';
import {publicBaseUrl} from '../lib/platform-utils.mjs';
const env=name=>globalThis.Netlify?.env?.get(name)||'';
export default async(_req,context)=>{
 if(context.deploy?.context!=='production'||!context.deploy?.published)return;
 const send=({to,actions,...email})=>{const {subject,text,html}=renderTextEmail({...email,actions});return sendEmail({category:'support',to,subject,text,html,language:'es',timeoutMs:8000})};
 try{console.log('error-alerts',JSON.stringify(await reviewFailures({store:alertStore(),send,to:env('WEBFACTORY_ADMIN_EMAIL')||env('WEBFACTORY_ORDER_EMAIL'),url:`${publicBaseUrl()}/webfactory-admin`})))}
 catch{console.error('error-alerts',{status:500});throw new Error('Error alerts could not be reviewed.')}
};
export const config={schedule:'*/10 * * * *'};
