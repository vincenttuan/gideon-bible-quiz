import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameService} from '../js/game-service.js';
import {roundIdentity} from '../js/round-identity.js';
const bank=[{id:'q1',difficulty:'基本',correctAnswer:'A'},{id:'q2',difficulty:'進階',correctAnswer:'B'}];
function setup(status='QUESTION_OPEN'){
 let game={public:{status,currentQuestion:bank[0],currentQuestionIndex:0,totalQuestions:2,openedAt:100,autoCloseEnabled:false},players:{a:{displayName:'甲'},b:{displayName:'乙'}},answers:{q1:{a:{selectedOption:'A',submittedAt:200}}},openedTimes:{q1:100}};
 if(status!=='QUESTION_OPEN'){game.public.closedAt=500;game.closedTimes={q1:500};}
 let calls=0,after=()=>{};const resolve=x=>x&&typeof x==='object'?(x['.sv']==='timestamp'?1000:Object.fromEntries(Object.entries(x).map(([k,v])=>[k,resolve(v)]))):x;
 const api=createGameService({db:{},auth:{currentUser:{uid:'host'}},dbSdk:{ref:(_,p)=>p,serverTimestamp:()=>({'.sv':'timestamp'}),async runTransaction(_,fn){calls++;const next=fn(structuredClone(game));if(next===undefined)return {committed:false};game=resolve(next);await after(calls);return {committed:true};}}});
 return {api,get game(){return game;},set game(g){game=g;},after:fn=>after=fn};
}
for(const status of ['QUESTION_OPEN','QUESTION_CLOSED','ANSWER_REVEALED'])test(`合併揭曉 ${status}：停止時間已解析、漏答時間完整、重試不加兩次分`,async()=>{
 const t=setup(status),expected=roundIdentity(t.game.public);await t.api.act('game-one',bank,'close-reveal',expected);assert.equal(t.game.public.status,'ANSWER_REVEALED');assert.equal(typeof t.game.public.closedAt,'number');assert.equal(t.game.scores.a.totalScore,4);assert.equal(t.game.scores.b.totalAnswerTime,t.game.public.closedAt-100);const before=structuredClone(t.game.scores);await t.api.act('game-one',bank,'close-reveal',expected);assert.deepEqual(t.game.scores,before);
});
test('停止成功但公布失敗，重試只重算一次且保留原停止時間',async()=>{const t=setup();t.after(n=>{if(n===1)throw Error('network');});await assert.rejects(t.api.act('game-one',bank,'close-reveal',roundIdentity(t.game.public)),/network/);assert.equal(t.game.public.status,'QUESTION_CLOSED');t.after(()=>{});await t.api.act('game-one',bank,'close-reveal',roundIdentity(t.game.public));assert.equal(t.game.scores.a.totalScore,4);assert.equal(t.game.public.closedAt,1000);});
for(const change of ['reset','next'])test(`兩步之間 ${change} 不得公布錯題`,async()=>{const t=setup(),expected=roundIdentity(t.game.public);t.after(n=>{if(n===1){if(change==='reset')t.game.public.resetVersion=1;else t.game.public.currentQuestion=bank[1];t.game.public.status='QUESTION_OPEN';}});await assert.rejects(t.api.act('game-one',bank,'close-reveal',expected),/題目已切換/);assert.equal(t.game.public.status,'QUESTION_OPEN');assert.equal(t.game.scores,undefined);});
test('倒數已過期時以截止點計時，不把公布的延遲算進漏答',async()=>{const t=setup();t.game.public.autoCloseEnabled=true;t.game.public.autoCloseStartedAt=100;await t.api.act('game-one',bank,'close-reveal',roundIdentity(t.game.public));assert.equal(t.game.public.closedAt,5100);assert.equal(t.game.scores.b.totalAnswerTime,5000);});
test('沒有當題識別或場次未開始，不能使用過期的合併操作',async()=>{const t=setup();await assert.rejects(t.api.act('game-one',bank,'close-reveal'),/題目已切換/);t.game.public={status:'WAITING'};await assert.rejects(t.api.act('game-one',bank,'close-reveal',{questionId:'q1',resetVersion:0}),/題目已切換/);});
