import test from 'node:test';
import assert from 'node:assert/strict';
import {onlinePlayers,trackPresence} from '../js/presence.js';
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('在線名單按連線與踢出版本判斷，單一分頁離開不影響其他分頁，歷史成績保留',()=>{
  const g={public:{},players:{a:{displayName:'甲'},b:{displayName:'乙'}},presence:{a:{tab1:0,tab2:0}},scores:{a:4}};
  assert.deepEqual(Object.keys(onlinePlayers(g)),['a']);
  delete g.presence.a.tab1;assert.deepEqual(Object.keys(onlinePlayers(g)),['a']);
  delete g.presence.a.tab2;assert.deepEqual(onlinePlayers(g),{});
  g.presence.a.tab1=0;g.public.rejoinVersion=1;assert.deepEqual(onlinePlayers(g),{});
  g.rejoinAcknowledgements={a:1};assert.deepEqual(onlinePlayers(g),{});
  g.presence.a.tab1=1;assert.deepEqual(Object.keys(onlinePlayers(g)),['a']);
  assert.equal(g.scores.a,4);assert.equal(Object.keys(g.players).length,2);
});

function fixture(){
  let callback,key=0,resolveCleanup;
  const events=[],values=new Map();
  const s={ref:(_,path)=>path,push:path=>`${path}/${++key}`,onValue:(_,cb)=>{callback=cb;return()=>events.push('unsubscribe');},
    onDisconnect:record=>({remove:()=>{events.push(`register:${record}`);return new Promise(resolve=>{resolveCleanup=resolve;});}}),
    set:async(record,value)=>{events.push(`set:${record}`);values.set(record,value);},remove:async record=>{events.push(`remove:${record}`);values.delete(record);}};
  const stop=trackPresence({db:{},s,path:'presence/one',version:2});
  return {events,values,stop,connect:value=>callback({val:()=>value}),registered:()=>resolveCleanup()};
}

test('先完成伺服器斷線清理登記才上線，離開與重複清理不留下紀錄',async()=>{
  const f=fixture();f.connect(true);assert.equal(f.values.size,0);f.registered();await tick();assert.equal(f.values.size,1);
  assert.ok(f.events[0].startsWith('register:'));f.stop();f.stop();await tick();assert.equal(f.values.size,0);
});

test('登記尚未完成就離開時，不會遲到寫入而幽靈上線；網路重連使用新節點',async()=>{
  const f=fixture();f.connect(true);f.stop();f.registered();await tick();assert.equal(f.values.size,0);assert.ok(!f.events.some(e=>e.startsWith('set:')));
  const g=fixture();g.connect(true);g.registered();await tick();g.connect(false);g.values.clear();g.connect(true);g.registered();await tick();
  assert.deepEqual([...g.values.keys()],['presence/one/2']);g.stop();
});
