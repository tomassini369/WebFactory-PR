import {createECDH} from 'node:crypto';
import {getDeployStore} from '@netlify/blobs';

// Only the owner-approved review branch gets fresh VAPID test keys. The runtime
// reads them from this specific deploy's store. Production settings are untouched.
export async function seedMarketplacePreviewPush(env=process.env,store=getDeployStore){
 if(env.CONTEXT!=='deploy-preview'||env.REVIEW_ID!=='154'||(env.HEAD||env.BRANCH)!=='feat/marketplace-social-layout')return false;
 const ecdh=createECDH('prime256v1');
 ecdh.generateKeys();
 const privateKey=Buffer.alloc(32),raw=ecdh.getPrivateKey();
 raw.copy(privateKey,privateKey.length-raw.length);
 const keys={
  publicKey:ecdh.getPublicKey().toString('base64url'),
  privateKey:privateKey.toString('base64url'),
  subject:'https://deploy-preview-154--webfactorypr.netlify.app'
 };
 await store('webfactory-preview-notifications',{consistency:'strong'}).setJSON('marketplace-push.json',keys,{onlyIfNew:true});
 return true;
}
