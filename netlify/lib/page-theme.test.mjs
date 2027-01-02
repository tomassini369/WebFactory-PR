import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {contrast} from '../../shared/page-custom.mjs';
import {cleanColor,fromTone,logoPalette,modeOf,pageTheme,toTone} from '../../shared/page-theme.mjs';
import {pageStyles} from '../../shared/page-styles.mjs';
import {styleTone} from '../../shared/page-tones.mjs';

const src=new URL('../../src/',import.meta.url),css=['trade-styles/','artist-genres/'].flatMap(folder=>readdirSync(new URL(folder,src)).filter(name=>name.endsWith('.css')).map(name=>readFileSync(new URL(folder+name,src),'utf8'))).join('');
const long=value=>{const v=value.trim().toLowerCase();return /^#[a-f\d]{3}$/.test(v)?'#'+[...v.slice(1)].map(part=>part+part).join(''):v};
const tokens=['ground','surface','raised','text','soft','border','control','accent','on-accent','accent-edge','link','focus','selection','shadow','glow','danger','good','warn'];
function readable({vars,tokens:t,derived},name){
  for(const key of tokens)assert.ok(t['--page-'+key],name+' has '+key);
  for(const at of ['--page-ground','--page-raised']){
    for(const ink of ['text','soft','link','danger','good','warn'])assert.ok(contrast(t['--page-'+ink],t[at])>=4.5,`${name}: ${ink} on ${at}`);
    for(const line of ['control','focus','accent-edge'])assert.ok(contrast(t['--page-'+line],t[at])>=3,`${name}: ${line} on ${at}`);
  }
  assert.ok(contrast(t['--page-on-accent'],t['--page-accent'])>=4.5,name+' button words');
  assert.ok(contrast(t['--page-text'],t['--page-selection'])>=4.5,name+' selection');
  if(derived){for(const at of ['--bg','--panel'])for(const ink of ['--ink','--soft'])assert.ok(contrast(vars[ink],vars[at])>=4.5,name+ink+at);assert.ok(contrast(vars['--on'],vars['--accent'])>=4.5,name);assert.ok(contrast(vars['--on-second'],vars['--second'])>=4.5,name)}
}
test('every style on the list takes its colours from the shared variables, and the list of tones matches its CSS',()=>{
  for(const style of pageStyles){
    const tone=styleTone(style.id),value=key=>long(css.match(new RegExp(`\\.ag-${style.id}(?![\\w-])[^{}]*\\{[^}]*--${key}:([^;}]+)`))?.[1]||'');
    assert.deepEqual(tone,{bg:value('bg'),second:value('second')},style.id);assert.equal(value('accent'),style.colors.accent,style.id);
  }
});
test('every style reads well in light and in dark, also with difficult colours',()=>{
  for(const style of pageStyles){
    const tone={...styleTone(style.id),accent:style.colors.accent};
    for(const asked of ['light','dark']){
      const theme=pageTheme({tone,asked});readable(theme,style.id+' '+asked);assert.equal(theme.mode,asked);
      if(theme.derived)assert.equal(modeOf(theme.vars['--bg']),asked,style.id);
      // The mode a style was drawn in is the approved design, untouched.
      else assert.deepEqual(theme.vars,{});
      for(const button of ['#ffffff','#000000','#fff59d','#ff641f','#808080'])readable(pageTheme({tone,own:{button},asked}),style.id+' '+asked+' '+button);
    }
    assert.deepEqual(pageTheme({tone}).vars,{},'nothing chosen, nothing changed');
  }
});
test('the owner’s colours hold in both modes and keep their hue',()=>{
  for(const main of ['#faf9f6','#0a0a0a','#1b3fae','#ffd23f','#b0124f','#2e8b57','#808080','#ffffff','#000000'])for(const second of [undefined,'#e9e8e5','#5b2a86','#ffe14a'])for(const button of ['#ff641f','#ffffff','#000000','#fff59d'])for(const asked of ['light','dark']){
    const theme=pageTheme({tone:{bg:'#f6efe0',second:'#14304f',accent:'#c4202d'},own:{main,second,button},asked}),name=[main,second,button,asked].join(' ');
    readable(theme,name);if(!theme.derived)assert.equal(theme.vars['--bg'],main,name);
    const was=toTone(main),is=toTone(theme.vars['--bg']);
    if(theme.derived&&was.c>.05)assert.ok(Math.abs(Math.atan2(Math.sin(was.h-is.h),Math.cos(was.h-is.h)))<.5,name+' keeps its hue');
  }
});
test('the Distrito Fade example: ivory and graphite with the same accent',()=>{
  const own={main:'#faf9f6',second:'#e9e8e5',button:'#ff641f'},tone={bg:'#f6efe0',second:'#14304f',accent:'#c4202d'};
  const light=pageTheme({tone,own,asked:'light'}),dark=pageTheme({tone,own,asked:'dark'});
  assert.deepEqual([light.vars['--bg'],light.vars['--second'],light.vars['--accent']],['#faf9f6','#e9e8e5','#ff641f']);
  assert.deepEqual([dark.vars['--bg'],dark.vars['--second'],dark.vars['--ink'],dark.vars['--accent'],dark.vars['--on']],['#0a0a0a','#1c1c1e','#f5f5f5','#ff641f','#101010']);
  assert.equal(pageTheme({tone,asked:'dark'}).vars['--accent'],'#c4202d','another business keeps its own accent');
});
test('the same choices always give the same colours, and a weak accent is explained',()=>{
  const input={tone:{bg:'#ffffff',second:'#111111',accent:'#3c86f6'},own:{button:'#fff59d',main:'#ffffff'},asked:'light'};
  assert.deepEqual(pageTheme(input),pageTheme(structuredClone(input)));
  assert.ok(pageTheme(input).notes.length);assert.deepEqual(pageTheme({...input,own:{button:'#0a46c4'}}).notes,[]);
});
test('colour codes are checked and conversions come back to the same colour',()=>{
  assert.deepEqual(['#0AF','0099ff',' #0099FF ','blue','#12345','url(x)','#fff;}',null].map(cleanColor),['#00aaff','#0099ff','#0099ff','','','','','']);
  for(const color of ['#ff641f','#0a46c4','#808080','#3ee6c1'])assert.ok([1,3,5].every(at=>Math.abs(parseInt(color.slice(at,at+2),16)-parseInt(fromTone(toTone(color)).slice(at,at+2),16))<=1),color);
});
test('a logo gives an editable proposal from its pixels',()=>{
  const paint=rows=>rows.flatMap(([count,...rgba])=>Array.from({length:count},()=>rgba)).flat();
  const clear=logoPalette(paint([[500,255,255,255,255],[300,20,30,60,255],[120,255,100,31,255]]));
  assert.ok(contrast(clear.button,'#ff641f')<1.1);assert.equal(clear.second,'#141e3c');assert.equal(clear.unsure,false);
  assert.equal(logoPalette(paint([[200,200,30,30,255],[190,30,60,200,255]])).unsure,true);
  assert.equal(logoPalette(paint([[300,10,10,10,255]])).unsure,true,'a black logo keeps a single colour and asks');
  assert.equal(logoPalette(paint([[300,255,255,255,255],[50,0,0,0,0]])),undefined);
});
