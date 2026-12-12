import {clientCommerceStore} from '../lib/client-store.mjs';
import {runChatRetention} from '../lib/marketplace-chat-retention.mjs';

// No public HTTP route. Preview verification uses in-memory stores and does not
// delete live records. Deploying a PR cannot enable the production scheduler.
export default async function handler(){
 if(globalThis.Netlify?.context?.deploy?.context!=='production')return;
 console.log('Marketplace chat retention',await runChatRetention(clientCommerceStore()));
}
export const config={schedule:'@hourly'};
