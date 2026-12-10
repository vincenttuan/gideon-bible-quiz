import test from 'node:test';
import assert from 'node:assert/strict';
import {onlineHost2Requests} from '../js/host2-approvals.js';
import {trackSecondaryPresence} from '../js/host2-access.js';
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('第二控制台只列在線申請，不把歷史申請當在線',()=>{
  const requests={old:{requestedAt:9},live:{requestedAt:4},newer:{requestedAt:8}};
  assert.deepEqual(onlineHost2Requests(requests,{}),[]);
  const presence={live:{tab1:1,tab2:1},newer:{tab1:1},unrequested:{tab1:1},old:{bad:0}};
  assert.deepEqual(onlineHost2Requests(requests,presence).map(([uid])=>uid),['newer','live']);
  delete presence.live.tab1;assert.equal(onlineHost2Requests(requests,presence).length,2);
  delete presence.live.tab2;assert.deepEqual(onlineHost2Requests(requests,presence).map(([uid])=>uid),['newer']);
  presence.live.tab3=1;assert.equal(onlineHost2Requests(requests,presence).length,2);
  assert.equal(Object.keys(requests).length,3);
});

function fixture(){
  const lifecycle=new EventTarget(),values=new Map(),events=[],callbacks=new Set();let key=0;
  const s={ref:(_db,path)=>path,push:path=>`${path}/${++key}`,
    onValue:(_ref,cb)=>{callbacks.add(cb);return()=>callbacks.delete(cb);},
    onDisconnect:ref=>({remove:async()=>events.push(`register:${ref}`)}),
    set:async(ref,value)=>{events.push(`set:${ref}`);values.set(ref,value);},
    remove:async ref=>{events.push(`remove:${ref}`);values.delete(ref);},
  };
  const ctx={auth:{currentUser:{uid:'phone'}},db:{},dbSdk:s};
  return {ctx,lifecycle,values,events,callbacks,connect:on=>{for(const cb of callbacks)cb({val:()=>on});}};
}

test('關閉／離開分頁清除自己的連線，返回快取頁面會重新登記',async()=>{
  const f=fixture(),dispose=trackSecondaryPresence(f.ctx,f.lifecycle);
  f.connect(true);await tick();assert.equal(f.values.size,1);
  assert.equal(f.events[0],'register:host2Presence/phone/1');
  assert.equal(f.events[1],'set:host2Presence/phone/1');
  f.lifecycle.dispatchEvent(new Event('pagehide'));await tick();assert.equal(f.values.size,0);assert.equal(f.callbacks.size,0);
  f.lifecycle.dispatchEvent(new Event('pageshow'));f.lifecycle.dispatchEvent(new Event('pageshow'));
  assert.equal(f.callbacks.size,1);f.connect(true);await tick();assert.equal(f.values.size,1);
  assert.equal([...f.values.keys()][0],'host2Presence/phone/2');
  dispose();f.lifecycle.dispatchEvent(new Event('pageshow'));await tick();assert.equal(f.values.size,0);assert.equal(f.callbacks.size,0);
});

test('同一手機兩個分頁，關閉一頁不會清除另一頁',async()=>{
  const f=fixture(),other=new EventTarget();
  const stopA=trackSecondaryPresence(f.ctx,f.lifecycle),stopB=trackSecondaryPresence(f.ctx,other);
  f.connect(true);await tick();assert.equal(f.values.size,2);
  f.lifecycle.dispatchEvent(new Event('pagehide'));await tick();assert.equal(f.values.size,1);
  other.dispatchEvent(new Event('pagehide'));await tick();assert.equal(f.values.size,0);
  stopA();stopB();
});
