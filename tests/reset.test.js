import test from 'node:test';
import assert from 'node:assert/strict';
import {resetGame,disconnectPlayers,requiresReconnect} from '../js/session-control.js';
import {transition} from '../js/scoring.js';
import {onlinePlayers} from '../js/presence.js';
import {createGameService} from '../js/game-service.js';
const bank=[{id:'q1',difficulty:'基本',question:'Q',options:{A:'A',B:'B',C:'C',D:'D'},correctAnswer:'A'}];
for(const status of ['WAITING','QUESTION_OPEN','QUESTION_CLOSED','ANSWER_REVEALED','FINISHED']){
 test(`${status} Reset 清空本場計算，保留身分與在線連線，第一題重新計分`,()=>{
  const before={public:{title:'活動',status,currentQuestionIndex:0,totalQuestions:1,createdAt:1,autoCloseEnabled:false,tvQrVisible:true,currentQuestion:bank[0],openedAt:10,closedAt:20,autoCloseStartedAt:15,leaderboard:[{uid:'p',totalScore:4}],awards:[{}],endedAt:30,resultsVersion:16},players:{p:{displayName:'甲'},offline:{displayName:'乙'}},presence:{p:{tab1:0,tab2:0}},answers:{q1:{p:{selectedOption:'A',submittedAt:12}}},scores:{p:{totalScore:4}},openedTimes:{q1:10},closedTimes:{q1:20},roundParticipants:{p:true}};
  const game=resetGame(before,100);
  assert.equal(before.public.status,status);assert.equal(game.public.status,'WAITING');assert.equal(game.public.resetVersion,1);assert.equal(game.public.currentQuestionIndex,-1);assert.equal(game.public.tvQrVisible,false);assert.equal(game.public.autoCloseEnabled,false);
  assert.deepEqual(game.players,before.players);assert.deepEqual(Object.keys(onlinePlayers(game)),['p']);
  for(const key of ['answers','scores','openedTimes','closedTimes','roundParticipants'])assert.equal(game[key],undefined);
  for(const key of ['currentQuestion','leaderboard','awards','openedAt','closedAt','autoCloseStartedAt','endedAt','resultsVersion'])assert.equal(game.public[key],undefined);
  transition(game,bank,'open',200);assert.equal(game.public.roundExpected,1);assert.equal(game.public.currentQuestionIndex,0);
  game.answers={q1:{p:{selectedOption:'A',submittedAt:230}}};transition(game,bank,'close',250);transition(game,bank,'reveal',260);
  assert.equal(game.scores.p.totalScore,4);assert.equal(game.scores.p.totalAnswerTime,30);assert.equal(game.scores.offline.totalScore,0);
  assert.equal(resetGame(game,300).public.resetVersion,2);
 });
}
test('踢出後 Reset 解除踢出，下一次踢出仍有效；離線者不會虛構在線',()=>{
 let g={public:{title:'活動',status:'QUESTION_OPEN',totalQuestions:1},players:{p:{displayName:'甲'}},presence:{p:{tab:0}}};
 disconnectPlayers(g);g=resetGame(g,100);
 assert.equal(g.public.rejoinVersion,1);assert.equal(g.rejoinAcknowledgements.p,1);assert.deepEqual(onlinePlayers(g),{});
 const acknowledged=g.public.resetRejoinVersion;g.presence.p.tab=acknowledged;assert.equal(Object.keys(onlinePlayers(g)).length,1);
 disconnectPlayers(g);assert.equal(requiresReconnect(g.public,acknowledged),true);assert.deepEqual(onlinePlayers(g),{});
});
test('服務以單一交易重設原 ID，不更動 activeGameId 或題庫，也不復活刪除場次',async()=>{
 let game={public:{title:'活動',totalQuestions:1,status:'FINISHED'}},writes=0;
 const sdk={onValue:(_,cb)=>{cb();return ()=>{};},get:async()=>({val:()=>[{...bank[0],explanation:'解析',scripture:'經文',trap:'提示'}]}),ref:(_,path)=>path,serverTimestamp:()=>123,async runTransaction(path,fn,options){assert.equal(path,'games/reset-game');assert.equal(options.applyLocally,false);const next=fn(game);writes++;if(next===undefined)return {committed:false};game=next;return {committed:true};}};
 const api=createGameService({auth:{currentUser:{uid:'host'}},db:{},dbSdk:sdk});
 await api.reset('reset-game');assert.equal(game.public.resetVersion,1);await api.reset('reset-game');assert.equal(game.public.resetVersion,2);
 game=null;await assert.rejects(api.reset('reset-game'),/已清除/);assert.equal(game,null);assert.equal(writes,3);
});
