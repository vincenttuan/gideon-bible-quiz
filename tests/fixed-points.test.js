import test from 'node:test';
import assert from 'node:assert/strict';
import {basePoints,bankMaxScore,validateBank,transition} from '../js/scoring.js';
const template={id:'q',difficulty:'基本',question:'題目',options:{A:'甲',B:'乙',C:'丙',D:'丁'},correctAnswer:'A',scripture:'經文',explanation:'說明',trap:'留意'};
test('名稱對應基本 1、進階 2、高級及以上 3，未知難度明確提示',()=>{
 for(const name of ['基本','基本題','基礎','簡單','示範暖身','基本聖經挑戰'])assert.equal(basePoints(name),1);
 for(const name of ['進階','進階題','中等','中等難度','中級'])assert.equal(basePoints(name),2);
 for(const name of ['高級','高級題','高難','高難度','牧師等級','神學博士等級','誇張級終極挑戰'])assert.equal(basePoints(name),3);
 assert.throws(()=>validateBank([{...template,difficulty:'未知'}]),/第 1 題.*無法辨識難度/);
});
test('配分只跟難度有關，忽略舊 points、缺省 points、題目位置與順序',()=>{
 const input=[{...template,id:'hard',difficulty:'高級',points:40},{...template,id:'easy',points:999},{...template,id:'medium',difficulty:'進階'}];
 assert.deepEqual(validateBank(input).map(q=>q.points),[3,1,2]);
 assert.deepEqual(validateBank(input.toReversed()).map(q=>q.points),[2,1,3]);
 assert.equal(bankMaxScore(input),6);assert.equal(input[0].points,40);
});
for(const count of [1,2,4,16,37])test(`${count} 題完整流程，基本／速度分依實際題目計算且可以結束`,()=>{
 const bank=validateBank(Array.from({length:count},(_,i)=>({...template,id:`q${i}`,difficulty:['基本','進階','高級','終極'][i%4],points:500})));
 const g={public:{status:'WAITING',currentQuestionIndex:-1,totalQuestions:count},players:{p:{displayName:'玩家'}},answers:{}};
 let expected=0;
 for(let i=0;i<count;i++){
   transition(g,bank,'open',i*100);const q=bank[i],points=[1,2,3,3][i%4];expected+=points;
   assert.equal(g.public.currentQuestion.points,points);
   g.answers[q.id]={p:{selectedOption:'A',submittedAt:i*100+5}};
   transition(g,bank,'close',i*100+10);transition(g,bank,'reveal',i*100+20);
   assert.equal(g.scores.p.questionResults[q.id].totalScore,points+3);
 }
 transition(g,bank,'finish',count*100);
 assert.equal(g.public.status,'FINISHED');assert.equal(g.scores.p.maxScore,expected);
 assert.equal(g.scores.p.rawScore,expected);assert.equal(g.scores.p.speedBonus,count*3);assert.equal(g.scores.p.totalScore,expected+count*3);
});
test('舊場次的題目及結算也使用新配分，提前結束不把未出題算入滿分',()=>{
 const bank=[{...template,points:20},{...template,id:'unasked',difficulty:'高級',points:40}];
 const g={public:{status:'QUESTION_OPEN',currentQuestionIndex:0,currentQuestion:bank[0]},players:{p:{displayName:'玩家'}},answers:{q:{p:{selectedOption:'A',submittedAt:5}}},openedTimes:{q:0}};
 transition(g,bank,'end',10);
 assert.equal(g.public.currentQuestion.points,1);assert.equal(g.public.scoreMax,1);assert.equal(g.scores.p.totalScore,4);
});
