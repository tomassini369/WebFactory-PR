import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {applyCustomize,cleanPageCustom,contrast,describePageFonts,keepWordsOnly,pageFonts,pagePalette,readCustomize,withPageCustom} from '../../shared/page-custom.mjs';
import {finishFactoryProposal,keepChosenDesign} from '../functions/builder-ai.mjs';
import {normalizeClientSection} from '../functions/client-admin.mjs';
import {sanitizeBuilderRequest} from './builder-request.mjs';

const all={second:'#223344',font:'script',corners:'round',title:'small',cover:'photo',side:'swap',motion:'off',texts:{headline:{en:'Since 1998',es:'Desde 1998'}}};
test('only named choices and checked values are saved',()=>{
  assert.deepEqual(cleanPageCustom(all),all);
  assert.equal(cleanPageCustom({second:'red;}body{display:none',font:'https://x.example/a.woff2',corners:'12px',cover:'object',css:'*{}',texts:{other:{en:'x'}}}),undefined);
  assert.deepEqual(cleanPageCustom({texts:{book:{es:'  Aparta\n<b>ya</b>  '}}}),{texts:{book:{en:'Aparta b ya /b',es:'Aparta b ya /b'}}});
  assert.equal(cleanPageCustom({texts:{book:{en:'x'.repeat(80)}}}).texts.book.en.length,28);
  assert.deepEqual(withPageCustom({a:1,custom:{font:'nope'}}),{a:1});
});
test('a request changes only what it names, and can be taken back',()=>{
  const start={pageStyle:'perla',primary:'#111111',secondary:'#222222',templateOverrides:[],custom:{font:'deco'}};
  let {design,hidden}=applyCustomize(start,['music'],readCustomize({main:'#FFF0F5',button:'#A01050',corners:'round',hide:['team'],texts:{book:['Save my spot','Aparta tu espacio']}}));
  assert.deepEqual([design.primary,design.secondary,design.templateOverrides],['#fff0f5','#a01050',['primary','secondary']]);
  assert.deepEqual(design.custom,{font:'deco',corners:'round',texts:{book:{en:'Save my spot',es:'Aparta tu espacio'}}});
  assert.deepEqual(hidden,['team','music']);
  ({design,hidden}=applyCustomize(design,hidden,readCustomize({corners:'style',show:['team']})));
  assert.equal(design.custom.corners,undefined);assert.equal(design.custom.font,'deco');assert.deepEqual(hidden,['music']);
  ({design,hidden}=applyCustomize(design,hidden,readCustomize({reset:['all']})));
  assert.deepEqual([design.custom,design.templateOverrides,hidden],[undefined,[],[]]);
  assert.deepEqual(keepWordsOnly({custom:all,templateOverrides:['primary']}),{templateOverrides:[],custom:{texts:all.texts}});
  assert.equal(readCustomize({font:'Comic',main:'blue',hide:['catalog'],reset:['site']}),undefined);
});
test('every palette stays readable, whatever colours the owner names',()=>{
  const some=['#000000','#ffffff','#ff0000','#00ff00','#0000ff','#ffff00','#808080','#767676','#ff69b4','#8a2be2','#00ced1','#f5f5dc','#d2691e','#2e8b57'];
  for(const main of some)for(const second of [undefined,...some])for(const button of some){
    const vars=pagePalette({main,second,button}),name=[main,second,button].join(' ');
    for(const ground of ['--bg','--panel'])for(const ink of ['--ink','--soft'])assert.ok(contrast(vars[ink],vars[ground])>=4.5,name+' '+ink+' on '+ground);
    assert.ok(contrast(vars['--on-second'],vars['--second'])>=4.5,name);assert.ok(contrast(vars['--on'],vars['--accent'])>=4.5,name);
    assert.ok(contrast(vars['--accent'],main)>=1.5,name+' button melts into the page');
  }
});
test('every letter on the list exists, and the list reaches the model',()=>{
  const css=readFileSync(new URL('../../src/page-custom.css',import.meta.url),'utf8');
  for(const font of pageFonts){
    const face=css.match(new RegExp(`font-family:'PF ${font.id}';font-weight:${font.weight};[^}]*url\\(\\./([^)]+)\\)`));
    assert.ok(face,font.id);assert.ok(existsSync(new URL('../../src/'+face[1],import.meta.url)),font.id);assert.ok(describePageFonts().includes(font.id+' ('));
  }
});
test('Factory AI can customize a template the owner chose, without touching the style on its own',async()=>{
  const current={business:{},design:{templateSlug:'north-barber',pageStyle:'navaja'}};
  const result=await finishFactoryProposal(keepChosenDesign({language:'es',reply:'Listo',design:{primary:'#ffffff',pageStyle:'linea'},customize:{main:'#ffe4ec',button:'#111111',font:'script',evil:'<script>'}}),current,{conversation:true});
  assert.deepEqual(result.customize,{main:'#ffe4ec',button:'#111111',font:'script'});
  assert.equal(result.design?.pageStyle,undefined,'the chosen style stays');
});
test('what the chat shows is saved with the order and survives a later save from the portal',()=>{
  const saved=sanitizeBuilderRequest({draftId:'a'.repeat(22),orderData:{business:{name:'La Casa',contactName:'QA',email:'qa@example.invalid',hiddenSections:['team','hero']},design:{templateSlug:'north-barber',pageStyle:'navaja',style:'Modern',primary:'#FFE4EC',secondary:'#111111',templateOverrides:['primary','secondary'],custom:{...all,css:'x'}},catalog:[{type:'product',name:'X',price:1}],payments:{methods:{inPerson:true}}}});
  assert.deepEqual(saved.design.custom,all);assert.deepEqual(saved.business.hiddenSections,['team']);assert.deepEqual(saved.design.templateOverrides,['primary','secondary']);
  const site={siteId:'s',design:saved.design,servicePlan:{subscriptionStatus:'active'}},user={email:'qa@example.invalid'},owner={role:'owner'};
  assert.deepEqual(normalizeClientSection(site,'design',{style:'Modern'},user,owner).custom,all);
  assert.equal(normalizeClientSection(site,'design',{style:'Modern',custom:undefined},user,owner).custom,undefined);
  assert.deepEqual(normalizeClientSection(site,'design',{style:'Modern',custom:{font:'rye',corners:'soft'}},user,owner).custom,{corners:'soft'});
});
