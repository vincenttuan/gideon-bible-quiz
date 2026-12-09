import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameService} from '../js/game-service.js';
import {rankScores,assignAwards} from '../js/scoring.js';
import {syncRound} from '../js/round-control.js';
const bank=[1,2,3].map(n=>({id:`q${n}`,difficulty:'基本',correctAnswer:'A'}));
for(const status of ['WAITING','QUESTION_OPEN','QUESTION_CLOSED','ANSWER_REVEALED','FINISHED'])test(`${status} 新玩家加入／結束後觀看`,async()=>{
 let player=null,writes=0;
 const api=createGameService({auth:{currentUser:{uid:'p'}},db:{},dbSdk:{ref:(_,path)=>path,get:async path=>({exists:()=>!!player,val:()=>path.endsWith('/public')?{status,rejoinVersion:2}:player}),serverTimestamp:()=>250,set:async(path,value)=>{player=value;writes++;}}});
 const result=await api.join('late-game',{displayName:'新玩家'});
 if(status==='FINISHED'){assert.deepEqual(result,{spectator:true});assert.equal(writes,0);}
 else{assert.equal(result.joinedAt,250);assert.equal(result.entryVersion,2);assert.equal(writes,1);assert.deepEqual(await api.join('late-game',{displayName:'不可覆蓋'}),{resumed:true,joinedAt:250});assert.equal(player.displayName,'新玩家');assert.equal(writes,1);}
});
test('漏掉前題為 0 分及未參與，時間全長計入；答對速度分正常且達標可獲第三名',()=>{
 const players={early:{displayName:'早到',joinedAt:0},late:{displayName:'晚到',joinedAt:35}};
 const answers={q1:{early:{selectedOption:'B',submittedAt:15}},q2:{late:{selectedOption:'A',submittedAt:36}},q3:{late:{selectedOption:'A',submittedAt:52}}};
 const rows=rankScores(players,answers,bank,{q1:10,q2:30,q3:50},2,3,{q1:20,q2:40,q3:60});
 const late=rows.find(r=>r.uid==='late');assert.equal(late.rawScore,2);assert.equal(late.speedBonus,6);assert.equal(late.totalScore,8);assert.equal(late.totalAnswerTime,18);assert.equal(late.notParticipatedCount,1);assert.equal(late.questionResults.q1.notParticipated,true);assert.equal(late.questionResults.q1.totalScore,0);
 assignAwards(rows,3,3);assert.equal(late.awardPlace,3);assert.equal(late.awardReason,'第 3 名得獎');
});
test('第一題還開放就加入且全答對，仍可取得第一名',()=>{
 const answers=Object.fromEntries(bank.map((q,i)=>[q.id,{late:{selectedOption:'A',submittedAt:19+i*20}}]));
 const rows=rankScores({late:{displayName:'晚幾秒',joinedAt:18}},answers,bank,{q1:10,q2:30,q3:50},2,3,{q1:20,q2:40,q3:60});
 assignAwards(rows,3,3);assert.equal(rows[0].awardPlace,1);assert.equal(rows[0].notParticipatedCount,0);assert.equal(rows[0].answeredCount,3);
});
test('新玩家加入不重設已開始的全員倒數，也不改固定應答名單',()=>{
 const g={public:{status:'QUESTION_OPEN',currentQuestion:{id:'q1'},autoCloseStartedAt:100,roundExpected:1},players:{a:{},late:{}},roundParticipants:{a:true},answers:{q1:{a:{selectedOption:'A'}}}};
 syncRound(g,200,200);assert.equal(g.public.autoCloseStartedAt,100);assert.deepEqual(g.roundParticipants,{a:true});assert.equal(g.public.statistics.total,2);assert.equal(g.public.roundExpected,1);
 syncRound(g,6000,6000);assert.equal(g.public.status,'QUESTION_CLOSED');assert.equal(g.public.closedAt,5100);
});
