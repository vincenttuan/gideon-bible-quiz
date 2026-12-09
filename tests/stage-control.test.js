import test from 'node:test';
import assert from 'node:assert/strict';
import {validStageCommand,onlineStages} from '../js/stage-control.js';
test('stage: allow only four commands, reject malformed / stale / future data',()=>{
  for(const action of ['show','black','close','reload'])assert.equal(validStageCommand({action,id:'123',issuedAt:100000},110000),true);
  for(const item of [null,{}, {action:'exec',id:'x',issuedAt:100000},{action:'show',id:'',issuedAt:100000},{action:'show',id:'x',issuedAt:79000},{action:'show',id:'x',issuedAt:120000},{action:'show',id:'x',issuedAt:'100000'}])assert.equal(validStageCommand(item,110000),false);
});
test('stage: offline, expired heartbeat and invalid state cannot appear connected',()=>{
  const base={online:true,updatedAt:100000,mode:'show'};
  assert.deepEqual(onlineStages({a:base,b:{...base,online:false},c:{...base,updatedAt:20000},d:{...base,mode:'bad'},e:null},110000).map(([id])=>id),['a']);
  assert.equal(onlineStages({a:base},165000).length,0);
});
