import test from 'node:test';
import assert from 'node:assert/strict';
import {rankScores,assignAwards,compareScores,transition,RESULTS_VERSION} from '../js/scoring.js';
import {syncRound} from '../js/round-control.js';
import {disconnectPlayers} from '../js/session-control.js';
import {resultsCsv} from '../js/export-csv.js';
const questions=n=>Array.from({length:n},(_,i)=>({id:`q${i}`,difficulty:'基本',correctAnswer:'A',options:{A:'對',B:'錯',C:'丙',D:'丁'},question:`第 ${i+1} 題`}));
const row=(uid,correctCount,totalScore,totalAnswerTime=100,answeredCount=10)=>({uid,correctCount,totalScore,totalAnswerTime,answeredCount});
const winners=a=>a.map(x=>x.winners);
test('15 題須 12／11／9 題，10 題須 8／7／6 題，3 題須 3／3／2 題',()=>{
 for(const [n,expected] of [[15,[12,11,9]],[10,[8,7,6]],[3,[3,3,2]],[1,[1,1,1]]])assert.deepEqual(assignAwards([],n,n).map(a=>a.minCorrect),expected);
});
test('1 至 101 題的所有答對題數：精確門檻、不靠百分比四捨五入',()=>{
 for(let n=1;n<=101;n++)for(let correct=0;correct<=n;correct++){
  const r=row('a',correct,99,1,correct),awards=assignAwards([r],n,n);
  const expected=correct>=Math.ceil(n*0.8)?1:correct>=Math.ceil(n*0.7)?2:correct>=Math.ceil(n*0.6)?3:0;
  assert.equal(r.awardPlace,expected,`${correct}/${n}`);assert.equal(awards.flatMap(a=>a.winners).length,expected?1:0);
 }
});
test('金獎從缺仍可頒銀銅；不把銀獎升成金獎',()=>{
 const rows=[row('silver',7,50),row('bronze',6,40),row('below',5,100)];
 assert.deepEqual(winners(assignAwards(rows,10,10)),[[],['silver'],['bronze']]);
});
test('漏答仍可得獎：依正確率門檻篩選，每人只得一次',()=>{
 const rows=[row('missing',9,100,1,9),row('fast-wrong',6,90),row('gold',8,80),row('silver',7,70),row('other',6,60)];
 assert.deepEqual(winners(assignAwards(rows,10,10)),[['missing'],['gold'],['fast-wrong']]);
 assert.equal(rows[0].awardReason,'第 1 名得獎');
});
test('合資格者先比總分再比時間，答對更多不會破壞同分時間規則',()=>{
 const rows=[row('more-correct',10,40,200),row('fast',8,40,100),row('third',9,39,1)];
 assert.deepEqual(winners(assignAwards(rows,10,10)),[['fast'],['more-correct'],['third']]);
});

test('9／10 題以基本 9＋速度 27＝36 分勝過全對的基本 10＋速度 20＝30 分',()=>{
 const q=questions(10),players=Object.fromEntries(['fast','perfect','third','helper'].map(uid=>[uid,{displayName:uid}]));
 const answers={},opened={},closed={};
 q.forEach((question,i)=>{
   const start=i*20000;opened[question.id]=start;closed[question.id]=start+10000;
   answers[question.id]={fast:{selectedOption:i<9?'A':'B',submittedAt:start+2000},perfect:{selectedOption:'A',submittedAt:start+5000}};
   if(i<8)answers[question.id].third={selectedOption:'A',submittedAt:start+7000};
   if(i===9)answers[question.id].helper={selectedOption:'A',submittedAt:start+1000};
 });
 const rows=rankScores(players,answers,q,opened,9,10,closed),awards=assignAwards(rows,10,10);
 assert.deepEqual(winners(awards),[['fast'],['perfect'],['third']]);
 assert.deepEqual(rows.slice(0,3).map(r=>[r.correctCount,r.rawScore,r.speedBonus,r.totalScore]),[[9,9,27,36],[10,10,20,30],[8,8,8,16]]);
});
test('完全同分同時間並列，每個獎項仍獨立選剩餘候選人，順序不影響結果',()=>{
 const rows=[row('a',8,40,100),row('b',9,40,100),row('c',7,30),row('d',6,20),row('e',6,20)];
 const a=winners(assignAwards(rows,10,10));assert.deepEqual(a,[['a','b'],['c'],['d','e']]);
 assert.deepEqual(winners(assignAwards([...rows].reverse(),10,10)).map(a=>a.sort()),a);
});
test('空場、零題、零分／全錯都從缺，不虛構得獎者',()=>{
 for(const [rows,n,issued] of [[[],10,10],[[row('a',0,0,0,0)],10,0],[[row('a',0,0)],10,10],[[],0,0]])assert.deepEqual(winners(assignAwards(rows,n,issued)),[[],[],[]]);
});
test('提前結束不降低整份題庫門檻；已出完最後一題則可依正常資格頒獎',()=>{
 const a=row('a',8,40,1,8);assert.deepEqual(winners(assignAwards([a],10,8)),[[],[],[]]);assert.match(a.awardReason,/提前結束/);
 a.answeredCount=10;assert.deepEqual(winners(assignAwards([a],10,10)),[['a'],[],[]]);
});
test('總時間包含答錯與漏答；漏答以完整開放長度計；不計未出題',()=>{
 const q=questions(4),rows=rankScores({p:{displayName:'勇士'}},{q0:{p:{selectedOption:'A',submittedAt:120}},q1:{p:{selectedOption:'B',submittedAt:235}},q3:{p:{selectedOption:'A',submittedAt:999}}},q,{q0:100,q1:200,q2:300,q3:900},2,3,{q0:150,q1:250,q2:380});
 const r=rows[0];assert.equal(r.totalAnswerTime,135);assert.equal(r.correctCount,1);assert.equal(r.answeredCount,2);assert.equal(r.scoredQuestions,3);assert.equal(r.totalQuestions,4);assert.equal(r.questionResults.q2.answerTime,80);
});
test('最後修改的答案及時間取代首次答案；答錯時間影響同分排名',()=>{
 const q=questions(2),players={a:{displayName:'甲'},b:{displayName:'乙'}};
 const answers={q0:{a:{selectedOption:'B',submittedAt:130},b:{selectedOption:'B',submittedAt:110}},q1:{a:{selectedOption:'C',submittedAt:250},b:{selectedOption:'C',submittedAt:220}}};
 const rows=rankScores(players,answers,q,{q0:100,q1:200},1,2,{q0:180,q1:280});
 assert.deepEqual(rows.map(r=>[r.uid,r.totalScore,r.totalAnswerTime,r.rank]),[['b',0,30,1],['a',0,80,2]]);
 answers.q0.b.submittedAt=160;const changed=rankScores(players,answers,q,{q0:100,q1:200},1,2,{q0:180,q1:280});assert.deepEqual(changed.map(r=>r.rank),[1,1]);
});
test('未知舊時間不當作 0，舊資料可保留分數；未成功送出不算完成',()=>{
 const q=questions(1),r=rankScores({a:{},b:{}},{q0:{a:{selectedOption:'A'},b:{selectedOption:'B',submittedAt:120}}},q,{q0:100},0,1,{});
 assert.equal(r[0].totalAnswerTime,null);assert.equal(r[0].answeredCount,0);assert.equal(r[0].rawScore,1);
 assert.ok(compareScores(row('x',8,1,null),row('y',8,1,100))>0);
});
test('完整流程保存各題停止時間、最終得獎不隨離線或踢出改變；重結算冪等',()=>{
 const q=questions(3),g={public:{status:'WAITING',currentQuestionIndex:-1,totalQuestions:3,tvQrVisible:true},players:{a:{displayName:'甲'},b:{displayName:'乙'}},answers:{}};
 for(let i=0;i<3;i++){transition(g,q,'open',100+i*100);g.answers[q[i].id]={a:{selectedOption:'A',submittedAt:110+i*100},b:{selectedOption:i===0?'B':'A',submittedAt:120+i*100}};transition(g,q,'close',150+i*100);transition(g,q,'reveal',160+i*100);}
 transition(g,q,'finish',500);assert.deepEqual(g.closedTimes,{q0:150,q1:250,q2:350});assert.deepEqual(winners(g.public.awards),[['a'],[],['b']]);assert.equal(g.scores.b.totalAnswerTime,60);assert.equal(g.public.tvQrVisible,false);
 const before=structuredClone(g.public.awards);disconnectPlayers(g);g.presence={};transition(g,q,'end',600);transition(g,q,'refresh-results',700);assert.deepEqual(g.public.awards,before);
});
test('自動截止用既定 deadline，主持人延後執行不拉長漏答時間',()=>{
 const q=questions(1),g={public:{status:'QUESTION_OPEN',currentQuestionIndex:0,totalQuestions:1,currentQuestion:q[0],autoCloseStartedAt:200},players:{a:{displayName:'甲'}},answers:{},openedTimes:{q0:100}};
 syncRound(g,9000,9000);assert.equal(g.closedTimes.q0,5200);transition(g,q,'end',9500);assert.equal(g.scores.a.totalAnswerTime,5100);
});
test('直接提前結束會凍結本題時間，重試不追加時間；尚未出題時間為 0',()=>{
 const q=questions(2),g={public:{status:'WAITING',currentQuestionIndex:-1,totalQuestions:2},players:{a:{displayName:'甲'}},answers:{}};
 transition(g,q,'open',100);transition(g,q,'end',160);assert.equal(g.scores.a.totalAnswerTime,60);transition(g,q,'end',999);assert.equal(g.scores.a.totalAnswerTime,60);assert.deepEqual(winners(g.public.awards),[[],[],[]]);
});
test('CSV 分開分數排名與得獎原因，完整輸出時間／完成數／答對率',()=>{
 const rows=[{...row('secret',7,50,12345,10),displayName:'測試',rank:1,totalQuestions:10,rawScore:20,speedBonus:30}];assignAwards(rows,10,10);
 const csv=resultsCsv(rows,{},questions(10));for(const text of ['分數排名','獎項／資格','總作答時間（秒）','12.345','第 2 名得獎','70%'])assert.ok(csv.includes(text),text);assert.ok(!csv.includes('secret'));
});

test('倒數截止後手動停止／提前結束，時間仍以 deadline 計，不因主持人延遲加長',()=>{
 for(const action of ['close','end']){
  const q=questions(1),g={public:{status:'QUESTION_OPEN',currentQuestionIndex:0,totalQuestions:1,currentQuestion:q[0],autoCloseStartedAt:200},players:{a:{displayName:'甲'}},answers:{},openedTimes:{q0:100}};
  transition(g,q,action,9000);assert.equal(g.closedTimes.q0,5200);
 }
});
test('舊結束場次可更新資格，保留原結束時間，不會憑空補回缺失的時間',()=>{
 const q=questions(2),g={public:{status:'FINISHED',currentQuestionIndex:1,totalQuestions:2,currentQuestion:q[1],closedAt:400,endedAt:500,endedEarly:false},players:{a:{displayName:'甲'}},answers:{q1:{a:{selectedOption:'A',submittedAt:350}}},openedTimes:{q0:100,q1:300}};
 transition(g,q,'refresh-results',999);assert.equal(g.public.endedAt,500);assert.equal(g.scores.a.totalAnswerTime,null);assert.equal(g.scores.a.awardPlace,0);assert.equal(g.scores.a.answeredCount,1);
});


test('截圖回歸：3 題漏答 1 題、答對 2 題得 10 分，分數第一但獲第三名',()=>{
 const q=questions(3);q[2].difficulty='高級';
 const g={public:{status:'FINISHED',currentQuestionIndex:2,totalQuestions:3,endedAt:500,resultsVersion:16},players:{p:{displayName:'勇士'}},answers:{q0:{p:{selectedOption:'A',submittedAt:110}},q2:{p:{selectedOption:'A',submittedAt:320}}},openedTimes:{q0:100,q1:200,q2:300},closedTimes:{q0:150,q1:250,q2:350}};
 transition(g,q,'refresh-results',900);
 const r=g.scores.p;
 assert.equal(r.answeredCount,2);assert.equal(r.correctCount,2);assert.equal(r.totalQuestions,3);
 assert.equal(r.totalScore,10);assert.equal(r.rank,1);assert.equal(r.awardPlace,3);assert.equal(r.totalAnswerTime,80);
 assert.equal(r.questionResults.q1.totalScore,0);assert.equal(r.awardReason,'第 3 名得獎');
 assert.deepEqual(winners(g.public.awards),[[],[],['p']]);assert.equal(g.public.resultsVersion,RESULTS_VERSION);assert.equal(g.public.endedAt,500);
 const snapshot=structuredClone(g);transition(g,q,'refresh-results',1000);assert.deepEqual(g,snapshot);
});

test('漏答者與全答者同分同時間可並列；全漏答沒有獎項',()=>{
 const rows=[row('missed',8,40,100,8),row('complete',8,40,100,10),row('none',0,0,100,0)];
 assert.deepEqual(winners(assignAwards(rows,10,10)),[['missed','complete'],[],[]]);assert.match(rows[2].awardReason,/答對率未達 60%/);
});
