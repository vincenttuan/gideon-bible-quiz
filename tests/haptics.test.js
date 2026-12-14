import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../js/haptics.js',import.meta.url),'utf8');
function fixture({unsupported=false,throws=false,disabled=false,inert=false,hidden=false}={}){
  const listeners=[],pulses=[];
  const document={hidden,addEventListener:(type,listener,options)=>listeners.push({type,listener,options})};
  const navigator=unsupported?{}:{vibrate(ms){assert.equal(this,navigator);pulses.push(ms);if(throws)throw new Error('blocked');return false;}};
  const control={matches:()=>disabled,closest:()=>inert?{}:null};
  const context={document,navigator,Symbol};
  const run=()=>runInNewContext(source,context);
  const click=(patch={})=>{const event={isTrusted:true,button:0,target:{closest:()=>control},...patch};for(const l of listeners)l.listener(event);};
  run();return {listeners,pulses,run,click,document};
}

test('one short pulse for a completed click, even if script is initialized twice',()=>{
  const f=fixture();f.run();f.click();assert.deepEqual(f.pulses,[30]);assert.equal(f.listeners.length,1);
  assert.equal(f.listeners[0].type,'click');assert.equal(f.listeners[0].options.capture,true);
});
test('keyboard activation and consecutive intentional clicks receive feedback',()=>{
  const f=fixture();f.click({detail:0});f.click();assert.deepEqual(f.pulses,[30,30]);
});
test('programmatic clicks, secondary clicks and non-controls stay silent',()=>{
  const f=fixture();f.click({isTrusted:false});f.click({button:2});f.click({target:{closest:()=>null}});f.click({target:null});assert.deepEqual(f.pulses,[]);
});
test('disabled or inert controls and background pages stay silent',()=>{
  for(const options of [{disabled:true},{inert:true},{hidden:true}]){const f=fixture(options);f.click();assert.deepEqual(f.pulses,[]);}
});
test('unsupported, rejected and throwing vibration never blocks the click',()=>{
  for(const options of [{unsupported:true},{throws:true},{}]){const f=fixture(options);assert.doesNotThrow(()=>f.click());}
});
test('capture feedback does not cancel, delay or consume the control action',()=>{
  const f=fixture();let action=0;
  f.listeners.push({listener:()=>action++});
  f.click({preventDefault:()=>assert.fail('must not cancel'),stopPropagation:()=>assert.fail('must not stop')});
  assert.equal(action,1);assert.deepEqual(f.pulses,[30]);
});
test('all shipped HTML entries load one shared feedback script',()=>{
  const root=new URL('../',import.meta.url);
  for(const filename of readdirSync(root).filter(name=>name.endsWith('.html'))){
    const html=readFileSync(new URL(filename,root),'utf8');
    assert.equal((html.match(/src="js\/haptics\.js\?v=20261214-41"/g)||[]).length,1,filename);
  }
});
