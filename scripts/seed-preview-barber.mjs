import {loadDistritoPublic} from './distrito-public.mjs';
// Create an owner-requested sample in this preview's own stores only.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {buildPreviewStore} from '../netlify/lib/preview-store.mjs';
import {memberIndexKey, currentIndexedSites, repairMemberIndex} from '../netlify/lib/member-index.mjs';
import {validateKioskAppearance} from '../netlify/lib/kiosk-skins.mjs';

export const fixtureSiteId='site-preview-faro-norte';
const fixtureRoot=new URL('../preview/fixtures/faro-norte/',import.meta.url);
function previewOwner(env) {
  if (env.CONTEXT !== 'deploy-preview' || !/^[1-9]\d*$/.test(env.REVIEW_ID || '')) return '';
  // Reuse the existing QA identity while migrating older Netlify configuration.
  return env.WF_PREVIEW_QA_OWNER_EMAIL || env.WF_PR160_QA_OWNER_EMAIL ||
    env.WF_PREVIEW_TEST_OWNER_EMAIL || env.WF_PR154_MARKETPLACE_FIXTURE_OWNER_EMAIL || '';
}

function legacySandbox(env) {
  return env.REVIEW_ID === '125' && (env.HEAD || env.BRANCH) === 'feat/kiosk-skin-engine'
    && env.WF_PREVIEW_TEST_BUSINESS === 'faro-norte-v1';
}

export function previewBarberEnabled(env) {
  return Boolean(previewOwner(env));
}
export async function previewBarberData(ownerEmail,accountId='',now=new Date()){
  const email=String(ownerEmail||'').trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.endsWith('.invalid'))throw new Error('Configure the existing preview owner email.');
  if(accountId&&!/^acct_[A-Za-z0-9]+$/.test(accountId))throw new Error('Invalid sandbox merchant.');
  const draft=JSON.parse(await readFile(new URL('builder-draft.json',fixtureRoot),'utf8'));
  const template=JSON.parse(await readFile(new URL('kiosk-configuration.json',fixtureRoot),'utf8'));
  const assetKey=name=>`sites/${fixtureSiteId}/faro-norte/${name}.webp`;
  const backgroundKey=`sites/${fixtureSiteId}/kiosk-backgrounds/67a395f5-f756-4f44-b774-f18b75bbcd7d.webp`;
  const locationId='arecibo-preview';
  const createdAt=now.toISOString();
  const site={siteId:fixtureSiteId,slug:draft.business.slug,status:'active',revision:1,createdAt,updatedAt:createdAt,
    previewFixture:'faro-norte-v1',members:[{email,role:'owner'}],
    business:{...draft.business,email:'faro-norte@example.invalid',contactName:'Equipo de pruebas WebFactory PR',logoAssetKey:assetKey('logo'),heroAssetKey:assetKey('logo'),galleryAssetKeys:[],
      locations:[{id:locationId,name:'Arecibo · PRUEBAS',active:true,address:'Arecibo, Puerto Rico · punto ficticio de prueba (no visitar)',phone:'',mapsUrl:'https://maps.google.com/?q=18.47,-66.73',hours:draft.hours}]},
    design:{...draft.design,mode:'template_base',templateCategory:'Barber',templateName:'Northline Barber Studio',templateRoute:'/templates/northline-barber',preserveTemplateStructure:true},
    features:draft.features,hours:draft.hours,
    catalog:draft.catalog.map(item=>({...item,active:true,bufferMinutes:5,taxable:item.taxable!==false,imageAssetKey:assetKey(item.imageName.replace('.webp',''))})),
    employees:draft.team.map(member=>({...member,active:true,calendarId:'',dailyLimit:12,schedule:draft.hours,timeOff:[],locationIds:[locationId]})),
    paymentRules:{...draft.payments,stripeConnectedAccountId:accountId,stripeCapabilityStatus:accountId?'active':'not_started'},
    // Owner-requested IVU test baseline; fictional services inherit the configured rate.
    taxConfig:{enabled:true,stateRate:10.5,municipalRate:1,defaultTaxable:true,pricesIncludeTax:false},
    settings:{locale:'es',timezone:'America/Puerto_Rico',currency:'usd'},
    googleCalendar:{connected:false,calendarEmail:'',employeeCalendars:{}},
    businessEmail:{provider:'',connected:false,connectedEmail:''},
    servicePlan:{code:'preview-fixture',name:'Barbería de pruebas · Preview',billingModel:'complimentary',subscriptionStatus:'complimentary',fixtureOnly:true},
  };
  const appearance=validateKioskAppearance({...template.appearance,backgroundAssetKey:backgroundKey},fixtureSiteId);
  const configuration={...template,appearance,devices:[],operations:{cashierEnabled:true,displayEnabled:true,profile:'barber',revision:1},
    appearancePresets:[{id:'faro-norte-original',name:'Faro Norte · Glass',appearance}],
    backgroundAssets:[{key:backgroundKey,name:'Faro Norte · Logo',size:0}],updatedAt:now.getTime(),updatedBy:'preview-build'};
  return {site,configuration,assetKey,backgroundKey,email};
}


// Mirror only the public catalog. Keep the deploy's QA owner and isolated stores.
export async function distritoFadePreview(ownerEmail,accountId='',now=new Date()){
  const data=await previewBarberData(ownerEmail,accountId,now);
  const {site,configuration}=data;
  const name='Distrito Fade';
  site.slug='distrito-fade';
  site.previewFixture='distrito-fade-v1';
  Object.assign(site.business,{name,nameEs:name,nameEn:name,slug:site.slug,email:'distrito-fade@example.invalid',
    logoAssetKey:'',heroAssetKey:'',logoAssetName:'',logoAssetType:''});
  site.business.locations[0].name=name;
  site.catalog=[
    ['fade','Corte regular / Fade','Haircut / Fade',25,'corte-clasico'],
    ['corte-barba','Corte y barba','Haircut and beard',30,'corte-barba'],
    ['corte-nino','Corte de niño','Kids haircut',20],
    ['barba','Arreglo de barba','Beard grooming',15,'barba'],
    ['cerquillo','Cerquillo / Refinado','Lineup / Touch-up',15],
  ].map(([id,nameEs,nameEn,price,image])=>({id,name:nameEs,nameEs,nameEn,type:'product',active:true,
    price,taxable:true,requiresAppointment:false,imageAssetKey:image?data.assetKey(image):''}));
  site.employees=site.employees.map(person=>({...person,serviceIds:[]}));
  site.paymentRules.methods.stripe=Boolean(accountId);
  site.paymentRules.productPayment=accountId?'online':'in_person';
  configuration.appearance=validateKioskAppearance({...configuration.appearance,colorMode:'gradient',
    backgroundAssetKey:'',welcomeText:name,gradientFrom:'#23242b',gradientTo:'#111216'},site.siteId);
  configuration.appearancePresets=[{id:'distrito-fade',name,appearance:configuration.appearance}];
  configuration.backgroundAssets=[];
  return data;
}

export async function seedPreviewBarber({env=process.env,store=buildPreviewStore,readPublic=loadDistritoPublic,loadAsset=name=>readFile(new URL(`images/${name}.webp`,fixtureRoot)),now=new Date()}={}){
  if(!previewBarberEnabled(env))return {seeded:false,reason:'disabled'};
  const branch=env.HEAD||env.BRANCH;
  const distrito=(env.REVIEW_ID==='180' && branch==='preview/stage-b2-kitchen-stations') ||
    (env.REVIEW_ID==='181' && branch==='feat/commercial-landing-day-in-business');
  const sandbox=legacySandbox(env)||(distrito&&/^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY||''));
  const build=distrito?distritoFadePreview:previewBarberData;
  const {site,configuration,assetKey,backgroundKey,email}=await build(
    previewOwner(env), sandbox ? env.WF_PREVIEW_STRIPE_ACCOUNT || '' : '', now);
  let photos;
  if(distrito){
    const published=await readPublic();
    photos=published.images;
    Object.assign(site,published.site,{settings:{...site.settings,...published.site.settings}});
    configuration.appearance=validateKioskAppearance({...configuration.appearance,primary:site.design.primary,secondary:site.design.secondary},site.siteId);
    configuration.appearancePresets[0].appearance=configuration.appearance;
  }
  const id=site.siteId;
  // No production store, Identity creation, OAuth tokens, payments or seeded paid bookings.
  const sites=store('webfactory-client-sites',{consistency:'strong'});
  const assets=store('webfactory-client-assets',{consistency:'strong'});
  const commerce=store('webfactory-client-commerce',{consistency:'strong'});
  const existing=await sites.get(`sites/${id}.json`,{type:'json'});
  if(existing&&(existing.previewFixture!==site.previewFixture||!existing.members?.some(m=>m.email===email&&m.role==='owner')))throw new Error('Preview fixture ownership conflict.');
  const slugKey=`slugs/${site.slug}.json`,slug=await sites.get(slugKey,{type:'json'});
  if(slug&&slug.siteId!==id)throw new Error('Preview fixture slug conflict.');
  if(!existing){
    if(distrito){
      for(const [key,bytes] of photos){
        const metadata={contentType:'image/webp',originalName:key.split('/').pop(),size:bytes.length,fixtureOnly:true};
        await assets.set(key,bytes,{metadata,onlyIfNew:true});
      }
    }else for(const name of ['logo','corte-clasico','corte-barba','barba','ritual-toalla']){
      const bytes=await loadAsset(name);
      const metadata={contentType:'image/webp',originalName:`${name}.webp`,size:bytes.length,fixtureOnly:true};
      await assets.set(assetKey(name),bytes,{metadata,onlyIfNew:true});
      if(name==='logo'){
        await assets.set(backgroundKey,bytes,{metadata:{...metadata,kioskBackground:true},onlyIfNew:true});
        configuration.backgroundAssets[0].size=bytes.length;
      }
    }
    await commerce.setJSON(`${id}/pos-kiosk/config.json`,configuration,{onlyIfNew:true});
    const saved=await sites.setJSON(`sites/${id}.json`,site,{onlyIfNew:true});
    if(!saved.modified)throw new Error('Preview fixture changed during creation.');
  }
  await sites.setJSON(slugKey,{siteId:id,slug:site.slug},{onlyIfNew:true});
  await sites.setJSON(memberIndexKey(email,id),{siteId:id,email,revision:Number(existing?.revision||1),active:true,role:'owner'},{onlyIfNew:true});
  const isLinked = async () => (await currentIndexedSites(sites,email)).some(row=>row.siteId===id);
  if (!await isLinked()) {
    await repairMemberIndex(sites,id,email);
    if (!await isLinked()) throw new Error('Preview owner membership unavailable.');
  }
  return {seeded:!existing,siteId:id,slug:site.slug,services:site.catalog.length,appearance:configuration.appearance.skinId};
}

export async function runPreviewBarberBuild(){
  const result=await seedPreviewBarber();
  console.log('Preview barber fixture:',JSON.stringify(result));
  if(process.env.CONTEXT==='deploy-preview'&&process.env.REVIEW_ID==='125'){
    const report={...result,context:process.env.CONTEXT,branch:process.env.HEAD||process.env.BRANCH||'',reviewId:process.env.REVIEW_ID,enabled:process.env.WF_PREVIEW_TEST_BUSINESS==='faro-norte-v1'};
    await mkdir('dist/design-preview',{recursive:true});
    await writeFile('dist/design-preview/faro-norte-status.json',JSON.stringify(report));
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await runPreviewBarberBuild();
