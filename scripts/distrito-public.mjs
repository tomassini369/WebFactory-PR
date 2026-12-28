// Read only the published storefront. Never access production storage or credentials.
const origin='https://webfactorypr.com';
const sourceId='site-05330849-222a-439e-a48d-fa7b302e149c';
const slug='distrito-fade';
const siteId='site-preview-distrito-fade';
const pick=(object,fields)=>Object.fromEntries(fields.split(' ').filter(k=>Object.hasOwn(object,k)).map(k=>[k,object[k]]));

export async function loadDistritoPublic(fetcher=fetch){
  const read=async path=>{
    const response=await fetcher(new URL(path,origin),{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(18000)});
    if(!response.ok)throw Error('Distrito Fade public resource unavailable: '+response.status);
    return response;
  };
  const {site}=await (await read('/.netlify/functions/public-client-site?slug='+slug)).json();
  if(site?.siteId!==sourceId||site.slug!==slug||site.business?.name!=='Distrito Fade'||!site.catalog?.length)
    throw Error('Unexpected Distrito Fade storefront');
  const images=new Map();
  const catalog=await Promise.all(site.catalog.map(async (item,index)=>{
    const url=new URL(item.imageUrl,origin);
    const key=url.searchParams.get('key')||'';
    if(url.origin!==origin||url.pathname!=='/.netlify/functions/client-asset'||url.searchParams.get('siteId')!==sourceId||
      !key.startsWith('sites/'+sourceId+'/mcp-')||!key.endsWith('.webp'))throw Error('Unexpected public catalog image');
    const response=await read('/.netlify/functions/client-asset?'+new URLSearchParams({siteId:sourceId,key}));
    const bytes=Buffer.from(await response.arrayBuffer());
    if(bytes.length>8388608||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP')
      throw Error('Invalid Distrito Fade image');
    const imageAssetKey='sites/'+siteId+'/catalog/distrito-'+index+'.webp';
    images.set(imageAssetKey,bytes);
    return {...pick(item,'id type name nameEn nameEs description descriptionEn descriptionEs price active inventory requiresAppointment duration'),imageAssetKey,taxable:true};
  }));
  const business=pick(site.business,'name nameEn nameEs category description descriptionEn descriptionEs policies address mapsUrl phone whatsapp email instagram facebook x hiddenSections galleryLayout socialLinks');
  business.locations=site.business.locations.map(location=>({...pick(location,'id name address phone mapsUrl hours'),active:true}));
  const employees=site.employees.map(person=>({...pick(person,'id name role roleEn roleEs serviceIds locationIds'),active:true,schedule:site.hours,timeOff:[],calendarId:''}));
  return {images,site:{siteId,slug,business:{...business,slug},design:site.design,features:site.features,hours:site.hours,
    catalog,employees,settings:pick(site.settings,'timezone teamBookingEnabled waitlistEnabled fulfillment')}};
}
