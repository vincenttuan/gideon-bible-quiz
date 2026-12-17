import test from 'node:test';
import assert from 'node:assert/strict';
import {leaderboardIndex,createOnlineIndex} from '../js/data-index.js';
import {onlinePlayers} from '../js/presence.js';
import {assignAwards,compareScores} from '../js/scoring.js';
import {needsRoundSync,syncRound} from '../js/round-control.js';
test('50 人成績建立一次索引，10,000 次查找不再掃描 UID；新快照不使用舊成績',()=>{
 let reads=0;const rows=Array.from({length:50},(_,i)=>({get uid(){reads++;return `p${i}`;},totalScore:i}));
 for(let i=0;i<10000;i++)assert.equal(leaderboardIndex(rows).byUid.get(`p${i%50}`).totalScore,i%50);
 assert.equal(reads,50);assert.equal(leaderboardIndex([{uid:'p0',totalScore:99}]).byUid.get('p0').totalScore,99);
 assert.equal(leaderboardIndex({a:{uid:'p',totalScore:1}}).byUid.get('p').totalScore,1);
});
test('單一玩家上線只檢查該 UID，多分頁、踢出版本、重連與刪除皆正確',()=>{
 const index=createOnlineIndex();let scans=0;
 for(let i=0;i<50;i++){index.update('players',`p${i}`,{displayName:`P${i}`});index.update('presence',`p${i}`,new Proxy({tab:0},{ownKeys:t=>{scans++;return Reflect.ownKeys(t);}}));}
 assert.equal(index.count,50);scans=0;index.update('presence','p1',{a:0,b:0});assert.equal(scans,0);
 index.update('presence','p1',{b:0});assert.equal(index.count,50);
 index.update('presence','p1',null);assert.equal(index.count,49);
 index.setVersion(1);assert.equal(index.count,0);
 index.update('presence','p1',{tab:1});assert.equal(index.count,0);
 index.update('rejoinAcknowledgements','p1',1);assert.equal(index.count,1);
 index.update('players','p1',null);assert.equal(index.count,0);
});
test('逐筆索引與完整在線判定在亂序事件及 Reset 後一致',()=>{
 const index=createOnlineIndex(),game={public:{},players:{},presence:{},rejoinAcknowledgements:{}};
 let seed=123;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed;};
 for(let i=0;i<1200;i++){
  const uid=`p${random()%50}`,kind=['players','presence','rejoinAcknowledgements'][random()%3];
  const value=random()%5===0?null:kind==='players'?{displayName:uid}:kind==='presence'?{tab:random()%3}:random()%3;
  if(value===null)delete game[kind][uid];else game[kind][uid]=value;index.update(kind,uid,value);
  if(i%101===0){game.public.rejoinVersion=random()%3;index.setVersion(game.public.rejoinVersion);}
  assert.deepEqual(index.roster(),onlinePlayers(game));assert.equal(index.count,Object.keys(onlinePlayers(game)).length);
 }
});
function referenceAwards(rows,total,count){
 const used=new Set();return [80,70,60].map((threshold,i)=>{
  const eligible=rows.filter(r=>!used.has(r.uid)&&total>0&&count===total&&r.correctCount*100>=threshold*total).sort(compareScores);
  const winners=eligible.length?eligible.filter(r=>compareScores(r,eligible[0])===0).map(r=>r.uid):[];winners.forEach(uid=>used.add(uid));
  return {place:i+1,threshold,minCorrect:Math.ceil(total*threshold/100),winners};
 });
}
test('單次掃描頒獎與舊版排序一致：200 場 50 人含大量同分、時間缺失、漏答及提前結束',()=>{
 for(let game=0;game<200;game++){
  const rows=Array.from({length:50},(_,i)=>({uid:`p${i}`,correctCount:(i*7+game)%21,totalScore:(i*11+game)%15,totalAnswerTime:(i+game)%4?1000*((i+game)%3):null}));
  const count=game%7===0?19:20,expected=referenceAwards(rows,20,count),actual=assignAwards(rows,20,count);
  assert.deepEqual(actual,expected);for(const r of rows)assert.equal(r.awardPlace,expected.find(a=>a.winners.includes(r.uid))?.place || 0);
 }
});
test('統計預檢與交易結果一致，包含漏答、關閉自動、倒數截止與等待狀態',()=>{
 for(const status of ['WAITING','QUESTION_OPEN','QUESTION_CLOSED','FINISHED'])for(const enabled of [false,true])for(const answered of [0,1,2])for(const start of [null,100])for(const now of [200,6000]){
  const game={public:{status,autoCloseEnabled:enabled,autoCloseStartedAt:start,currentQuestion:{id:'q'},statistics:{answered,total:2}},players:{a:{},b:{}},roundParticipants:{a:true,b:true},answers:{q:Object.fromEntries(['a','b'].slice(0,answered).map(uid=>[uid,{selectedOption:'A'}]))}};
  assert.equal(needsRoundSync(game,now),syncRound(structuredClone(game),now,now));
 }
});
