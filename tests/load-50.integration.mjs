import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {initializeTestEnvironment} from '@firebase/rules-unit-testing';
import * as s from 'firebase/database';
import {createGameService} from '../js/game-service.js';
import {demoBank} from '../js/demo.js';
const env=await initializeTestEnvironment({projectId:'demo-gideon-quiz',database:{host:'127.0.0.1',port:9000,rules:await readFile(new URL('../firebase/database.rules.json',import.meta.url),'utf8')}});
const bank=Array.from({length:5},(_,i)=>({...demoBank[i%3],id:`load${i}`}));
const stops=[],errors=[],counts=new Map();let game,secondGame,transactions=0,roster;
const wait=async(check,label)=>{const end=Date.now()+20000;while(!check()){if(errors.length)throw errors[0];if(Date.now()>end)throw new Error(`Timed out: ${label}`);await new Promise(r=>setTimeout(r,25));}};
const anon={firebase:{sign_in_provider:'anonymous'}};
const api=(uid,db,count=false)=>createGameService({auth:{currentUser:{uid}},db,dbSdk:count?{...s,runTransaction:(...args)=>{transactions++;return s.runTransaction(...args);}}:s});
const start=performance.now();
try{
 await env.clearDatabase();
 const hostDb=env.authenticatedContext('host',{email:'vincenttuan@gmail.com',email_verified:true,firebase:{sign_in_provider:'google.com'}}).database();
 const secondDb=env.authenticatedContext('second',{email:'gideonwarriors.publisher@gmail.com',email_verified:true,firebase:{sign_in_provider:'google.com'}}).database();
 const host=api('host',hostDb,true),second=api('second',secondDb,true),id=await host.create('50 人獨立連線負載測試',bank);
 stops.push(host.watchHost(id,g=>{game=g;},e=>errors.push(e)),second.watchHost(id,g=>{secondGame=g;},e=>errors.push(e)));
 const players=Array.from({length:50},(_,i)=>{const uid=`p${String(i).padStart(2,'0')}`,db=env.authenticatedContext(uid,anon).database();return {uid,db,api:api(uid,db)};});
 const tv=api('tv',env.authenticatedContext('tv',anon).database());
 stops.push(tv.watchOnlinePlayers(id,value=>{roster=value;},e=>errors.push(e)),tv.watchPublic(id,()=>{},e=>errors.push(e)));
 for(const p of players){stops.push(p.api.watchOnlineCount(id,n=>counts.set(p.uid,n),e=>errors.push(e)),p.api.watchPublic(id,()=>{},e=>errors.push(e)));}
 await Promise.all(players.map(async p=>{await p.api.join(id,{displayName:`測試 ${p.uid}`});const ref=s.ref(p.db,`games/${id}/presence/${p.uid}/tab`);await s.onDisconnect(ref).remove();await s.set(ref,0);}));
 await wait(()=>counts.size===50&&[...counts.values()].every(n=>n===50)&&Object.keys(roster || {}).length===50&&Object.keys(game?.players || {}).length===50,'50 players online');
 await host.syncCounts(id,game);await wait(()=>game.public.statistics.total===50&&secondGame.public.statistics.total===50,'initial stats');
 const beforeIdle=transactions;
 for(let i=0;i<500;i++)await Promise.all([host.syncCounts(id,game),second.syncCounts(id,secondGame)]);
 assert.equal(transactions-beforeIdle,0);console.log('PASS: 50 player sessions + TV + two hosts; 1,000 idle sync calls = 0 database transactions.');
 const timings=[];
 for(let round=0;round<5;round++){
  await host.setAutoClose(id,false);await host.act(id,bank,'open');
  await wait(()=>game.public.status==='QUESTION_OPEN'&&game.public.currentQuestionIndex===round,'round open');
  const q=bank[round],t=performance.now();
  const active=round===1?players.slice(0,49):players;
  const ownStops=active.map(p=>p.api.watchOwn(id,q.id,()=>{},e=>errors.push(e)));
  if(round===1){s.goOffline(players[49].db);await wait(()=>Object.keys(roster).length===49,'disconnect');}
  await Promise.all(active.map((p,i)=>p.api.answer(id,q.id,i%7===0?'B':q.correctAnswer)));
  await Promise.all(active.slice(0,10).map(async p=>{const wrong=q.correctAnswer==='A'?'C':'A';await p.api.answer(id,q.id,wrong);await p.api.answer(id,q.id,q.correctAnswer);}));
  await wait(()=>Object.keys(game.answers?.[q.id] || {}).length===active.length,'answers committed');
  timings.push(Math.round(performance.now()-t));
  await Promise.all(Array.from({length:10},()=>host.syncCounts(id,game)));
  await host.act(id,bank,'close-reveal',{questionId:q.id,resetVersion:0});
  await wait(()=>game.public.status==='ANSWER_REVEALED','revealed');
  ownStops.forEach(stop=>stop());
  if(round===1){s.goOnline(players[49].db);await s.set(s.ref(players[49].db,`games/${id}/presence/p49/tab`),0);await wait(()=>[...counts.values()].every(n=>n===50),'reconnected');}
  console.log(`PASS: round ${round+1}, ${active.length} players, ten answer revisions, ${timings.at(-1)} ms local batch.`);
 }
 await host.act(id,bank,'finish');await wait(()=>game.public.status==='FINISHED','finished');
 const scores=new Map(game.public.leaderboard.map(r=>[r.uid,r]));
 for(const p of players){
  let base=0,bonus=0,elapsed=0,correct=0;
  for(const q of bank){
   const answer=game.answers[q.id]?.[p.uid],end=answer?.submittedAt ?? game.closedTimes[q.id];
   elapsed+=Math.max(0,Math.min(end,game.closedTimes[q.id])-game.openedTimes[q.id]);
   if(answer?.selectedOption===q.correctAnswer){base+=q.points;correct++;const order=Object.entries(game.answers[q.id]).filter(([,a])=>a.selectedOption===q.correctAnswer).sort(([u,a],[v,b])=>a.submittedAt-b.submittedAt||(u<v?-1:u>v?1:0)).findIndex(([uid])=>uid===p.uid);bonus+=order<3?3-order:0;}
  }
  const row=scores.get(p.uid);assert.equal(row.rawScore,base);assert.equal(row.speedBonus,bonus);assert.equal(row.totalScore,base+bonus);assert.equal(row.totalAnswerTime,elapsed);assert.equal(row.correctCount,correct);
 }
 const saved=structuredClone(game.public.leaderboard);assert.equal(scores.get('p49').answeredCount,4);
 await host.reset(id);await wait(()=>game.public.status==='WAITING','reset');
 const history=await host.listHistory();assert.equal(history.length,1);assert.deepEqual(history[0].public.leaderboard,saved);assert.equal(game.answers,undefined);assert.equal(game.archives,undefined);
 await host.disconnectAll(id);await wait(()=>[...counts.values()].every(n=>n===0)&&Object.keys(roster).length===0,'kick all');
 await Promise.all(players.map(async p=>{await p.api.reconnect(id,1);await s.set(s.ref(p.db,`games/${id}/presence/${p.uid}/tab`),1);}));
 await wait(()=>[...counts.values()].every(n=>n===50)&&Object.keys(roster).length===50,'50 rejoined');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({result:'PASS',players:50,rounds:5,answerWrites:349,idleTransactions:0,batchMs:timings,elapsedMs:Math.round(performance.now()-start),verified:'scores, speed order, missed answer, time, disconnect, reset archive, kick/rejoin, TV/player counts'}));
}finally{stops.forEach(stop=>stop());await env.cleanup();}
