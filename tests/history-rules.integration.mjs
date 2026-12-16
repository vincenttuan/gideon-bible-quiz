import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import * as s from 'firebase/database';
import {createGameService} from '../js/game-service.js';
import {demoBank} from '../js/demo.js';
const env=await initializeTestEnvironment({projectId:'demo-gideon-quiz',database:{host:'127.0.0.1',port:9000,rules:await readFile(new URL('../firebase/database.rules.json',import.meta.url),'utf8')}});
const google={email_verified:true,firebase:{sign_in_provider:'google.com'}};
const anon={firebase:{sign_in_provider:'anonymous'}};
try{
 for(const email of ['vincenttuan@gmail.com','gideonwarriors.publisher@gmail.com']){
  await env.clearDatabase();
  const primary=env.authenticatedContext('host',{...google,email}).database();
  const player=env.authenticatedContext('player',anon).database();
  const secondary=env.authenticatedContext('stage',anon).database();
  const api=createGameService({auth:{currentUser:{uid:'host'}},db:primary,dbSdk:s});
  const stage=createGameService({auth:{currentUser:{uid:'stage'}},db:secondary,dbSdk:s});
  const id=await api.create('封存整合測試',demoBank);
  await s.set(s.ref(primary,'host2Grants/stage'),Date.now()+60000);
  const p=createGameService({auth:{currentUser:{uid:'player'}},db:player,dbSdk:s});
  await p.join(id,{displayName:'測試玩家'});
  const stopHost=api.watchHost(id,()=>{}),stopStage=stage.watchHost(id,()=>{});
  await new Promise((resolve,reject)=>s.onValue(s.ref(primary,`games/${id}`),()=>resolve(),reject,{onlyOnce:true}));
  await new Promise((resolve,reject)=>s.onValue(s.ref(secondary,`games/${id}`),()=>resolve(),reject,{onlyOnce:true}));
  await api.act(id,demoBank,'open');await p.answer(id,'demo1','D');
  await s.get(s.ref(secondary,`games/${id}`));
  await stage.act(id,demoBank,'end');
  let history=await assertSucceeds(api.listHistory());assert.equal(history.length,1);
  assert.equal(history[0].public.leaderboard[0].totalScore,4);
  assert.equal(history[0].public.scoredQuestions,1);assert.ok(Number.isFinite(history[0].public.endedAt));
  await assertFails(s.get(s.ref(player,`games/${id}/archives`)));
  await assertFails(s.get(s.ref(player,'games')));
  await assertFails(stage.listHistory());
  await assertFails(s.remove(s.ref(primary,`games/${id}`))); // stale clients cannot wipe archives
  await assertFails(s.set(s.ref(primary,`games/${id}`),{public:{title:'舊版重設',status:'WAITING'}}));
  await api.reset(id);assert.equal((await api.listHistory()).length,1);
  const reset=(await s.get(s.ref(primary,`games/${id}`))).val();assert.equal(reset.public.status,'WAITING');assert.equal(reset.answers,undefined);
  await api.act(id,demoBank,'open');await p.answer(id,'demo1','D',1);
  await api.reset(id);history=await api.listHistory();assert.equal(history.length,2);
  assert.equal(history[0].public.leaderboard[0].totalScore,4);
  const next=await api.create('下一場',demoBank,{replaceId:id});assert.equal((await api.listHistory()).length,3);
  await api.deleteHistory(id,'run-1');assert.equal((await api.listHistory()).length,2);
  await api.deleteHistory(id,'run-2');await api.deleteHistory(id,'run-0');
  assert.equal((await s.get(s.ref(primary,`games/${id}`))).exists(),false);
  assert.equal(await api.activeGameId(),next);
  await api.remove(next);assert.equal(await api.activeGameId(),null);assert.equal((await api.listHistory()).length,1);
  await api.deleteHistory(next,'run-0');assert.equal((await api.listHistory()).length,0);
  stopHost();stopStage();console.log(`History archive/reset/delete permissions PASS: ${email}`);
 }
}finally{await env.cleanup();}
