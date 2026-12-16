import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {startHost2Entry,HOST2_URL,HOST2_EXTERNAL_URL} from '../js/host2-browser-entry.js';

const embedded=[
  'Mozilla/5.0 (Linux; Android 15) Chrome/130.0 Mobile Safari/537.36 Line/15.1.1',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) AppleWebKit/605.1 Mobile/15E148 Line/15.1.0',
  'Mozilla/5.0 (Linux; Android 15; Pixel; wv) AppleWebKit/537.36 Version/4.0 Chrome/130.0 Mobile Safari/537.36',
];
async function fixture(userAgent,search='',{blockedNavigation=false,blockedClipboard=false,failedModule=false}={}){
  const ids=['host2-external-link','host2-external-url','host2-copy-url','host2-copy-status','host2-external-panel','host2-external-heading','host2-external-status','login-panel','workspace','google-login','request-access','connection'];
  const nodes=Object.fromEntries(ids.map(id=>[id,{hidden:false,disabled:false,focus(){this.focused=true;},select(){this.selected=true;}}]));
  const navigations=[];let loads=0,copied;
  const options={userAgent,search,document:{getElementById:id=>nodes[id]},clipboard:{writeText:async value=>{if(blockedClipboard)throw Error('blocked');copied=value;}},navigateExternal:async url=>{navigations.push(url);if(blockedNavigation)throw Error('blocked');},loadHost:async()=>{loads++;if(failedModule)throw Error('offline');}};
  const result=await startHost2Entry(options);
  return {nodes,navigations,loads,result,copied:()=>copied,options};
}
for(const ua of embedded)test(`embedded host2 hands off plain URL before loading Firebase: ${ua}`,async()=>{
  const f=await fixture(ua);assert.deepEqual(f.navigations,[HOST2_EXTERNAL_URL]);assert.equal(f.loads,0);
  assert.equal(f.nodes['login-panel'].hidden,true);assert.equal(f.nodes['workspace'].hidden,true);
  assert.equal(f.nodes['google-login'].disabled,true);assert.equal(f.nodes['request-access'].disabled,true);
  assert.equal(f.nodes['host2-external-panel'].hidden,false);
});
test('LINE ignoring external flag stays on recovery screen without redirect loop',async()=>{
  const f=await fixture(embedded[0],'?openExternalBrowser=1');assert.deepEqual(f.navigations,[]);assert.equal(f.loads,0);assert.equal(f.result,'external-browser-required');
});
for(const ua of ['Mozilla/5.0 (Android 15) Chrome/130.0 Mobile Safari/537.36','Mozilla/5.0 (iPhone) Version/18.0 Mobile/15E148 Safari/604.1','Mozilla/5.0 Chrome/130.0 Safari/537.36'])test(`standalone browser keeps host2 Google and approval flow: ${ua}`,async()=>{
  const f=await fixture(ua,'?openExternalBrowser=1');assert.equal(f.loads,1);assert.deepEqual(f.navigations,[]);assert.equal(f.nodes['host2-external-panel'].hidden,true);assert.equal(f.nodes['login-panel'].hidden,false);
});
test('blocked automatic handoff retains working manual and copy options',async()=>{
  const f=await fixture(embedded[0],'',{blockedNavigation:true});assert.equal(f.loads,0);assert.equal(f.nodes['host2-external-link'].href,HOST2_EXTERNAL_URL);
  await f.nodes['host2-copy-url'].onclick();assert.equal(f.copied(),HOST2_URL);
  const denied=await fixture(embedded[0],'',{blockedClipboard:true});await denied.nodes['host2-copy-url'].onclick();assert.equal(denied.nodes['host2-external-url'].selected,true);assert.match(denied.nodes['host2-copy-status'].textContent,/長按/);
});
test('handoff only uses canonical host2 URL and never forwards user-supplied query data',async()=>{
  const f=await fixture(embedded[0],'?next=https://example.com&code=example');assert.deepEqual(f.navigations,[HOST2_EXTERNAL_URL]);
});
test('local demo remains available in LINE without authentication handoff',async()=>{
  const f=await fixture(embedded[0],'?mode=demo');assert.equal(f.loads,1);assert.deepEqual(f.navigations,[]);
});
test('module failure is observable for visible page-level recovery',async()=>{
  await assert.rejects(fixture('Chrome/130.0','',{failedModule:true}),/offline/);
});
test('release cleanup preserves host2 loop marker before entry loads',()=>{
  let next;runInNewContext(readFileSync(new URL('../js/release.js',import.meta.url),'utf8'),{URL,location:{href:HOST2_EXTERNAL_URL+'&v=old'},history:{replaceState:(_,__,url)=>{next=url.href;}}});assert.equal(next,HOST2_EXTERNAL_URL);
});
test('host2 HTML loads entry gate instead of eagerly initializing controller',()=>{
  const html=readFileSync(new URL('../host2.html',import.meta.url),'utf8');
  assert.match(html,/src="js\/host2-entry-page\.js\?v=20261216-48"/);assert.doesNotMatch(html,/src="js\/host2\.js/);
});

test('duplicate tab is stopped before Google login, approval or controller loads',async()=>{
 const f=await fixture('Chrome/130.0');let loads=0,duplicates=0;
 const result=await startHost2Entry({...f.options,acquireTab:async()=>false,showDuplicate:()=>duplicates++,loadHost:()=>loads++});
 assert.equal(result,'duplicate-tab');assert.equal(loads,0);assert.equal(duplicates,1);
 assert.equal(f.nodes['login-panel'].hidden,true);assert.equal(f.nodes.workspace.hidden,true);
});

test('LINE handoff runs before any local tab ownership check',async()=>{
 const f=await fixture(embedded[0]);let checks=0;
 await startHost2Entry({...f.options,acquireTab:async()=>{checks++;return false;}});assert.equal(checks,0);
});

test('canonical host2 link reuses a named tab; external-browser marker stays stable like Bingo',()=>{
 const host=readFileSync(new URL('../host.html',import.meta.url),'utf8');
 assert.match(host,/href="host2.html" target="gideon-bible-host2"/);
 const entry=readFileSync(new URL('../js/host2-entry-page.js',import.meta.url),'utf8');
 assert.doesNotMatch(entry,/searchParams\.delete\('openExternalBrowser'\)/);
});
