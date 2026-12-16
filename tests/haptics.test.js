import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../js/haptics.js',import.meta.url),'utf8');
function fixture({unsupported=false,throws=false,disabled=false,inert=false,hidden=false,kind='button'}={}){
  const listeners=[],pulses=[];
  const document={hidden,addEventListener:(type,listener,options)=>listeners.push({type,listener,options})};
  const navigator=unsupported?{}:{vibrate(ms){assert.equal(this,navigator);pulses.push(ms);if(throws)throw new Error('blocked');return false;}};
  const control={matches:()=>disabled,closest:()=>inert?{}:null};
  const context={document,navigator,Symbol};
  const run=()=>runInNewContext(source,context);
  const emit=(type,patch={})=>{const event={isTrusted:true,button:0,target:{closest:selector=>selector.split(', ').includes(kind)?control:null},...patch};for(const l of listeners.filter(l=>l.type===type))l.listener(event);};
  const click=(patch={})=>emit('click',patch);
  run();return {listeners,pulses,run,click,emit,document};
}

test('one short pulse for a completed click, even if script is initialized twice',()=>{
  const f=fixture();f.run();f.click();assert.deepEqual(f.pulses,[30]);assert.equal(f.listeners.length,2);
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
  f.listeners.push({type:'click',listener:()=>action++});
  f.click({preventDefault:()=>assert.fail('must not cancel'),stopPropagation:()=>assert.fail('must not stop')});
  assert.equal(action,1);assert.deepEqual(f.pulses,[30]);
});
test('all shipped HTML entries load one shared feedback script',()=>{
  const root=new URL('../',import.meta.url);
  for(const filename of readdirSync(root).filter(name=>name.endsWith('.html'))){
    const html=readFileSync(new URL(filename,root),'utf8');
    assert.equal((html.match(/src="js\/haptics\.js\?v=20261216-50"/g)||[]).length,1,filename);
  }
});

test('file picker and dynamically added button descendants receive one pulse',()=>{
  for(const kind of ['input[type="file"]','button','[role="button"]']){
    const f=fixture({kind});f.click();f.emit('change');assert.deepEqual(f.pulses,[30]);
  }
});
test('select and slider buzz only on committed change, not clicks or continuous input',()=>{
  for(const kind of ['select','input[type="range"]']){
    const f=fixture({kind});f.click();f.emit('input');f.emit('input');assert.deepEqual(f.pulses,[]);
    f.emit('change');f.click();assert.deepEqual(f.pulses,[30]);
    f.emit('change',{isTrusted:false});assert.deepEqual(f.pulses,[30]);
  }
});
test('disabled select and slider changes stay silent',()=>{
  for(const kind of ['select','input[type="range"]']){
    const f=fixture({kind,disabled:true});f.emit('change');assert.deepEqual(f.pulses,[]);
  }
});
