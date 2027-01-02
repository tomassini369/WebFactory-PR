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
  // Preserve walk-in IDs for POS and kiosk. The published storefront hides products.
  const minutes={'barber-corte':30,'barber-corte-barba':45,'barber-ninos':30,'barber-barba':15,'barber-cerquillo':15};
  const appointments=new Map();
  if(site.features.products===false && site.features.services && site.features.bookings){
    for(const item of [...catalog]){
      if(item.type!=='product'||item.requiresAppointment||!Object.hasOwn(minutes,item.id))continue;
      const id=item.id+'-reserva';
      if(catalog.some(row=>row.id===id))continue;
      appointments.set(item.id,id);
      catalog.push({...item,id,type:'service',requiresAppointment:true,duration:minutes[item.id],inventory:null});
      item.nameEs=(item.nameEs||item.name)+' · Sin cita';
      item.nameEn=(item.nameEn||item.name)+' · Walk-in';
    }
  }
  const features={...site.features,calls:Boolean(site.business.phone)};
  if(appointments.size){
    features.products=true;
    catalog.sort((a,b)=>Number(!!b.requiresAppointment)-Number(!!a.requiresAppointment));
  }
  const business=pick(site.business,'name nameEn nameEs category description descriptionEn descriptionEs policies address mapsUrl phone whatsapp email instagram facebook x hiddenSections galleryLayout socialLinks');
  const photos=[...new Set(catalog.map(item=>item.imageAssetKey))];
  business.heroAssetKey=photos[0];
  business.aboutAssetKeys=photos.slice(1,3);
  business.galleryAssetKeys=photos;
  business.locations=site.business.locations.map(location=>({...pick(location,'id name address phone mapsUrl hours'),active:true}));
  const employees=site.employees.map(person=>({...pick(person,'id name role roleEn roleEs serviceIds locationIds'),serviceIds:person.serviceIds.map(id=>appointments.get(id)||id),active:true,schedule:site.hours,timeOff:[],calendarId:''}));
  return {images,site:{siteId,slug,business:{...business,slug},design:site.design,features,hours:site.hours,
    catalog,employees,settings:pick(site.settings,'timezone teamBookingEnabled waitlistEnabled fulfillment')}};
}
