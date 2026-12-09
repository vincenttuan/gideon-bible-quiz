import test from 'node:test';
import assert from 'node:assert/strict';
import {activityNameFromFile} from '../js/activity-name.js';
test('本機及 Drive 檔名皆保留完整名稱、大小寫及 JSON 副檔名',()=>{for(const name of ['練習題庫-3題.json','Christmas.V2.JSON','長者 聖誕 題目.json'])assert.equal(activityNameFromFile(name),name);assert.equal(activityNameFromFile('  題目.json  '),'題目.json');assert.equal(activityNameFromFile(''), '');});
test('長檔名遵守活動名稱限制，且不截斷 emoji',()=>{const title=activityNameFromFile('🎄'.repeat(101)+'.json');assert.equal(title.length,100);assert.equal(title,'🎄'.repeat(50));assert.equal(activityNameFromFile('字'.repeat(99)+'🎄.json'),'字'.repeat(99));});
