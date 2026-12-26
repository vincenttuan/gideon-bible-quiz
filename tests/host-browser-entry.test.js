import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import {startHostEntry,HOST_URL,EXTERNAL_HOST_URL} from '../js/host-browser-entry.js';
import {createHostGoogleAuth} from '../js/host-google-auth.js';
import {isUnsafeHostBrowser,needsHostBrowserConfirmation} from '../js/host-browser-policy.js';

const lineAgents=[
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Line/15.1.0',
  'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36 Line/15.1.1',
];
async function fixture(userAgent,search='',copyFails=false){
  const nodes=Object.fromEntries(['host-external-link','host-url','host-copy-url','host-copy-status','login-form','google-login','host-browser-help','host-browser-message','host-browser-continue'].map(id=>[id,{hidden:false,disabled:true,open:false,focus(){this.focused=true;},select(){this.selected=true;}}]));
  nodes['host-browser-message'].hidden=true;
  nodes['host-browser-continue'].disabled=false;
  let loads=0,copied;const navigations=[];
  const result=await startHostEntry({userAgent,search,navigateExternal:async url=>navigations.push(url),document:{getElementById:id=>nodes[id]},clipboard:{writeText:async text=>{if(copyFails)throw new Error('denied');copied=text;}},loadHost:async()=>{loads++;nodes['google-login'].disabled=false;}});
  return {nodes,result,navigations,get loads(){return loads;},copied:()=>copied};
}
for(const ua of lineAgents)test(`LINE prevents auth initialization: ${ua.includes('iPhone')?'iOS':'Android'}`,async()=>{
  const f=await fixture(ua);
  assert.equal(f.loads,0);
  assert.equal(f.result,'external-browser-required');
  assert.equal(f.nodes['login-form'].hidden,true);
  assert.equal(f.nodes['google-login'].disabled,true);
  assert.equal(f.nodes['host-browser-help'].open,true);
  assert.equal(f.nodes['host-browser-message'].hidden,false);
  assert.equal(f.nodes['host-external-link'].href,EXTERNAL_HOST_URL);
  assert.deepEqual(f.navigations,[EXTERNAL_HOST_URL]);
});
test('external-browser flag does not bypass LINE detection or cause a redirect loop',async()=>{
  const f=await fixture(lineAgents[0],'?openExternalBrowser=1');assert.deepEqual(f.navigations,[]);assert.equal(f.loads,0);assert.equal(f.nodes['host-browser-help'].open,true);
});
for(const ua of ['Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36'])test(`normal or unknown browser retains Google login and fallback: ${ua}`,async()=>{
  const f=await fixture(ua,'?openExternalBrowser=1');assert.equal(f.loads,1);assert.equal(f.nodes['login-form'].hidden,false);assert.equal(f.nodes['google-login'].disabled,false);assert.equal(f.nodes['host-browser-message'].hidden,true);assert.equal(f.nodes['host-external-link'].href,EXTERNAL_HOST_URL);
});
test('LINE can still use local demo without Google',async()=>{
  const f=await fixture(lineAgents[0],'?mode=demo');assert.equal(f.loads,1);
});
test('copy contains only fixed public host URL; denied clipboard provides manual selection',async()=>{
  const f=await fixture(lineAgents[0]);await f.nodes['host-copy-url'].onclick();assert.equal(f.copied(),HOST_URL);assert.match(f.nodes['host-copy-status'].textContent,/已複製/);
  const denied=await fixture(lineAgents[0],'',true);await denied.nodes['host-copy-url'].onclick();assert.equal(denied.nodes['host-url'].focused,true);assert.equal(denied.nodes['host-url'].selected,true);assert.match(denied.nodes['host-copy-status'].textContent,/長按/);
});
test('auth API itself rejects LINE before creating any popup',async()=>{
  let prepared=0,popups=0;
  const api=createHostGoogleAuth(async()=>{prepared++;return {auth:{},authSdk:{GoogleAuthProvider:class{setCustomParameters(){}},signInWithPopup:async()=>{popups++;}}};},{userAgent:()=>lineAgents[0]});
  await assert.rejects(api.hostLogin(),/Chrome 或 Safari/);assert.equal(prepared,0);assert.equal(popups,0);
  await api.prepare();await assert.rejects(api.hostLogin(),/Chrome 或 Safari/);assert.equal(popups,0);
});
test('module load failure remains observable for page-level recovery',async()=>{
  const f=await fixture('Desktop');
  await assert.rejects(startHostEntry({userAgent:'Desktop',document:{getElementById:id=>f.nodes[id]},loadHost:async()=>{throw new Error('offline');}}),/offline/);
});

const embeddedAgents=[
  'Mozilla/5.0 (Linux; Android 15; Pixel; wv) AppleWebKit/537.36 Version/4.0 Chrome/130.0 Mobile Safari/537.36',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
  'Mozilla/5.0 Mobile Line/15',
];
for(const ua of embeddedAgents)test(`unmarked or nonstandard embedded browser never initializes Google: ${ua}`,async()=>{
  const f=await fixture(ua);assert.equal(f.loads,0);assert.equal(f.nodes['host-browser-continue'].hidden,true);
  await f.nodes['host-browser-continue'].onclick();assert.equal(f.loads,0);
  const api=createHostGoogleAuth(async()=>{throw new Error('must not initialize');},{userAgent:()=>ua});
  await assert.rejects(api.hostLogin(),/Chrome 或 Safari/);
});
for(const ua of [
  'Mozilla/5.0 (Linux; Android 15) Chrome/130.0 Mobile Safari/537.36',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (iPhone) CriOS/130.0 Mobile/15E148',
])test(`normal mobile browser shows Google directly without parameters: ${ua}`,async()=>{
  const f=await fixture(ua);assert.equal(f.loads,1);assert.equal(f.nodes['login-form'].hidden,false);assert.deepEqual(f.navigations,[]);
});
for(const ua of ['', 'Unidentified Mobile'])test(`unidentified browser requires an explicit step before login: ${ua}`,async()=>{
  const f=await fixture(ua,'?openExternalBrowser=1');
  assert.equal(f.loads,0);assert.equal(f.nodes['login-form'].hidden,true);assert.equal(f.nodes['host-browser-continue'].hidden,false);
  await f.nodes['host-browser-continue'].onclick();
  assert.equal(f.loads,1);assert.equal(f.nodes['login-form'].hidden,false);assert.equal(f.nodes['google-login'].disabled,false);
  await f.nodes['host-browser-continue'].onclick();assert.equal(f.loads,1);
});
test('mobile hint only prompts for unknown browsers, not recognized Chrome or Safari',()=>{
  assert.equal(needsHostBrowserConfirmation('Desktop',true),true);
  assert.equal(needsHostBrowserConfirmation('Desktop Safari/605.1',true),false);
  assert.equal(isUnsafeHostBrowser('Desktop Safari/605.1'),false);
});
test('confirmation reports load failures and permits retry without opening login',async()=>{
  const f=await fixture('');let errors=0,attempts=0;
  await startHostEntry({userAgent:'',document:{getElementById:id=>f.nodes[id]},onError:()=>errors++,loadHost:async()=>{attempts++;throw new Error('offline');}});
  await f.nodes['host-browser-continue'].onclick();await f.nodes['host-browser-continue'].onclick();
  assert.equal(errors,2);assert.equal(attempts,2);assert.equal(f.nodes['login-form'].hidden,true);
});

// release.js runs before modules: it must not erase the loop-prevention flag.
test('release URL cleanup preserves handoff flag but removes unrelated parameters',()=>{
  const source=readFileSync(new URL('../js/release.js',import.meta.url),'utf8');
  let next;
  runInNewContext(source,{URL,location:{href:HOST_URL+'?openExternalBrowser=1&v=old'},history:{replaceState:(_,__,url)=>{next=url.href;}}});
  assert.equal(next,EXTERNAL_HOST_URL);
});
test('blocked automatic navigation leaves manual fallback usable and never loads auth',async()=>{
  const f=await fixture(lineAgents[1]);
  const result=await startHostEntry({userAgent:lineAgents[1],document:{getElementById:id=>f.nodes[id]},navigateExternal:async()=>{throw new Error('blocked');},loadHost:async()=>{throw new Error('auth must stay unloaded');}});
  assert.equal(result,'external-browser-required');
  assert.equal(f.nodes['host-browser-help'].open,true);assert.equal(f.nodes['login-form'].hidden,true);
});
test('handoff ignores untrusted URL targets and does not forward credentials',async()=>{
  const f=await fixture(lineAgents[1],'?next=https://example.com&code=example');
  assert.deepEqual(f.navigations,[EXTERNAL_HOST_URL]);
});
test('LINE handoff and manual copy preserve only a valid preset bank ID',async()=>{
  const bank='test-bank_012345';
  const f=await fixture(lineAgents[1],'?bank='+bank+'&next=https://example.com&code=unused');
  assert.deepEqual(f.navigations,[EXTERNAL_HOST_URL+'&bank='+bank]);
  await f.nodes['host-copy-url'].onclick();
  assert.equal(f.copied(),HOST_URL+'?bank='+bank);
  assert.equal(f.loads,0);
  const invalid=await fixture(lineAgents[1],'?bank=https://example.com');
  assert.deepEqual(invalid.navigations,[EXTERNAL_HOST_URL]);
  const source=readFileSync(new URL('../js/release.js',import.meta.url),'utf8');
  let next;
  runInNewContext(source,{URL,location:{href:f.navigations[0]+'&v=old&code=unused'},history:{replaceState:(_,__,url)=>{next=url.href;}}});
  assert.equal(next,f.navigations[0]);
});
