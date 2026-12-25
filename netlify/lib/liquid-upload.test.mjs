import test from 'node:test';
import assert from 'node:assert/strict';
import {UploadEngine,describe} from '../../src/liquid-upload/engine.mjs';
function fixture(t,still){
 const previous={window:globalThis.window,document:globalThis.document,requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame};
 const frames=new Map();let seq=0,now=0;
 globalThis.window={matchMedia:()=>({matches:still})};
 globalThis.document={documentElement:{dataset:{wfTheme:'dark'}}};
 globalThis.requestAnimationFrame=fn=>{frames.set(++seq,fn);return seq};
 globalThis.cancelAnimationFrame=id=>frames.delete(id);
 t.after(()=>{for(const [key,value] of Object.entries(previous))if(value===undefined)delete globalThis[key];else globalThis[key]=value});
 const node=()=>({dataset:{},style:{},textContent:'',offsetWidth:130,files:[],setAttribute(){},getAttribute(){},addEventListener(){},removeEventListener(){},replaceChildren(){},matches(){return false},querySelector(){return node()}});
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
 select('retry.zip');engine.setTransfer('uploading',1);advance(2300);assert.notEqual(root.dataset.done,'on');assert.equal(engine.$.pct.textContent,'99%');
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
