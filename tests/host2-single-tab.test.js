import test from 'node:test';
import assert from 'node:assert/strict';
import {createHost2TabGuard} from '../js/host2-single-tab.js';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function browser(){
 const held=new Set(),channels=new Set();
 return {locks:{async request(key,options,fn){assert.equal(options.ifAvailable,true);await Promise.resolve();if(held.has(key))return fn(null);held.add(key);try{return await fn({name:key});}finally{held.delete(key);}}},channel(){const listeners=new Set();const c={addEventListener:(_,f)=>listeners.add(f),removeEventListener:(_,f)=>listeners.delete(f),postMessage:data=>{for(const other of channels)if(other!==c)other.emit(data);},emit:data=>{for(const f of listeners)f({data});},close:()=>channels.delete(c)};channels.add(c);return c;}};
}
test('simultaneous tabs: exactly one owns the controller',async()=>{
 const b=browser(),a=createHost2TabGuard({locks:b.locks}),c=createHost2TabGuard({locks:b.locks});
 assert.deepEqual(await Promise.all([a.acquire(),c.acquire()]),[true,false]);await a.dispose();await c.dispose();
});
test('closed owner releases ownership; duplicate can retry without changing identity',async()=>{
 const b=browser(),a=createHost2TabGuard({locks:b.locks}),c=createHost2TabGuard({locks:b.locks});
 assert.equal(await a.acquire(),true);assert.equal(await c.acquire(),false);await a.dispose();assert.equal(await c.acquire(),true);await c.dispose();
});
test('repeated acquire on one tab does not deadlock or release ownership',async()=>{
 const b=browser(),a=createHost2TabGuard({locks:b.locks});assert.deepEqual(await Promise.all([a.acquire(),a.acquire()]),[true,true]);assert.equal(await a.acquire(),true);await a.dispose();
});
test('only active owner answers focus requests',async()=>{
 const b=browser();let focused=0;
 const a=createHost2TabGuard({locks:b.locks,channel:b.channel(),focus:()=>focused++}),c=createHost2TabGuard({locks:b.locks,channel:b.channel()});
 await a.acquire();assert.equal(await c.acquire(),false);assert.equal(await c.requestFocus(),true);assert.equal(focused,1);await a.dispose();await c.dispose();
});
test('no reply or broadcast support leaves manual recovery available',async()=>{
 const b=browser();let timeout;
 const a=createHost2TabGuard({locks:b.locks,channel:b.channel(),setTimer:f=>{timeout=f;return 1;},clearTimer:()=>{}});
 const result=a.requestFocus();timeout();assert.equal(await result,false);await a.dispose();
 const c=createHost2TabGuard({locks:b.locks});assert.equal(await c.requestFocus(),false);await c.dispose();
});
test('page closing during acquisition cannot retain the lock',async()=>{
 const b=browser(),a=createHost2TabGuard({locks:b.locks});const result=a.acquire();await a.dispose();assert.equal(await result,false);
 const c=createHost2TabGuard({locks:b.locks});assert.equal(await c.acquire(),true);await c.dispose();
});
test('separate devices and demo mode never block production controller',async()=>{
 const b=browser(),d=browser(),a=createHost2TabGuard({locks:b.locks}),c=createHost2TabGuard({locks:d.locks}),demo=createHost2TabGuard({locks:b.locks,key:'demo'});
 assert.deepEqual(await Promise.all([a.acquire(),c.acquire(),demo.acquire()]),[true,true,true]);await Promise.all([a.dispose(),c.dispose(),demo.dispose()]);
});
test('browser without Web Locks remains usable and disposed guard cannot restart',async()=>{
 const a=createHost2TabGuard({});assert.equal(await a.acquire(),true);await a.dispose();assert.equal(await a.acquire(),false);await tick();
});
