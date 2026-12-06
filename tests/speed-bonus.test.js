import test from 'node:test';
import assert from 'node:assert/strict';
import {questionScores,rankScores,transition} from '../js/scoring.js';
globalThis.location={search:''};
const {roundScoreText}=await import('../js/ui.js');
import {resultsCsv} from '../js/export-csv.js';
const q={id:'q1',points:1,correctAnswer:'A',options:{A:'甲',B:'乙'},question:'測試',difficulty:'簡單',scripture:'經文',explanation:'解析',trap:'陷阱',reflection:''};
const players=Object.fromEntries(['wrong','first','second','third','fourth','absent'].map(uid=>[uid,{displayName:uid}]));
const answer=(submittedAt,selectedOption='A')=>({submittedAt,selectedOption});
const answers={fourth:answer(50),second:answer(30),wrong:answer(1,'B'),first:answer(20),third:answer(40),outsider:answer(0)};
test('只有已加入的答對前三位獲得 3/2/1，較早答錯不佔名額',()=>{
 const r=questionScores(players,answers,q);
 assert.deepEqual(['first','second','third','fourth','wrong','absent'].map(uid=>r[uid].speedBonus),[3,2,1,0,0,0]);
 assert.deepEqual(r.first,{baseScore:1,speedBonus:3,totalScore:4,correctOrder:1});
 assert.equal(r.fourth.totalScore,1);assert.equal(r.wrong.totalScore,0);assert.equal(r.absent.totalScore,0);
});
test('同毫秒用固定 UID 順序打破平手，反轉資料順序仍只獎勵三人',()=>{
 const p={d:{},c:{},b:{},a:{}},a=Object.fromEntries(Object.keys(p).map(uid=>[uid,answer(100)]));
 const r=questionScores(p,a,q),reverse=questionScores(Object.fromEntries(Object.entries(p).reverse()),Object.fromEntries(Object.entries(a).reverse()),q);
 assert.deepEqual(r,reverse);assert.deepEqual(['a','b','c','d'].map(uid=>r[uid].speedBonus),[3,2,1,0]);
});
test('遺失或無效時間的舊答案保留基本分但不搶速度獎勵',()=>{
 const r=questionScores({a:{},b:{},c:{}},{a:answer(undefined),b:answer('1'),c:answer(100)},q);
 assert.equal(r.a.baseScore,1);assert.equal(r.a.speedBonus,0);assert.equal(r.b.speedBonus,0);assert.equal(r.c.speedBonus,3);
});
test('排名使用基本分加速度分；跨題累積且只計已出題',()=>{
 const q2={...q,id:'q2',difficulty:'進階',points:30},q3={...q,id:'q3',difficulty:'高級',points:40};
 const rows=rankScores(players,{q1:answers,q2:{second:answer(120),first:answer(130)},q3:{first:answer(201)}},[q,q2,q3],{q1:0,q2:100},1,3);
 const first=rows.find(r=>r.uid==='first'),second=rows.find(r=>r.uid==='second');
 assert.equal(first.totalScore,8);assert.equal(first.speedBonus,5);assert.equal(first.rawScore,3);assert.equal(first.finalScore,100);
 assert.equal(second.totalScore,8);assert.equal(second.rank,1);assert.equal(first.rank,1);
 assert.equal(first.questionResults.q3,undefined);
});
test('揭曉、重複揭曉、提前結束皆保存同一份速度分，下一題不帶入上一題',()=>{
 const bank=[q,{...q,id:'q2',difficulty:'進階',points:30}];const g={public:{status:'WAITING',currentQuestionIndex:-1},players,answers:{}};
 transition(g,bank,'open',0);g.answers.q1=answers;transition(g,bank,'close',60);transition(g,bank,'reveal',70);
 const before=structuredClone(g.scores);transition(g,bank,'reveal',80);assert.deepEqual(g.scores,before);
 transition(g,bank,'open',100);g.answers.q2={fourth:answer(120)};transition(g,bank,'end',130);
 assert.equal(g.scores.first.speedBonus,3);assert.equal(g.scores.fourth.speedBonus,3);assert.equal(g.scores.fourth.totalScore,6);
 const ended=structuredClone(g);transition(g,bank,'end',140);assert.deepEqual(g,ended);
});
test('直接提前結束也給予本題速度分，未出題結束沒有獎勵',()=>{
 const g={public:{status:'QUESTION_OPEN',currentQuestionIndex:0},players,answers:{q1:answers},openedTimes:{q1:0}};
 transition(g,[q],'end',100);assert.equal(g.scores.first.totalScore,4);assert.equal(g.scores.first.questionResults.q1.speedBonus,3);
 const empty={public:{status:'WAITING',currentQuestionIndex:-1},players,answers:{}};transition(empty,[q],'end',100);
 assert.ok(Object.values(empty.scores).every(r=>r.totalScore===0 && r.speedBonus===0));
});
test('玩家得分文字及 CSV 含明確基本分、速度分、總分與答對順序',()=>{
 const rows=rankScores(players,{q1:answers},[q],{q1:0},0,1),r=rows.find(r=>r.uid==='first');
 assert.equal(roundScoreText(r.questionResults.q1),'本題 +4 分＝答對 +1、速度 +3（第 1 位答對）');
 assert.match(roundScoreText(rows.find(r=>r.uid==='fourth').questionResults.q1),/速度 \+0（未進入答對前三名）/);
 assert.match(roundScoreText(rows.find(r=>r.uid==='wrong').questionResults.q1),/本題 \+0 分/);
 const csv=resultsCsv([r],{q1:answers},[q]);assert.match(csv,/第1題速度加分/);assert.match(csv,/第1題答對順序/);
 assert.match(csv,/"1","1","100","3","4"/);assert.match(csv,/"A","1","3","4","1"/);
});

