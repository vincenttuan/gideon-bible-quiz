import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseQuestionBank} from '../js/drive-library.js';
import {transition,validateBank} from '../js/scoring.js';
import {resultsCsv} from '../js/export-csv.js';
const raw=readFileSync(new URL('../examples/practice-3.json',import.meta.url),'utf8');
const bank=parseQuestionBank(raw);
const initial=()=>({public:{status:'WAITING',currentQuestionIndex:-1,totalQuestions:3},players:{one:{displayName:'甲'},two:{displayName:'乙'}},answers:{}});
test('交付的三題 JSON 可由正式匯入器載入，固定配分且支援不同題數',()=>{
 assert.deepEqual(bank.map(q=>q.difficulty),['簡單','中等','高難']);assert.deepEqual(bank.map(q=>q.points),[1,2,3]);
 assert.equal(validateBank(bank.slice(0,2)).length,2);assert.deepEqual(validateBank(bank.map(q=>({...q,points:30}))).map(q=>q.points),[1,2,3]);
});
test('三題皆可發題揭曉，完成後基本 6 分、速度 9 分、總分 15 分',()=>{
 const g=initial();for(const q of bank){transition(g,bank,'open',100);g.answers[q.id]={one:{selectedOption:q.correctAnswer,submittedAt:110}};transition(g,bank,'close',120);transition(g,bank,'reveal',130);}
 transition(g,bank,'finish',140);assert.equal(g.scores.one.rawScore,6);assert.equal(g.scores.one.finalScore,100);assert.equal(g.scores.one.speedBonus,9);assert.equal(g.scores.one.totalScore,15);assert.equal(g.scores.two.finalScore,0);
});
for(const stage of ['QUESTION_OPEN','QUESTION_CLOSED','ANSWER_REVEALED'])test(`${stage} 可提前結算，含本題答案並按已出題滿分計算`,()=>{
 const g=initial();transition(g,bank,'open',100);g.answers[bank[0].id]={one:{selectedOption:bank[0].correctAnswer,submittedAt:110}};
 if(stage!=='QUESTION_OPEN')transition(g,bank,'close',120);if(stage==='ANSWER_REVEALED')transition(g,bank,'reveal',130);
 transition(g,bank,'end',140);assert.equal(g.public.status,'FINISHED');assert.equal(g.public.scoredQuestions,1);assert.equal(g.public.scoreMax,1);assert.equal(g.scores.one.rawScore,1);assert.equal(g.scores.one.finalScore,100);assert.equal(g.scores.two.finalScore,0);
 const before=structuredClone(g);transition(g,bank,'end',150);assert.deepEqual(g,before);assert.throws(()=>transition(g,bank,'open',160));assert.throws(()=>transition(g,bank,'reveal',160));
 const csv=resultsCsv(Object.values(g.scores),g.answers,bank.slice(0,g.public.scoredQuestions));assert.match(csv,/計分滿分/);assert.match(csv,/第1題答案/);assert.doesNotMatch(csv,/第2題答案/);
});
test('尚未出題也可結束，避免除以零或虛構分數',()=>{const g=initial();transition(g,bank,'end',100);assert.equal(g.public.scoreMax,0);assert.equal(g.public.scoredQuestions,0);assert.equal(g.scores.one.finalScore,0);});
test('第二題提前結束會重新計算累積分數，不重複加分',()=>{const g=initial();transition(g,bank,'open',100);g.answers[bank[0].id]={one:{selectedOption:bank[0].correctAnswer,submittedAt:110}};transition(g,bank,'close',120);transition(g,bank,'reveal',130);transition(g,bank,'open',140);g.answers[bank[1].id]={two:{selectedOption:bank[1].correctAnswer,submittedAt:150}};transition(g,bank,'end',160);assert.equal(g.public.scoreMax,3);assert.equal(g.scores.one.finalScore,33);assert.equal(g.scores.two.finalScore,67);assert.equal(g.scores.two.rank,1);});
