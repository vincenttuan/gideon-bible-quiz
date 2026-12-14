import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import * as s from 'firebase/database';
import {createGameService} from '../js/game-service.js';
import {commandIdentity} from '../js/host-controls.js';
import {demoBank} from '../js/demo.js';
const env=await initializeTestEnvironment({projectId:'demo-gideon-quiz',database:{host:'127.0.0.1',port:9000,rules:await readFile(new URL('../firebase/database.rules.json',import.meta.url),'utf8')}});
const google={email:'vincenttuan@gmail.com',email_verified:true,firebase:{sign_in_provider:'google.com'}};
const anon={firebase:{sign_in_provider:'anonymous'}};
const db=(uid,claims)=>env.authenticatedContext(uid,claims).database();
function waitForValue(ref,accept){
  return new Promise((resolve,reject)=>{
    let stop=()=>{};
    const timer=setTimeout(()=>{stop();reject(new Error('Presence update timed out'));},5000);
    stop=s.onValue(ref,snap=>{if(accept(snap.val())){clearTimeout(timer);stop();resolve();}},error=>{clearTimeout(timer);reject(error);});
  });
}
try{
 for(const hostEmail of ['vincenttuan@gmail.com','gideonwarriors.publisher@gmail.com']){
  const hostClaims={...google,email:hostEmail};
  await env.clearDatabase();
  await env.withSecurityRulesDisabled(c=>s.set(s.ref(c.database(),'admins/old-host'),true));
  const primary=db('primary',hostClaims),secondary=db('secondary',anon),player=db('player',anon);
  const host=createGameService({auth:{currentUser:{uid:'primary'}},db:primary,dbSdk:s});
  const stage=createGameService({auth:{currentUser:{uid:'secondary'}},db:secondary,dbSdk:s});
  await assertSucceeds(s.get(s.ref(primary,'googleHostAccess')));
  const id=await host.create('權限測試',demoBank),path=`games/${id}`;
  await assertSucceeds(s.get(s.ref(primary,`privateQuestionBanks/${id}`)));
  await assertSucceeds(s.get(s.ref(primary,'host2Requests')));
  await assertSucceeds(s.get(s.ref(primary,'host2Grants')));
  await assertSucceeds(s.get(s.ref(primary,'stageDevices')));
  await assertSucceeds(s.set(s.ref(primary,'stageControl'),{id:'test-command',action:'show',issuedAt:s.serverTimestamp()}));
  await assertSucceeds(s.set(s.ref(primary,'displaySettings'),{snowEnabled:true,snowSpeed:1,updatedAt:s.serverTimestamp()}));
  for(const [uid,claims] of [['other',{...google,email:'someone@gmail.com'}],['unverified',{...hostClaims,email_verified:false}],['password',{...hostClaims,firebase:{sign_in_provider:'password'}}],['old-host',{firebase:{sign_in_provider:'password'}}],['anonymous',anon]]){
    const client=db(uid,claims);
    await assertFails(s.get(s.ref(client,'googleHostAccess')));
    await assertFails(s.get(s.ref(client,`privateQuestionBanks/${id}`)));
    await assertFails(s.set(s.ref(client,'activeGameId'),id));
    await assertFails(s.set(s.ref(client,'host2Grants/secondary'),Date.now()+60000));
  }
  // A Google host in host2 uses the shared host Firebase app, without an anonymous grant.
  const directDb=db('direct-google',hostClaims);
  const directStage=createGameService({auth:{currentUser:{uid:'direct-google'}},db:directDb,dbSdk:s});
  assert.equal((await s.get(s.ref(primary,'host2Grants'))).exists(),false);
  await assertSucceeds(s.get(s.ref(directDb,'googleHostAccess')));
  assert.equal((await directStage.bank(id)).length,demoBank.length);
  const stopDirect=directStage.watchHost(id,()=>{},()=>{});
  await waitForValue(s.ref(directDb,path),value=>!!value);
  let directGame=(await s.get(s.ref(directDb,path))).val();
  await directStage.act(id,demoBank,'open',commandIdentity(directGame.public));
  directGame=(await s.get(s.ref(directDb,path))).val();assert.equal(directGame.public.status,'QUESTION_OPEN');
  await directStage.act(id,demoBank,'close-reveal',commandIdentity(directGame.public));
  directGame=(await s.get(s.ref(directDb,path))).val();assert.equal(directGame.public.status,'ANSWER_REVEALED');
  assert.equal((await s.get(s.ref(primary,'host2Requests'))).exists(),false);
  stopDirect();
  console.log('PASS: Google second console operates without request or grant: '+hostEmail);
  await assertFails(s.get(s.ref(secondary,path)));
  await assertSucceeds(s.set(s.ref(secondary,'host2Requests/secondary'),{name:'台上測試手機',requestedAt:s.serverTimestamp()}));
  await assertFails(s.set(s.ref(secondary,'host2Requests/another'),{name:'冒名',requestedAt:s.serverTimestamp()}));
  await assertFails(s.set(s.ref(secondary,'host2Requests/secondary'),{name:'台上手機',requestedAt:s.serverTimestamp(),approved:true}));
  const tabA=db('secondary',anon),tabB=db('secondary',anon);
  const presenceA=s.ref(tabA,'host2Presence/secondary/tabA'),presenceB=s.ref(tabB,'host2Presence/secondary/tabB');
  await s.onDisconnect(presenceA).remove();await assertSucceeds(s.set(presenceA,1));
  await s.onDisconnect(presenceB).remove();await assertSucceeds(s.set(presenceB,1));
  await assertFails(s.set(s.ref(player,'host2Presence/secondary/forged'),1));
  await assertFails(s.set(s.ref(tabA,'host2Presence/secondary/bad'),true));
  await assertFails(s.get(s.ref(player,'host2Presence')));
  const observed=s.ref(primary,'host2Presence/secondary');
  await waitForValue(observed,v=>v?.tabA===1&&v?.tabB===1);
  s.goOffline(tabA);await waitForValue(observed,v=>!v?.tabA&&v?.tabB===1);
  s.goOffline(tabB);await waitForValue(observed,v=>v===null);
  s.goOnline(tabA);await s.onDisconnect(presenceA).remove();await s.set(presenceA,1);
  await waitForValue(observed,v=>v?.tabA===1);
  await s.remove(presenceA);await waitForValue(observed,v=>v===null);
  console.log('PASS: presence ownership, two tabs, disconnect cleanup, reconnect, explicit leave.');
  await assertFails(s.set(s.ref(primary,'host2Grants/secondary'),Date.now()+86400000));
  await assertSucceeds(s.set(s.ref(primary,'host2Grants/secondary'),Date.now()+60000));
  await assertSucceeds(s.get(s.ref(secondary,`privateQuestionBanks/${id}`)));
  await assertFails(s.set(s.ref(secondary,'activeGameId'),'another-game-id'));
  await assertFails(s.remove(s.ref(secondary,path)));
  await assertFails(s.set(s.ref(secondary,`privateQuestionBanks/${id}`),demoBank));
  await assertFails(s.get(s.ref(secondary,'host2Requests')));
  await assertSucceeds(s.get(s.ref(player,`${path}/public`)));
  const stop=stage.watchHost(id,()=>{},()=>{});
  await new Promise(resolve=>{const off=s.onValue(s.ref(secondary,path),snap=>{if(snap.exists()){off();resolve();}});});
  let game=(await s.get(s.ref(primary,path))).val();
  await stage.act(id,demoBank,'open',commandIdentity(game.public));
  game=(await s.get(s.ref(primary,path))).val();assert.equal(game.public.status,'QUESTION_OPEN');
  await stage.act(id,demoBank,'close-reveal',commandIdentity(game.public));
  game=(await s.get(s.ref(primary,path))).val();assert.equal(game.public.status,'ANSWER_REVEALED');
  await assertSucceeds(s.remove(s.ref(primary,'host2Grants/secondary')));
  await assertFails(s.update(s.ref(secondary,`${path}/public`),{status:'FINISHED'}));
  await assertFails(s.get(s.ref(db('secondary',anon),`privateQuestionBanks/${id}`)));
  await env.withSecurityRulesDisabled(c=>s.set(s.ref(c.database(),'host2Grants/secondary'),Date.now()-1));
  await assertFails(s.update(s.ref(secondary,`${path}/public`),{status:'FINISHED'}));
  await assertSucceeds(s.set(s.ref(primary,'host2Grants/secondary'),Date.now()+60000));
  await assertSucceeds(s.remove(s.ref(primary,'host2Grants')));
  await assertFails(s.update(s.ref(secondary,`${path}/public`),{status:'FINISHED'}));
  await assertSucceeds(s.get(s.ref(player,`${path}/public`)));
  stop();
  console.log('PASS: Google owner; wrong/unverified/password/legacy denied; request ownership; approval; game actions; revoke; expiry; close all; player public access.');
  console.log('PASS: full host authorization for '+hostEmail);
 }
}finally{await env.cleanup();}
