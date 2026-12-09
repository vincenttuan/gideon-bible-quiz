import test from 'node:test';
import assert from 'node:assert/strict';
import {playerDestination,createPlayerNavigator} from '../js/player-navigation.js';
const state={status:'QUESTION_OPEN',currentQuestion:{id:'q1'},autoCloseEnabled:true,resetVersion:1};
const base={gameId:'game-one',state,joined:true,now:100};
const destination=extra=>playerDestination({...base,...extra});
test('玩家各階段導向正確閱讀區，公布答案直達結果',()=>{
 for(const [status,target] of [['WAITING','ready-circle'],['QUESTION_OPEN','question'],['QUESTION_CLOSED','round'],['ANSWER_REVEALED','reveal'],['FINISHED','finished']])assert.equal(destination({state:{...state,status}}).target,target);
 assert.equal(destination({state:null}).target,'loading');assert.equal(destination({online:false}).target,'network-panel');assert.equal(destination({blocked:true}).target,'disconnected');assert.equal(destination({joined:false}).target,'disconnected');assert.equal(destination({joined:false,state:{...state,status:'FINISHED'}}).target,'finished');
});
test('揭曉等待本人答案載入；踢出、斷線與 Reset 優先',()=>{
 assert.equal(destination({loadingOwn:true,state:{...state,status:'ANSWER_REVEALED'}}),null);
 assert.equal(destination({loadingOwn:true,blocked:true}).target,'disconnected');assert.equal(destination({loadingOwn:true,online:false}).target,'network-panel');assert.equal(destination({loadingOwn:true,state:{...state,status:'WAITING'}}).target,'ready-circle');
});
test('五秒倒數只定位一次；伺服器尚未停題也能定位截止畫面',()=>{
 const p={...state,autoCloseStartedAt:100};const start=destination({state:p});assert.equal(start.target,'countdown');assert.deepEqual(destination({state:p,now:3000}),start);const ended=destination({state:p,now:5100});assert.equal(ended.target,'round');assert.deepEqual(destination({state:{...p,status:'QUESTION_CLOSED'},now:5200}),ended);
});
test('人數、答題與分數更新不重置閱讀位置；換題、Reset、換場會定位',()=>{
 const first=destination({});assert.deepEqual(destination({state:{...state,statistics:{total:60},leaderboard:[{}]}}),first);
 for(const extra of [{gameId:'game-two'},{state:{...state,resetVersion:2}},{state:{...state,currentQuestion:{id:'q2'}}}])assert.notEqual(destination(extra).key,first.key);
});
function setup(){let n=0;const queue=new Map(),moved=[];let visible=true;return {queue,moved,setVisible:v=>visible=v,run:()=>{for(const [id,fn] of [...queue]){queue.delete(id);fn();}},nav:createPlayerNavigator({schedule:fn=>{queue.set(++n,fn);return n;},cancel:id=>queue.delete(id),move:id=>{if(!visible)return false;moved.push(id);}})};}
test('更新合併成一個定位，取消過期題目與 Reset 的動畫回呼',()=>{const t=setup(),q=destination({}),r=destination({state:{...state,status:'ANSWER_REVEALED'}});t.nav.sync(q);t.nav.sync(r);t.nav.sync(r);t.run();assert.deepEqual(t.moved,['reveal']);t.nav.sync(r);t.run();assert.equal(t.moved.length,1);t.nav.reset();t.nav.sync(q);t.nav.reset();t.run();assert.equal(t.moved.length,1);});
test('回到已定位畫面時取消另一個尚未執行的定位',()=>{const t=setup(),q=destination({}),r=destination({state:{...state,status:'ANSWER_REVEALED'}});t.nav.sync(q);t.run();t.nav.sync(r);t.nav.sync(q);t.run();assert.deepEqual(t.moved,['question']);});
test('隱藏畫面不消耗定位；本人資料尚未完成時取消舊回呼',()=>{const t=setup(),q=destination({});t.setVisible(false);t.nav.sync(q);t.run();t.setVisible(true);t.nav.sync(q);t.run();assert.deepEqual(t.moved,['question']);t.nav.sync(destination({online:false}));t.nav.sync(null);t.run();assert.deepEqual(t.moved,['question']);});
