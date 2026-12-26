import test from 'node:test';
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
