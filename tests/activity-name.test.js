import test from 'node:test';
import assert from 'node:assert/strict';
import {activityNameFromFile,activityDisplayName} from '../js/activity-name.js';
test('本機及 Drive 檔名皆保留完整名稱、大小寫及 JSON 副檔名',()=>{for(const name of ['練習題庫-3題.json','Christmas.V2.JSON','長者 聖誕 題目.json'])assert.equal(activityNameFromFile(name),name);assert.equal(activityNameFromFile('  題目.json  '),'題目.json');assert.equal(activityNameFromFile(''), '');});
test('長檔名遵守活動名稱限制，且不截斷 emoji',()=>{const title=activityNameFromFile('🎄'.repeat(101)+'.json');assert.equal(title.length,100);assert.equal(title,'🎄'.repeat(50));assert.equal(activityNameFromFile('字'.repeat(99)+'🎄.json'),'字'.repeat(99));});
test('TV 隱藏既有活動名稱末尾的 JSON 副檔名，保留標題內文與原始檔名',()=>{
  for(const [input,expected] of [['聖誕同樂挑戰-10題.json','聖誕同樂挑戰-10題'],['  第二集.JSON  ','第二集'],['聖誕聚會','聖誕聚會'],['JSON 的故事.json','JSON 的故事'],['v2.json 特別場','v2.json 特別場']])assert.equal(activityDisplayName(input),expected);
  assert.equal(activityDisplayName(null),'聖誕聖經智慧挑戰');
  assert.equal(activityNameFromFile('第二集.json'),'第二集.json');
});
