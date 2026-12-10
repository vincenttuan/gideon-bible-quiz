import test from 'node:test';
import assert from 'node:assert/strict';
import {commandIdentity,assertHostCommand,pastorControls} from '../js/host-controls.js';
import {createGameService} from '../js/game-service.js';
import {resetGame} from '../js/session-control.js';
const questions=[{id:'q1',difficulty:'基本',correctAnswer:'A'},{id:'q2',difficulty:'進階',correctAnswer:'B'}];
test('牧師控制僅在正確時機開放：開始、揭曉、下一題、最後頒獎',()=>{
  assert.equal(pastorControls(null).open,false);
  const p={status:'WAITING',currentQuestionIndex:-1,totalQuestions:2};
  assert.deepEqual(['open','reveal','finish'].map(k=>pastorControls(p)[k]),[true,false,false]);
  assert.equal(pastorControls(p).remaining,2);
  p.status='QUESTION_OPEN';p.currentQuestionIndex=0;
  assert.deepEqual(['open','reveal','finish'].map(k=>pastorControls(p)[k]),[false,true,false]);
  assert.equal(pastorControls(p).remaining,1);
  p.status='QUESTION_CLOSED';assert.equal(pastorControls(p).reveal,true);
  p.status='ANSWER_REVEALED';assert.equal(pastorControls(p).open,true);assert.equal(pastorControls(p).finish,false);
  p.currentQuestionIndex=1;assert.equal(pastorControls(p).open,false);assert.equal(pastorControls(p).finish,true);
  p.status='FINISHED';assert.deepEqual(['open','reveal','finish'].map(k=>pastorControls(p)[k]),[false,false,false]);
});
test('一題題庫與提前結束仍有正確進度和停用狀態',()=>{
  const p={totalQuestions:1,currentQuestionIndex:0,status:'ANSWER_REVEALED'};
  assert.equal(pastorControls(p).finish,true);assert.equal(pastorControls(p).remaining,0);
  p.status='FINISHED';p.totalQuestions=10;assert.equal(pastorControls(p).remaining,9);assert.equal(pastorControls(p).finish,false);
});
function setup(){
  let game={public:{status:'WAITING',currentQuestionIndex:-1,totalQuestions:2,autoCloseEnabled:false}},online=true,now=1000,before=()=>{},after=()=>{};
  const api=createGameService({auth:{currentUser:{uid:'host'}},db:{},dbSdk:{ref:(_,path)=>path,onValue:(_,cb)=>cb({val:()=>online}),serverTimestamp:()=>now,async runTransaction(_,fn){await before();const result=fn(structuredClone(game));if(!result)return {committed:false};game=result;await after();return {committed:true};}}});api.now=()=>now;
  return {api,get game(){return game;},set game(g){game=g;},set online(v){online=v;},set now(n){now=n;},before:fn=>before=fn,after:fn=>after=fn};
}
test('雙主持人同一畫面發題最多前進一題；舊操作不能在稍後的揭曉階段再跳題',async()=>{
  const t=setup(),expected=commandIdentity(t.game.public);
  const results=await Promise.allSettled([t.api.act('test-game',questions,'open',expected),t.api.act('test-game',questions,'open',expected)]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(t.game.public.currentQuestionIndex,0);
  await t.api.act('test-game',questions,'close-reveal',commandIdentity(t.game.public));
  await assert.rejects(t.api.act('test-game',questions,'open',expected),/後台已更新/);
  assert.equal(t.game.public.currentQuestionIndex,0);
});
test('斷線不送指令，送出逾時不修改遊戲',async()=>{
  const t=setup(),expected=commandIdentity(t.game.public);t.online=false;
  await assert.rejects(t.api.act('test-game',questions,'open',expected),/連線中斷/);
  t.online=true;t.before(()=>{t.now=12000;});
  await assert.rejects(t.api.act('test-game',questions,'open',expected),/逾時/);assert.equal(t.game.public.status,'WAITING');
});
test('Reset 後即使重新來到同題同狀態也拒絕舊指令',async()=>{
  const t=setup();await t.api.act('test-game',questions,'open',commandIdentity(t.game.public));
  const old=commandIdentity(t.game.public);t.game=resetGame(t.game,2000);
  await t.api.act('test-game',questions,'open',commandIdentity(t.game.public));
  await assert.rejects(t.api.act('test-game',questions,'close-reveal',old),/後台已更新/);
  assert.equal(t.game.public.status,'QUESTION_OPEN');
});
test('兩步揭曉之間 reset 會中止，不公布新一輪答案',async()=>{
  const t=setup();await t.api.act('test-game',questions,'open',commandIdentity(t.game.public));
  t.after(()=>{t.game=resetGame(t.game,2000);t.after(()=>{});});
  await assert.rejects(t.api.act('test-game',questions,'close-reveal',commandIdentity(t.game.public)),/後台已更新/);
  assert.equal(t.game.public.status,'WAITING');assert.equal(t.game.scores,undefined);
});
test('後台提前結束也核對原題，重複揭曉仍冪等',async()=>{
  const t=setup();await t.api.act('test-game',questions,'open',commandIdentity(t.game.public));
  const expected=commandIdentity(t.game.public);await t.api.act('test-game',questions,'close-reveal',expected);
  await t.api.act('test-game',questions,'close-reveal',expected);
  assert.equal(t.game.public.status,'ANSWER_REVEALED');
  assert.throws(()=>assertHostCommand(t.game,expected,'end'),/後台已更新/);
});
