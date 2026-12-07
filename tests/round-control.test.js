import test from 'node:test';
import assert from 'node:assert/strict';
import {syncRound,canAnswer,countdownText} from '../js/round-control.js';
import {transition,questionScores} from '../js/scoring.js';
const bank=[{id:'q1',difficulty:'基本',question:'測試',options:{A:'a',B:'b',C:'c',D:'d'},correctAnswer:'A'}, {id:'q2',difficulty:'進階',question:'測試',options:{A:'a',B:'b',C:'c',D:'d'},correctAnswer:'B'}];
function game(){return {public:{status:'WAITING',currentQuestionIndex:-1},players:{a:{},b:{},offline:{}},presence:{a:{tab:0},b:{tab:0}},answers:{}};}
test('發題固定在線名單；離線與踢出不減少應答人數，零人不啟動倒數',()=>{
  const g=game();transition(g,bank,'open',100);assert.deepEqual(g.roundParticipants,{a:true,b:true});assert.equal(g.public.roundExpected,2);
  g.answers.q1={a:{selectedOption:'A',submittedAt:200}};delete g.presence.b;g.public.rejoinVersion=1;syncRound(g,300,300);assert.equal(g.public.autoCloseStartedAt,null);
  const empty=game();empty.presence={};transition(empty,bank,'open',100);syncRound(empty,200,200);assert.equal(empty.public.autoCloseStartedAt,null);
});
test('全員已答後僅開始一次 5 秒倒數；修改不延長，到點即鎖且可揭曉',()=>{
  const g=game();transition(g,bank,'open',100);g.answers.q1={a:{selectedOption:'B',submittedAt:200},b:{selectedOption:'A',submittedAt:300}};
  syncRound(g,400,400);assert.equal(g.public.autoCloseStartedAt,400);assert.match(countdownText(g.public,400),/5 秒/);
  g.answers.q1.a={selectedOption:'A',submittedAt:500};syncRound(g,500,500);assert.equal(g.public.autoCloseStartedAt,400);
  assert.ok(canAnswer(g.public,5399));assert.ok(!canAnswer(g.public,5400));syncRound(g,5400,5400);assert.equal(g.public.status,'QUESTION_CLOSED');
  transition(g,bank,'reveal',5500);assert.equal(g.scores.b.speedBonus,3);assert.equal(g.scores.a.speedBonus,2);
  transition(g,bank,'open',5600);assert.equal(g.public.autoCloseStartedAt,null);assert.equal(g.public.roundExpected,2);
});
test('關閉自動模式不啟動倒數；手動停止與提前結算均保留最後答案',()=>{
  const g=game();g.public.autoCloseEnabled=false;transition(g,bank,'open',100);g.answers.q1={a:{selectedOption:'B',submittedAt:200},b:{selectedOption:'A',submittedAt:300}};
  syncRound(g,400,400);assert.equal(g.public.autoCloseStartedAt,null);assert.ok(canAnswer(g.public,99999));
  g.answers.q1.a={selectedOption:'A',submittedAt:500};transition(g,bank,'end',600);assert.equal(g.scores.a.speedBonus,2);assert.equal(g.scores.a.rawScore,1);assert.ok(!canAnswer(g.public,601));
});
test('A 改 B 再改回 A 以最後時間排名，先亂答不能保留速度優勢',()=>{
  const players={a:{},b:{},c:{},d:{}};
  const answers={a:{selectedOption:'A',submittedAt:500},b:{selectedOption:'A',submittedAt:200},c:{selectedOption:'A',submittedAt:300},d:{selectedOption:'A',submittedAt:400}};
  const scores=questionScores(players,answers,bank[0]);assert.deepEqual(['a','b','c','d'].map(uid=>scores[uid].speedBonus),[0,3,2,1]);
});
