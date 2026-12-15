import test from 'node:test';
import assert from 'node:assert/strict';
import {createDisplayAudio} from '../js/display-native.js';

test('ordinary browser retains its checkbox and browser sound',()=>{
  const checkbox={checked:false},calls=[];
  const play=createDisplayAudio({checkbox,fallback:kind=>calls.push(kind)});
  play('reveal');assert.deepEqual(calls,['reveal']);assert.equal(checkbox.disabled,undefined);
});
test('desktop waits for controller, mutes hidden/secondary output and resumes',()=>{
  const checkbox={},messages=[];let receive;
  const bridge={postMessage:m=>messages.push(m),addEventListener:(type,fn)=>receive=fn};
  const play=createDisplayAudio({bridge,checkbox,fallback:()=>assert.fail('browser audio must not duplicate native sound')});
  assert.deepEqual(messages,[{type:'display-ready'}]);
  play('open');assert.equal(messages.length,1);
  receive({data:{type:'stage-audio',enabled:true}});play('reveal');
  assert.deepEqual(messages.at(-1),{type:'display-sound',kind:'reveal'});
  receive({data:{type:'stage-audio',enabled:false}});play('finish');assert.equal(messages.length,2);
  receive({data:{type:'stage-audio',enabled:'true'}});play('finish');assert.equal(messages.length,2);
  receive({data:{type:'stage-audio',enabled:true}});play('finish');assert.equal(messages.length,3);
  play('untrusted');assert.equal(messages.length,3);assert.equal(checkbox.disabled,true);
});
