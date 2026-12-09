import test from 'node:test';
import assert from 'node:assert/strict';
import {watchJoinableGame} from '../js/join-session.js';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
function setup(join){
 let emit,unsubscribed=false,calls=0;
 const states=[],joined=[],errors=[],busy=[],acks=[];
 const api={watchPublic(id,cb){emit=cb;return()=>{unsubscribed=true;};},join:async(...args)=>{calls++;return join(...args);},connectionVersion:async()=>0,reconnect:async(id,version)=>acks.push(version)};
 const session=watchJoinableGame({api,id:'game-one',profile:{displayName:'玩家'},onState:p=>states.push(p),onJoined:(...args)=>joined.push(args),onError:e=>errors.push(e),onJoining:v=>busy.push(v)});
 return {api,session,emit:p=>emit(p),states,joined,errors,busy,acks,get calls(){return calls;},get unsubscribed(){return unsubscribed;}};
}
test('中途加入失敗仍接收踢出與 Reset；同一場回 WAITING 自動加入',async()=>{
 let open=true;const t=setup(async()=>{if(open)throw Error('closed');return {resumed:false};});
 t.emit({status:'QUESTION_OPEN'});await flush();assert.equal(t.errors.length,1);assert.equal(t.calls,1);
 t.emit({status:'QUESTION_OPEN',rejoinVersion:1});await flush();assert.equal(t.states.length,2);assert.equal(t.calls,1);
 open=false;t.emit({status:'WAITING',resetVersion:1,rejoinVersion:1,resetRejoinVersion:1});await flush();
 assert.equal(t.calls,2);assert.equal(t.joined.length,1);assert.equal(t.joined[0][1],1);assert.deepEqual(t.acks,[1]);assert.equal(t.session.isJoined(),true);
});
test('Reset 在失敗請求完成前抵達，完成後會再試，不漏掉唯一通知',async()=>{
 const pending=deferred();let first=true;
 const t=setup(()=>{if(first){first=false;return pending.promise;}return {resumed:false};});
 t.emit({status:'QUESTION_OPEN'});await flush();t.emit({status:'WAITING',resetVersion:1});assert.equal(t.calls,1);
 pending.reject(Error('old failure'));await flush();assert.equal(t.calls,2);assert.equal(t.joined.length,1);
});
test('相同 WAITING 重複通知不無限重試；手動重試只發一筆請求',async()=>{
 const t=setup(async()=>{throw Error('network');});
 t.emit({status:'WAITING'});await flush();for(let i=0;i<30;i++)t.emit({status:'WAITING'});await flush();assert.equal(t.calls,1);
 await Promise.all([t.session.retry(),t.session.retry(),t.session.retry()]);assert.equal(t.calls,2);
});
test('切換場次／關頁後，過期加入回應及通知不能更新新畫面',async()=>{
 const pending=deferred();const t=setup(()=>pending.promise);t.emit({status:'WAITING'});await flush();t.session.stop();
 pending.resolve({resumed:false});await flush();t.emit({status:'WAITING',resetVersion:2});
 assert.equal(t.unsubscribed,true);assert.equal(t.joined.length,0);assert.equal(t.states.length,1);
});
test('停止舊訂閱後，不再查詢身分或處理錯誤',async()=>{
 const pending=deferred();const t=setup(()=>pending.promise);t.emit({status:'WAITING'});await flush();t.session.stop();pending.reject(Error('obsolete'));await flush();assert.equal(t.errors.length,0);
});
test('已加入者被踢出只收到狀態更新，不自動重新加入或解除踢出',async()=>{
 const t=setup(async()=>({resumed:true}));t.emit({status:'QUESTION_OPEN'});await flush();
 t.emit({status:'QUESTION_OPEN',rejoinVersion:1});await t.session.retry();assert.equal(t.calls,1);assert.deepEqual(t.acks,[]);assert.equal(t.states.at(-1).rejoinVersion,1);
});
test('新玩家在 Reset 後又被踢出，不得以 Reset 為由自動解除較新的踢出',async()=>{
 const t=setup(async()=>({resumed:false}));t.emit({status:'WAITING',resetVersion:2,rejoinVersion:3,resetRejoinVersion:2});await flush();
 assert.equal(t.joined.length,1);assert.equal(t.joined[0][1],0);assert.deepEqual(t.acks,[]);
});
test('尚未開場持續監聽；場次出現後自動加入，成功回應使用最新狀態',async()=>{
 const pending=deferred();const t=setup(()=>pending.promise);t.emit(null);await flush();assert.equal(t.calls,0);
 t.emit({status:'WAITING'});await flush();t.emit({status:'QUESTION_OPEN'});pending.resolve({resumed:false});await flush();
 assert.equal(t.joined[0][2].status,'QUESTION_OPEN');
});

test('中途新玩家自動確認入場前踢出版本，入場後新踢出不可被自動解除',async()=>{
 const t=setup(async()=>({resumed:false,entryVersion:2}));t.emit({status:'QUESTION_OPEN',rejoinVersion:2});await flush();assert.deepEqual(t.acks,[2]);
 const pending=deferred(),u=setup(()=>pending.promise);u.emit({status:'QUESTION_OPEN',rejoinVersion:2});await flush();u.emit({status:'QUESTION_OPEN',rejoinVersion:3});pending.resolve({resumed:false,entryVersion:2});await flush();assert.deepEqual(u.acks,[]);
});
test('結束後的新觀眾不登記玩家，Reset 後自動加入',async()=>{
 let finished=true;const t=setup(async()=>finished?{spectator:true}:{resumed:false});t.emit({status:'FINISHED'});await flush();assert.equal(t.session.isJoined(),false);assert.equal(t.joined[0][0].spectator,true);
 finished=false;t.emit({status:'WAITING',resetVersion:1});await flush();assert.equal(t.session.isJoined(),true);assert.equal(t.joined.length,2);
});


test('Reset 後同身分兩頁並發入場，讀到 resumed 的頁面也可自動回 READY；較新的踢出仍阻擋',async()=>{
 const t=setup(async()=>({resumed:true}));t.emit({status:'WAITING',resetVersion:2,rejoinVersion:2,resetRejoinVersion:2});await flush();assert.deepEqual(t.acks,[2]);assert.equal(t.joined[0][1],2);
 const u=setup(async()=>({resumed:true}));u.emit({status:'WAITING',resetVersion:2,rejoinVersion:3,resetRejoinVersion:2});await flush();assert.deepEqual(u.acks,[]);assert.equal(u.joined[0][1],0);
});
