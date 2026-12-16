import test from 'node:test';
import assert from 'node:assert/strict';
import {archiveGame,historyEntries} from '../js/game-history.js';
import {resetGame} from '../js/session-control.js';
import {transition} from '../js/scoring.js';
import {demoBank as bank} from '../js/demo.js';
function fresh(){return {public:{title:'測試',createdAt:100,status:'WAITING',currentQuestionIndex:-1,totalQuestions:3},players:{p:{displayName:'甲'},q:{displayName:'乙'}},presence:{p:{tab:0},q:{tab:0}}};}
test('未出題封存、空場、提前結束保留全題庫，不捏造得分',()=>{
 const g=fresh();archiveGame(g,bank,'reset',200);const a=g.archives['run-0'];
 assert.equal(a.public.scoredQuestions,0);assert.equal(a.questions.length,3);assert.equal(a.public.leaderboard[0].totalScore,0);assert.equal(a.public.endedEarly,true);
 assert.equal(a.presence,undefined);assert.equal(a.archives,undefined);assert.equal(g.public.status,'WAITING');
});
test('作答中 Reset 封存最後答案與速度分，漏答計時受 deadline 約束',()=>{
 let g=fresh();transition(g,bank,'open',1000);
 g.answers={demo1:{p:{selectedOption:'D',submittedAt:1500}}};g.public.autoCloseStartedAt=2000;
 archiveGame(g,bank,'reset',10000);const a=g.archives['run-0'],rows=a.public.leaderboard;
 assert.equal(rows.find(r=>r.uid==='p').totalScore,4);assert.equal(rows.find(r=>r.uid==='q').totalScore,0);
 assert.equal(a.closedTimes.demo1,7000);assert.equal(rows.find(r=>r.uid==='q').totalAnswerTime,6000);
 g=resetGame(g,10000);assert.equal(g.answers,undefined);assert.equal(g.public.status,'WAITING');assert.deepEqual(g.archives['run-0'],a);
 archiveGame(g,bank,'reset',11000);assert.equal(Object.keys(g.archives).length,2);assert.equal(g.archives['run-1'].startedAt,10000);
});
test('正式頒獎封存保存原排名與時間，修改新場不污染歷史',()=>{
 let g=fresh();for(let i=0;i<3;i++){transition(g,bank,'open',1000+i*10000);g.answers??={};g.answers[bank[i].id]={p:{selectedOption:bank[i].correctAnswer,submittedAt:2000+i*10000}};transition(g,bank,'close',5000+i*10000);transition(g,bank,'reveal',6000+i*10000);}
 transition(g,bank,'finish',30000);archiveGame(g,bank,'finish',30000);const saved=structuredClone(g.archives['run-0']);
 assert.equal(saved.public.leaderboard[0].totalScore,15);assert.equal(saved.public.leaderboard[0].awardPlace,1);
 archiveGame(g,bank,'reset',31000);assert.deepEqual(g.archives['run-0'],saved);
 g=resetGame(g,32000);g.players.p.displayName='新名稱';assert.equal(g.archives['run-0'].players.p.displayName,'甲');
 assert.equal(historyEntries({abcdefgh:g}).length,1);
});
