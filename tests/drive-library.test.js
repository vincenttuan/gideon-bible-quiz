import test from 'node:test';
import assert from 'node:assert/strict';
import {createDriveLibrary,parseQuestionBank,MAX_BANK_BYTES} from '../js/drive-library.js';
const config={folderId:'public-folder-12345',apiKey:'public-test-key'};
const file={id:'question-file-12345',name:'題庫.json',mimeType:'application/json',parents:[config.folderId],size:'100'};
const bank=Array.from({length:15},(_,i)=>({id:`q${i+1}`,difficulty:'基本',points:(Math.floor(i/3)+1)*2,question:'題目',options:{A:'一',B:'二',C:'三',D:'四'},correctAnswer:'A',scripture:'經文',explanation:'解析',trap:'陷阱'}));
const response=value=>new Response(JSON.stringify(value),{status:200,headers:{'Content-Type':'application/json'}});

test('清單讀取所有分頁（包含空頁）、只保留 JSON 並依檔名自然排序',async()=>{
 const calls=[],pages=[{files:[{...file,name:'題庫10.json'},{id:'ignore-file-12345',name:'note.txt',mimeType:'text/plain'}],nextPageToken:'page2'},{files:[],nextPageToken:'page3'},{files:[{...file,id:'second-file-12345',name:'題庫2.JSON',mimeType:'text/plain'}]}];
 const library=createDriveLibrary(config,async(url,options)=>{calls.push({url:new URL(url),options});return response(pages.shift());});
 assert.deepEqual((await library.list()).map(f=>f.name),['題庫2.JSON','題庫10.json']);assert.equal(calls.length,3);
 assert.equal(calls[2].url.searchParams.get('pageToken'),'page3');assert.match(calls[0].url.searchParams.get('q'),/public-folder-12345/);assert.equal(calls[0].options.credentials,'omit');
});
test('空資料夾及重複分頁 token 不會卡住',async()=>{
 assert.deepEqual(await createDriveLibrary(config,async()=>response({files:[]})).list(),[]);
 await assert.rejects(createDriveLibrary(config,async()=>response({nextPageToken:'same',files:[]})).list(),/分頁異常/);
});
test('下載前確認仍屬指定資料夾，載入 BOM JSON 並將舊配分轉為固定基本分',async()=>{
 const calls=[];const library=createDriveLibrary(config,async(url,options)=>{calls.push({url:new URL(url),options});return calls.length===1?response({...file,resourceKey:'resource-key'}):new Response('\uFEFF'+JSON.stringify(bank));});
 const result=await library.load(file);assert.equal(result.questions.length,15);assert.equal(result.questions.reduce((n,q)=>n+q.points,0),15);
 assert.equal(calls[1].url.searchParams.get('alt'),'media');assert.equal(calls[1].options.headers['X-Goog-Drive-Resource-Keys'],`${file.id}/resource-key`);
});
test('檔案移出資料夾或已刪除時不下載內容',async()=>{
 for(const metadata of [{...file,parents:['elsewhere']},{...file,trashed:true}]){
  let calls=0;await assert.rejects(createDriveLibrary(config,async()=>{calls++;return response(metadata);}).load(file),/移出/);assert.equal(calls,1);
 }
});
test('公開檔案缺少 parents 時重新核對資料夾清單',async()=>{
 let calls=0;const library=createDriveLibrary(config,async()=>{calls++;return calls===1?response({...file,parents:undefined}):calls===2?response({files:[file]}):response(bank);});
 assert.equal((await library.load(file)).questions.length,15);assert.equal(calls,3);
 let missingCalls=0;await assert.rejects(createDriveLibrary(config,async()=>++missingCalls===1?response({...file,parents:undefined}):response({files:[]})).load(file),/移出/);
});
test('拒絕超大檔案，包括未回傳 size 的串流',async()=>{
 await assert.rejects(createDriveLibrary(config,async()=>response({...file,size:String(MAX_BANK_BYTES+1)})).load(file),/過大/);
 let calls=0;await assert.rejects(createDriveLibrary(config,async()=>++calls===1?response({...file,size:undefined}):new Response(' '.repeat(MAX_BANK_BYTES+1))).load(file),/過大/);
});
test('無效 JSON 與格式不合的題庫不會載入',()=>{
 assert.throws(()=>parseQuestionBank('<html>'),/有效的 JSON/);assert.throws(()=>parseQuestionBank('[]'),/至少 1 題/);assert.throws(()=>parseQuestionBank(JSON.stringify(bank.map(q=>({...q,difficulty:'不明難度'})))),/無法辨識難度/);
});
test('無權限、流量限制與網路錯誤提供可操作訊息',async()=>{
 for(const [status,pattern] of [[403,/知道連結者/],[404,/知道連結者/],[429,/讀取次數/],[500,/稍後/]])await assert.rejects(createDriveLibrary(config,async()=>new Response('',{status})).list(),pattern);
 await assert.rejects(createDriveLibrary(config,async()=>{throw new TypeError('Failed to fetch');}).list(),/確認網路/);
});
