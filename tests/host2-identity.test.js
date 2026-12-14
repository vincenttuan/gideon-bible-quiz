import test from 'node:test';
import assert from 'node:assert/strict';
import {createHost2Identity} from '../js/host2-identity.js';
import {createHostGoogleAuth} from '../js/host-google-auth.js';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const claims=email=>({email,email_verified:true,firebase:{sign_in_provider:'google.com'}});
function fixture(initialClaims,{denied=false,verification,prepareFails=false}={}){
  const events=[];let listener,popups=0,reads=0,unsubscribed=false;
  const user=token=>token?{uid:token.email||'anonymous',getIdTokenResult:async()=>({claims:token})}:null;
  const ctx={auth:{currentUser:user(initialClaims)},db:{},dbSdk:{ref:(_db,path)=>path,get:async()=>{reads++;if(denied)throw new Error('PERMISSION_DENIED');}},authSdk:{
    onIdTokenChanged:(_auth,cb)=>{listener=cb;return()=>{unsubscribed=true;};},
    GoogleAuthProvider:class{setCustomParameters(){}},signInWithPopup:()=>{popups++;return Promise.resolve();},signOut:async()=>{ctx.auth.currentUser=null;},
  }};
  const googleAuth=createHostGoogleAuth(async()=>{if(prepareFails)throw new Error('offline');return ctx;});
  if(verification)googleAuth.isAdmin=verification;
  const identity=createHost2Identity({googleAuth,onChecking:()=>events.push('checking'),onGoogle:(context,valid)=>{assert.equal(context,ctx);if(valid())events.push('google');},onApproval:valid=>{if(valid())events.push('approval');},onError:()=>events.push('error')});
  return {identity,events,ctx,get popups(){return popups;},get reads(){return reads;},get unsubscribed(){return unsubscribed;},emit:token=>{ctx.auth.currentUser=user(token);listener(ctx.auth.currentUser);}};
}
for(const email of ['vincenttuan@gmail.com','gideonwarriors.publisher@gmail.com'])test(`existing host session opens without approval or popup: ${email}`,async()=>{
  const f=fixture(claims(email));await f.identity.start();f.emit(claims(email));await tick();
  assert.deepEqual(f.events,['checking','google']);assert.equal(f.popups,0);assert.equal(f.reads,1);
});
for(const [name,token] of [['signed out',null],['other Google',claims('other@example.com')],['unverified',{...claims('gideonwarriors.publisher@gmail.com'),email_verified:false}],['password',{...claims('vincenttuan@gmail.com'),firebase:{sign_in_provider:'password'}}]])test(`${name} uses approval, never direct access`,async()=>{
  const f=fixture(token);await f.identity.start();f.emit(token);await tick();assert.deepEqual(f.events,['checking','approval']);assert.equal(f.reads,0);
});
test('server denial keeps controls locked and preserves approval fallback',async()=>{
  const token=claims('vincenttuan@gmail.com'),f=fixture(token,{denied:true});await f.identity.start();f.emit(token);await tick();assert.deepEqual(f.events,['checking','approval','error']);
});
test('Google sign-out immediately locks controls before restoring approval flow',async()=>{
  const token=claims('vincenttuan@gmail.com'),f=fixture(token);await f.identity.start();f.emit(token);await tick();
  f.emit(null);assert.equal(f.events.at(-1),'checking');await tick();assert.equal(f.events.at(-1),'approval');
});
test('slow previous authorization cannot reopen controls after sign-out',async()=>{
  const pending=[],f=fixture(null,{verification:()=>new Promise(resolve=>pending.push(resolve))});await f.identity.start();
  f.emit(claims('vincenttuan@gmail.com'));f.emit(null);pending[1](false);await tick();pending[0](true);await tick();
  assert.deepEqual(f.events,['checking','checking','approval']);
});
test('opening popup preserves synchronous click activation',async()=>{
  const f=fixture(claims('vincenttuan@gmail.com'));await f.identity.start();const login=f.identity.login();assert.equal(f.popups,1);await login;
});
test('unavailable Google initialization still offers anonymous approval',async()=>{
  const f=fixture(null,{prepareFails:true});await f.identity.start();assert.deepEqual(f.events,['checking','approval','error']);
});
test('disposing invalidates pending authorization and unsubscribes',async()=>{
  let resolve;const f=fixture(null,{verification:()=>new Promise(r=>resolve=r)});await f.identity.start();f.emit(claims('vincenttuan@gmail.com'));f.identity.dispose();resolve(true);await tick();
  assert.equal(f.unsubscribed,true);assert.deepEqual(f.events,['checking']);
});
