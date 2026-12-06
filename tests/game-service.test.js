import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameService} from '../js/game-service.js';
const questions=Array.from({length:15},(_,i)=>({id:`q${i+1}`,difficulty:'測試',points:(Math.floor(i/3)+1)*2,question:'題目',options:{A:'A',B:'B',C:'C',D:'D'},correctAnswer:'A',scripture:'經文',explanation:'解析',trap:'陷阱'}));
test('建立與清除場次使用 Firebase 根參照，不傳入空字串路徑',async()=>{
 const db={},writes=[];
 const sdk={ref(database,path){assert.equal(database,db);assert.notEqual(path,'','Firebase rejects an explicitly empty child path');return {path};},serverTimestamp:()=>({'.sv':'timestamp'}),async update(target,changes){writes.push({target,changes});}};
 const api=createGameService({auth:{currentUser:{uid:'host'}},db,dbSdk:sdk});
 const id=await api.create('測試場',questions);
 assert.equal(writes[0].target.path,undefined);assert.deepEqual(Object.keys(writes[0].changes).sort(),[`games/${id}`,`privateQuestionBanks/${id}/questions`]);
 assert.equal(writes[0].changes[`games/${id}`].public.status,'WAITING');assert.equal(writes[0].changes[`privateQuestionBanks/${id}/questions`].length,15);
 await api.remove(id);assert.equal(writes[1].target.path,undefined);assert.deepEqual(writes[1].changes,{[`games/${id}`]:null,[`privateQuestionBanks/${id}`]:null});
 await assert.rejects(api.remove(''),/遊戲連結/);assert.equal(writes.length,2);
});
