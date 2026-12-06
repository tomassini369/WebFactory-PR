// Double hyphens are reserved by the site's slug validator, so the fallback
// for legacy slugs cannot collide with a normal business address.
const zone = 'webfactorypr.com'
const infrastructure = new Set(['www','mail','smtp','imap','pop','ftp','admin','api','auth','support','status','mcp','autodiscover','webmail','cdn','assets'])
export const marketplacePreview = host => host === 'deploy-preview-154--webfactorypr.netlify.app'
export const netlifyPreview = host => /^deploy-preview-\d+--webfactorypr\.netlify\.app$/.test(host)
export function addressLabel(slug,siteId,host){
  if(marketplacePreview(host) && siteId==='site-qa-marketplace-152' && slug==='faro-norte-qa-152')return 'faronorte'
  if(typeof slug==='string' && slug.length<=63 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && !infrastructure.has(slug))return slug
  return typeof siteId==='string' && /^[a-z0-9](?:[a-z0-9-]{0,57}[a-z0-9])?$/.test(siteId)?'wf--'+siteId:null
}
export function businessAddress(origin,slug,siteId,enabled=false){
  const {hostname}=new URL(origin),label=addressLabel(slug,siteId,hostname)
  if(label && netlifyPreview(hostname))return origin+'/visitar/'+label
  if(label && enabled && [zone,'www.'+zone].includes(hostname))return 'https://'+label+'.'+zone+'/'
  return origin+'/sites/'+encodeURIComponent(slug)
}
export function businessHost(host){
  if(!host.endsWith('.'+zone))return null
  const label=host.slice(0,-zone.length-1)
  return /^[a-z0-9-]{1,63}$/.test(label)&&!infrastructure.has(label)?label:null
}
