import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {UploadEngine,describe} from '../../src/liquid-upload/engine.mjs';
import {UploadPace} from '../../src/liquid-upload/upload.mjs';
function fixture(t,still){
 const previous={window:globalThis.window,document:globalThis.document,requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame};
 const frames=new Map();let seq=0,now=0;
 globalThis.window={matchMedia:()=>({matches:still})};
 globalThis.document={documentElement:{dataset:{wfTheme:'dark'}}};
 globalThis.requestAnimationFrame=fn=>{frames.set(++seq,fn);return seq};
 globalThis.cancelAnimationFrame=id=>frames.delete(id);
 t.after(()=>{for(const [key,value] of Object.entries(previous))if(value===undefined)delete globalThis[key];else globalThis[key]=value});
 const node=()=>({dataset:{},style:{},textContent:'',offsetWidth:130,files:[],attrs:{},disabled:false,clicks:0,
  setAttribute(k,v){this.attrs[k]=String(v)},getAttribute(k){return this.attrs[k]},addEventListener(){},removeEventListener(){},
  replaceChildren(){},matches(selector){return selector===':disabled'&&this.disabled},click(){this.clicks++},
  getBoundingClientRect(){return {width:424,left:0,top:0}},setPointerCapture(){},querySelector(){return node()}});

 const root=node(),parts=new Map();root.querySelector=key=>{if(!parts.has(key))parts.set(key,node());return parts.get(key)};
 const text={choose:()=> 'Choose',uploading:()=> 'Uploading',selected:()=> 'Selected',uploaded:()=> 'Uploaded',failed:()=> 'Failed'};
 const engine=new UploadEngine(root,{text});
 const advance=ms=>{const end=now+ms;while(now<end){now+=1000/60;const work=[...frames.values()];frames.clear();for(const fn of work)fn(now);assert.ok(frames.size<=1,'one animation frame loop only')}};
 const select=(name='project.zip')=>{engine.$.input.files=[{name}];engine.picked();engine.wake()};
 return {engine,root,advance,select,frames};
}
test('actual success is required for the green finish and percentage is supplied by transport',t=>{
 const {engine,root,select,advance,frames}=fixture(t,false);
 select();advance(2200);assert.equal(root.dataset.phase,'selected');assert.notEqual(root.dataset.done,'on');
 engine.setTransfer('uploading',.42);advance(1800);assert.equal(root.dataset.phase,'uploading');assert.equal(engine.$.pct.textContent,'42%');
 engine.setTransfer('uploading',null);advance(500);assert.equal(engine.v.po.v,0);
 engine.setTransfer('error');advance(500);assert.equal(root.dataset.phase,'failed');assert.notEqual(root.dataset.done,'on');
 select('retry.zip');engine.setTransfer('uploading',1);advance(4500);assert.notEqual(root.dataset.done,'on');assert.equal(engine.$.pct.textContent,'99%');
 engine.setTransfer('success');advance(4500);assert.equal(root.dataset.phase,'done');assert.equal(root.dataset.done,'on');assert.match(engine.$.live.textContent,/Uploaded: retry.zip/);
 engine.destroy();assert.equal(frames.size,0);
});
test('reduced-motion selection, verified success and a persistent accessible achievement',t=>{
 const {engine,root,advance,select}=fixture(t,true);
 select();advance(200);assert.equal(root.dataset.phase,'selected');
 engine.setTransfer('success');advance(300);assert.equal(root.dataset.phase,'done');assert.equal(root.dataset.done,'on');
 advance(1000);assert.equal(root.dataset.phase,'done');
 engine.destroy();
 assert.equal(describe('file.zip').label,'ZIP');assert.equal(describe('photo.jpeg').label,'JPEG');
});

const pointer=(x,y,id=1)=>({pointerId:id,isPrimary:true,button:0,clientX:x,clientY:y,preventDefault(){},stopPropagation(){}});
test('original idle paper floats only on screen and is restored after real success',t=>{
 const {engine,root,advance,select,frames}=fixture(t,false);
 assert.equal(engine.$.card.style.opacity,1);assert.equal(engine.$.badgeText.textContent,'PDF');
 assert.equal(engine.file.real,false);assert.equal(engine.file.blob,null);assert.equal(engine.$.name.textContent,'');
 const home=engine.$.card.style.transform;
 engine.inView=true;engine.wake();advance(400);assert.notEqual(engine.$.card.style.transform,home);
 engine.inView=false;advance(100);assert.equal(frames.size,0,'off-screen idle paper must not sustain an animation frame loop');
 select('actual.png');engine.setTransfer('success');advance(7500);assert.equal(root.dataset.phase,'done');
 advance(7200);assert.equal(root.dataset.phase,'idle');assert.equal(engine.$.card.style.opacity,1);
 assert.equal(engine.file.real,false);assert.equal(engine.$.badgeText.textContent,'PDF');
 engine.destroy();
});
test('dragging the illustrative paper opens the real chooser without an upload; cancellation and disabled input are safe',t=>{
 const {engine,root,advance,select}=fixture(t,true);
 engine.grab(pointer(194,-100));assert.equal(root.dataset.phase,'drag');
 engine.move(pointer(194,-180));engine.wake();advance(40);
 engine.letGo(pointer(194,-180));assert.equal(root.dataset.phase,'idle');assert.equal(engine.$.input.clicks,0);
 engine.grab(pointer(194,-100));engine.cancelDrag({pointerId:1});assert.equal(root.dataset.phase,'idle');
 engine.grab(pointer(194,-100));engine.move(pointer(194,35));engine.wake();advance(40);
 assert.equal(root.dataset.label,'release');
 engine.letGo(pointer(194,35));assert.equal(engine.$.input.clicks,1);
 advance(5000);assert.equal(root.dataset.phase,'idle');assert.equal(engine.file.real,false);
 assert.notEqual(root.dataset.done,'on');assert.equal(engine.$.input.files.length,0);
 engine.$.input.disabled=true;engine.grab(pointer(194,-100));engine.chooseRealFile();
 assert.equal(root.dataset.phase,'idle');assert.equal(engine.$.input.clicks,1);
 engine.$.input.disabled=false;engine.chooseRealFile();assert.equal(engine.$.input.clicks,2);
 select('real.zip');advance(150);assert.equal(root.dataset.phase,'selected');assert.equal(engine.file.name,'real.zip');
 assert.notEqual(root.dataset.done,'on');
 engine.destroy();
});

test('original six pushes and pauses are bounded by confirmed real transfer',()=>{
 const pace=new UploadPace(()=>.5);
 assert.deepEqual(pace.legs.map(leg=>leg.to),[.14,.28,.4,.55,.7,1]);
 assert.equal(pace.advance(500,.10),.10);
 assert.equal(pace.hasWork(.10),false);
 assert.equal(pace.advance(500,.10),.10,'a slow transfer cannot be visually overtaken');
 const next=pace.advance(20,.28);assert.ok(next>.10&&next<.14);
 assert.equal(pace.advance(1000,.28),.28);
 assert.equal(pace.hasWork(.28),false);
 const fast=new UploadPace(()=>.5);
 assert.ok(fast.advance(1000,1)>.4&&fast.advance(100,1)<.7);
 assert.ok(fast.hasWork(1),'even completed fast transfers retain the original paced ride');
 assert.equal(fast.advance(2000,1),1);
 assert.equal(fast.hasWork(1),false);
});

test('fast confirmed upload runs a full original ride instead of jumping to the finish',t=>{
 const {engine,root,select,advance}=fixture(t,false);
 select('quick.png');engine.setTransfer('success');
 advance(1950);
 assert.equal(root.dataset.phase,'uploading');
 const pct=Number.parseInt(engine.$.pct.textContent,10);
 assert.ok(pct>0&&pct<70,'visible intermediate progress after a sub-frame real transfer');
 assert.notEqual(root.dataset.done,'on');
 advance(1100);
 assert.ok(['uploading','finishing'].includes(root.dataset.phase));
 advance(4500);
 assert.equal(root.dataset.phase,'done');
 assert.equal(engine.$.pct.textContent,'100%');
 engine.destroy();
});

test('acknowledgements received before absorption survive indeterminate processing and cannot trigger fake success',t=>{
 const {engine,root,select,advance}=fixture(t,false);
 select('processing.zip');engine.setTransfer('uploading',.28);engine.setTransfer('uploading',null);
 advance(3600);
 assert.equal(root.dataset.phase,'uploading');
 assert.equal(engine.confirmed,.28);
 assert.equal(engine.$.pct.textContent,'28%');
 assert.equal(engine.v.po.v,0,'hide percentage while server processing has no byte count');
 assert.notEqual(root.dataset.done,'on');
 engine.setTransfer('uploading',1);advance(2800);
 assert.equal(engine.$.pct.textContent,'99%');assert.equal(root.dataset.phase,'uploading');
 engine.setTransfer('error');advance(400);assert.equal(root.dataset.phase,'failed');
 assert.notEqual(root.dataset.done,'on');
 engine.destroy();
});


test('a real file selected after releasing the illustrative paper resumes the original drop entrance',t=>{
 const {engine,root,advance,select}=fixture(t,false);
 engine.grab(pointer(194,-100));engine.move(pointer(194,35));engine.wake();advance(100);
 engine.letGo(pointer(194,35));
 assert.equal(engine.$.input.clicks,1);
 assert.equal(engine.file.real,false);
 select('actual.zip');
 assert.equal(root.dataset.phase,'sinking','resume absorption at the original release point');
 advance(2000);assert.equal(root.dataset.phase,'selected');assert.notEqual(root.dataset.done,'on');
 engine.destroy();
});

test('the isolated Upload Button v2 reference preserves all eight supplied source files',async()=>{
 // Hashes of the original src/ files. The live adapter is tested separately.
 const reference={
  'preview/upload-button-v2/App.jsx':'5591b3c55bcc62abf758a0abd3809c08179d5387c2beec7ba317d87e2d3a3f30',
  'preview/upload-button-v2/components/UploadButton.jsx':'16bfe5803b937f9c7a88709a3f6ff0af410e3836c5a7055cf4d967df762bae5b',
  'preview/upload-button-v2/index.css':'509f9981b7c1f10f856e927e523672f1cc7cd05b1fc439a6fb64b986f4535479',
  'preview/upload-button-v2/lib/engine.js':'1fd25e5a27715e35f1d1b00bbfab64d2934bf9bbcf58b86b5a61c8a193e50a36',
  'preview/upload-button-v2/lib/upload.js':'0d90e11f52728209e1cf268b018ba1f9acfbf70bca1b19b8ec91eda78097c52e',
  'preview/upload-button-v2/main.jsx':'4b4b864dbe45253425d0c925337180ec07e204295179f80f59551216f466f618',
  'src/liquid-upload/motion.mjs':'17296ebb672d92dbd1eb646e7c1406aec34a505bcd2a61840ae5e362bd0f5e0a',
  'src/liquid-upload/shape.mjs':'364cc5fdf003daeeeb1e9cdc781353a3dc6eb871e01c4a1843fa9a682e373623',
 };
 for(const [path,digest] of Object.entries(reference)){
  const bytes=await readFile(new URL('../../'+path,import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),digest,path);
 }
});
