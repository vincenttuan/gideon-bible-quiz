import test from 'node:test';
import assert from 'node:assert/strict';
import {requiresReconnect,disconnectPlayers} from '../js/session-control.js';
test('每次全部踢出均使舊連線失效，答案分數與題目完整保留',()=>{
 for(const status of ['WAITING','QUESTION_OPEN','QUESTION_CLOSED','ANSWER_REVEALED','FINISHED']){
  const g={public:{status,currentQuestionIndex:1},players:{p:{displayName:'甲'}},answers:{q:{p:{selectedOption:'A'}}},scores:{p:{totalScore:6}}},before=structuredClone(g);
  assert.equal(requiresReconnect(g.public,0),false);
  disconnectPlayers(g);assert.equal(requiresReconnect(g.public,0),true);assert.equal(requiresReconnect(g.public,1),false);
  disconnectPlayers(g);assert.equal(requiresReconnect(g.public,1),true);assert.equal(requiresReconnect(g.public,2),false);
  delete g.public.rejoinVersion;assert.deepEqual(g,before);
 }
 assert.throws(()=>disconnectPlayers(null),/不存在/);
});
