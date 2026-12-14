import test from 'node:test';
import assert from 'node:assert/strict';
import {createHostGoogleAuth} from '../js/host-google-auth.js';
const good={email:'vincenttuan@gmail.com',email_verified:true,firebase:{sign_in_provider:'google.com'}};
function fixture(claims=good,{denied=false,popupError=null}={}){
  let reads=0,signOuts=0,listener;
  const user={uid:'owner',getIdTokenResult:async()=>({claims})};
  const ctx={auth:{currentUser:user},db:{},dbSdk:{ref:(_db,path)=>path,get:async path=>{assert.equal(path,'googleHostAccess');reads++;if(denied)throw new Error('PERMISSION_DENIED');}},authSdk:{GoogleAuthProvider:class{setCustomParameters(p){assert.equal(p.prompt,'select_account');}},signInWithPopup:async()=>{if(popupError)throw {code:popupError};},signOut:async auth=>{signOuts++;auth.currentUser=null;},onIdTokenChanged:(_auth,cb)=>{listener=cb;return()=>{};}}};
  return {api:createHostGoogleAuth(async()=>ctx),ctx,reads:()=>reads,signOuts:()=>signOuts,emit:async user=>listener(user)};
}
test('Google owner must also pass database server authorization',async()=>{
  const f=fixture();assert.equal(await f.api.isAdmin(),true);assert.equal(f.reads(),1);
  const denied=fixture(good,{denied:true});await assert.rejects(denied.api.isAdmin(),/PERMISSION/);
});
for(const [name,claims] of [
  ['different Google account',{...good,email:'other@example.com'}],
  ['unverified Google account',{...good,email_verified:false}],
  ['same email signed in by password',{...good,firebase:{sign_in_provider:'password'}}],
  ['anonymous session',{firebase:{sign_in_provider:'anonymous'}}],
])test(`reject ${name}`,async()=>{const f=fixture(claims);assert.equal(await f.api.isAdmin(),false);assert.equal(f.reads(),0);await assert.rejects(f.api.hostLogin(),/沒有主持人權限/);assert.equal(f.signOuts(),1);});
test('signed out user cannot enter',async()=>{const f=fixture();f.ctx.auth.currentUser=null;assert.equal(await f.api.isAdmin(),false);});
test('successful popup verifies server before returning user',async()=>{const f=fixture();await f.api.prepare();assert.equal((await f.api.hostLogin()).uid,'owner');assert.equal(f.reads(),1);});
test('popup failure is understandable and does not unlock controls',async()=>{for(const code of ['auth/popup-blocked','auth/popup-closed-by-user','auth/network-request-failed']){const f=fixture(good,{popupError:code});await f.api.prepare();await assert.rejects(f.api.hostLogin(),e=>!e.message.includes('auth/'));assert.equal(f.reads(),0);}});
test('session loss triggers lock',async()=>{const f=fixture();await f.api.prepare();let locked=0;f.api.watchSession(()=>locked++);await f.emit(f.ctx.auth.currentUser);await f.emit(null);assert.equal(locked,1);});

for(const email of ['vincenttuan@gmail.com','gideonwarriors.publisher@gmail.com']){
  test(`authorized Google host ${email} must pass server read`,async()=>{
    const claims={...good,email};const f=fixture(claims);
    await f.api.prepare();assert.equal((await f.api.hostLogin()).uid,'owner');assert.equal(f.reads(),1);
    const denied=fixture(claims,{denied:true});await denied.api.prepare();
    await assert.rejects(denied.api.hostLogin(),/PERMISSION/);
  });
  for(const patch of [{email_verified:false},{firebase:{sign_in_provider:'password'}},{firebase:{sign_in_provider:'anonymous'}}]){
    test(`reject invalid credentials for ${email}: ${JSON.stringify(patch)}`,async()=>{
      const f=fixture({...good,email,...patch});assert.equal(await f.api.isAdmin(),false);assert.equal(f.reads(),0);
    });
  }
}
