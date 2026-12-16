import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameService} from '../js/game-service.js';
import {demoBank as questions} from '../js/demo.js';
function fixture(){
 const state={};let fail=false;
 const get=path=>path.split('/').reduce((v,k)=>v?.[k],state) ?? null;
 const put=(path,value)=>{const parts=path.split('/'),key=parts.pop();let obj=state;for(const p of parts)obj=obj[p]??={};if(value===null)delete obj[key];else obj[key]=structuredClone(value);};
 const sdk={onValue:(_,cb)=>{cb();return ()=>{};},ref:(_,path)=>{assert.notEqual(path,'');return path;},get:async path=>({val:()=>structuredClone(get(path))}),serverTimestamp:()=>Date.now(),
  update:async(_,changes)=>{for(const [key,value] of Object.entries(changes))put(key,value);},remove:async path=>put(path,null),
  async runTransaction(path,fn){const next=fn(structuredClone(get(path)));if(fail)throw new Error('封存網路失敗');if(next===undefined)return {committed:false};put(path,next);return {committed:true};}};
 return {state,api:createGameService({auth:{currentUser:{uid:'host'}},db:{},dbSdk:sdk}),fail:()=>{fail=true;}};
}
test('建立、重開與關閉保留舊場；活動入口只指向最新場',async()=>{
 const {api,state}=fixture();const first=await api.create('第一場',questions);
 assert.equal(state.activeGameId,first);
 const second=await api.create('第二場',questions,{replaceId:first});
 assert.equal(state.activeGameId,second);assert.equal(state.games[first].archives['run-0'].reason,'replace');
 assert.ok(state.privateQuestionBanks[first]);
 await api.remove(second);assert.equal(state.activeGameId,undefined);assert.equal((await api.listHistory()).length,2);
 await assert.rejects(api.remove(''),/遊戲連結/);
});
test('封存失敗時 Reset、換題庫與關閉均不清除原場',async()=>{
 for(const action of ['reset','replace','close']){
  const f=fixture(),id=await f.api.create('原場',questions);f.state.games[id].answers={demo1:{p:{selectedOption:'D',submittedAt:10}}};
  const before=structuredClone(f.state);f.fail();
  await assert.rejects(action==='reset'?f.api.reset(id):action==='close'?f.api.remove(id):f.api.create('新場',questions,{replaceId:id}),/封存網路失敗/);
  assert.deepEqual(f.state,before);
 }
});
test('每次 Reset 各留一場，刪除目前歷史不重建、不改變當前答案',async()=>{
 const {api,state}=fixture(),id=await api.create('重玩',questions);
 await api.reset(id);await api.reset(id);assert.equal((await api.listHistory()).length,2);
 await api.archive(id,'close');assert.equal((await api.listHistory()).length,3);
 const before=structuredClone(state.games[id].public);
 await api.deleteHistory(id,'run-2');assert.deepEqual(state.games[id].public,before);
 await api.archive(id,'close');assert.equal((await api.listHistory()).length,2);
 await api.reset(id);assert.equal(state.games[id].public.resetVersion,3);
});
test('刪除非目前場的最後紀錄，同時移除原始成績和私有題庫；不影響別場',async()=>{
 const {api,state}=fixture(),old=await api.create('舊場',questions),current=await api.create('新場',questions,{replaceId:old});
 await api.deleteHistory(old,'run-0');assert.equal(state.games[old],undefined);assert.equal(state.privateQuestionBanks[old],undefined);assert.equal(state.activeGameId,current);
});
test('正常結束與提前結束都在成績交易內封存，重試不重複',async()=>{
 for(const action of ['finish','end']){
  const {api,state}=fixture(),id=await api.create('結束',questions);
  for(let i=0;i<(action==='finish'?3:1);i++){await api.act(id,questions,'open');await api.act(id,questions,'close');await api.act(id,questions,'reveal');}
  await api.act(id,questions,action);const a=state.games[id].archives['run-0'];
  assert.equal(a.public.status,'FINISHED');assert.equal(a.public.scoredQuestions,action==='finish'?3:1);
  await api.reset(id);assert.equal(Object.keys(state.games[id].archives).length,1);
 }
});
