import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameService} from '../js/game-service.js';
import {playerDraft} from '../js/player-draft.js';
const gameId='existing-game';
test('電視 QR 開關只改顯示設定，不改題目、答案或分數，且不復活刪除的場次',async()=>{
 for(const status of ['WAITING','QUESTION_OPEN','QUESTION_CLOSED','ANSWER_REVEALED','FINISHED']){
  let game={public:{status,currentQuestionIndex:2},players:{p:{displayName:'玩家'}},answers:{q:{p:{selectedOption:'A',submittedAt:100}}},scores:{p:{totalScore:6}}};
  const before=structuredClone(game);
  const sdk={ref:(_,path)=>({path}),async runTransaction(target,fn){assert.equal(target.path,`games/${gameId}`);const next=fn(structuredClone(game));if(next===undefined)return {committed:false};game=next;return {committed:true};}};
  const api=createGameService({db:{},auth:{currentUser:{uid:'host'}},dbSdk:sdk});
  await api.setTvQrVisible(gameId,true);assert.equal(game.public.tvQrVisible,true);
  await api.setTvQrVisible(gameId,false);assert.equal(game.public.tvQrVisible,false);
  delete game.public.tvQrVisible;assert.deepEqual(game,before);
  await assert.rejects(api.setTvQrVisible(gameId,'yes'),/不正確/);
  game=null;await assert.rejects(api.setTvQrVisible(gameId,true),/已清除/);assert.equal(game,null);
 }
});
test('重返遊戲不覆寫玩家資料，跨分頁同時加入以既有紀錄恢復',async()=>{
 let exists=true,reads=0,writes=0;
 const sdk={ref:(_,path)=>path,get:async path=>{reads++;return {exists:()=>exists,val:()=>path.endsWith('/public')?{status:'WAITING'}:null};},serverTimestamp:()=>100,set:async()=>{writes++;exists=true;throw new Error('permission_denied');}};
 const api=createGameService({db:{},auth:{currentUser:{uid:'p'}},dbSdk:sdk});
 assert.deepEqual(await api.join(gameId,{displayName:'新名稱'}),{resumed:true});assert.equal(writes,0);assert.equal(reads,1);
 exists=false;assert.deepEqual(await api.join(gameId,{displayName:'另一分頁'}),{resumed:true});assert.equal(writes,1);
});
test('未提交選擇可恢復，但不跨場次、題目或身分套用；伺服器提交後清除',()=>{
 const values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
 const a=playerDraft(storage,'a');a.save('game1','q1','B');
 assert.equal(playerDraft(storage,'a').read('game1','q1'),'B');
 assert.equal(a.read('game2','q1'),null);assert.equal(a.read('game1','q2'),null);assert.equal(playerDraft(storage,'b').read('game1','q1'),null);
 a.clear();assert.equal(a.read('game1','q1'),null);
 a.save('game1','q1','invalid');assert.equal(a.read('game1','q1'),null);
 const blocked=playerDraft({getItem(){throw Error();},setItem(){throw Error();},removeItem(){throw Error();}},'a');
 assert.equal(blocked.read('game1','q1'),null);assert.doesNotThrow(()=>blocked.save('game1','q1','B'));assert.doesNotThrow(()=>blocked.clear());
});
