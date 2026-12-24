import {getDeployStore,getStore} from '@netlify/blobs';

// Source archives never enter the client asset, public media, or native
// resource stores. Deploy-preview imports cannot modify production imports.
export function templateImportStore(){
 return globalThis.Netlify?.context?.deploy?.context==='production'
  ?getStore('webfactory-template-quarantine',{consistency:'strong'})
  :getDeployStore('webfactory-template-quarantine',{consistency:'strong'});
}
