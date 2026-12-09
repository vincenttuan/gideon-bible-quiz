import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {normalizeDisplaySettings} from '../js/display-settings.js';

test('飄雪設定使用安全預設並限制滑桿速度',()=>{
  assert.deepEqual(normalizeDisplaySettings(null),{snowEnabled:true,snowSpeed:1});
  for(const invalid of [NaN,Infinity,'2',null])assert.equal(normalizeDisplaySettings({snowSpeed:invalid}).snowSpeed,1);
  assert.equal(normalizeDisplaySettings({snowSpeed:-2}).snowSpeed,.3);
  assert.equal(normalizeDisplaySettings({snowSpeed:99}).snowSpeed,2.5);
  assert.deepEqual(normalizeDisplaySettings({snowEnabled:false,snowSpeed:1.26}),{snowEnabled:false,snowSpeed:1.3});
});

function renderer(){
  const listeners={},frames=new Map(),arcs=[];let serial=0;
  const ctx={setTransform(){},clearRect(){arcs.length=0;},beginPath(){},fill(){},arc(...args){arcs.push(args);}};
  const canvas={dataset:{},getContext:()=>ctx},toggle={addEventListener:(n,fn)=>listeners['toggle:'+n]=fn};
  const reduced={matches:false,addEventListener:(n,fn)=>listeners['motion:'+n]=fn};
  const document={hidden:false,getElementById:id=>id==='christmas-snow'?canvas:toggle,addEventListener:(n,fn)=>listeners[n]=fn};
  const sandbox={document,window:{addEventListener:(n,fn)=>listeners[n]=fn},innerWidth:3840,innerHeight:2160,devicePixelRatio:2,matchMedia:()=>reduced,localStorage:{getItem:()=>null,setItem(){}},requestAnimationFrame:fn=>{frames.set(++serial,fn);return serial;},cancelAnimationFrame:id=>frames.delete(id),Math};
  vm.createContext(sandbox);vm.runInContext(readFileSync(new URL('../js/christmas-snow.js',import.meta.url),'utf8').replace('export function','function'),sandbox);
  const snow=sandbox.initSnow();
  const tick=time=>{const current=[...frames.values()];frames.clear();current.forEach(fn=>fn(time));};
  return {snow,canvas,toggle,reduced,document,listeners,frames,arcs,tick};
}
test('主持人遙控開關及速度立即套用，關閉、背景及減少動態均停止動畫',()=>{
  const r=renderer();r.tick(1000);assert.equal(r.arcs.length,80);
  const y=r.arcs[0][1];r.tick(1040);const normal=r.arcs[0][1]-y;
  r.snow.applySettings({snowEnabled:true,snowSpeed:2});r.tick(1080);const y2=r.arcs[0][1];r.tick(1120);
  assert.ok(Math.abs((r.arcs[0][1]-y2)-normal*2)<1e-8);
  assert.equal(r.canvas.dataset.snowSpeed,'2');assert.equal(r.frames.size,1);
  r.snow.applySettings({snowEnabled:false,snowSpeed:.3});assert.equal(r.canvas.hidden,true);assert.equal(r.frames.size,0);
  r.snow.applySettings({snowEnabled:true,snowSpeed:1});assert.equal(r.frames.size,1);
  r.document.hidden=true;r.listeners.visibilitychange();assert.equal(r.frames.size,0);
  r.document.hidden=false;r.listeners.visibilitychange();assert.equal(r.frames.size,1);
  r.reduced.matches=true;r.listeners['motion:change']();assert.equal(r.canvas.hidden,true);assert.equal(r.toggle.disabled,true);
  r.snow.applySettings({snowEnabled:true,snowSpeed:2.5});assert.equal(r.frames.size,0);
  r.reduced.matches=false;r.listeners['motion:change']();assert.equal(r.frames.size,1);
  r.listeners.pagehide();assert.equal(r.frames.size,0);r.listeners.pageshow();assert.equal(r.frames.size,1);
});
