import test from 'node:test';
import assert from 'node:assert/strict';
import {isLineBrowser,startPlayerEntry,LINE_GAME_URL} from '../js/player-entry.js';
const ios='Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Line/15.18.0';
const android='Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36 Line/15.18.1';
for(const ua of [ios,android,ios.replace('Line/','LINE/')])test(`辨識 LINE：${ua.includes('Android')?'Android':'iOS'} ${ua.endsWith('LINE/15.18.0')?'大寫':''}`,()=>assert.equal(isLineBrowser(ua),true));
for(const ua of [undefined,'','Mozilla/5.0 (iPhone) Version/18.1 Mobile Safari/604.1','Mozilla/5.0 Chrome/131.0.0.0 Mobile Safari/537.36','Mozilla/5.0 MicroMessenger/8.0.0','Mozilla/5.0 Offline/15.0.0','Mozilla/5.0 Line/not-a-version'])test(`一般或不明環境保留手動入口：${ua}`,()=>assert.equal(isLineBrowser(ua),false));

function fixture(overrides={}){
  const values=new Map(),lifecycle=new EventTarget(),timers=new Map(),calls=[];let key=0;
  const options={userAgent:ios,storage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)},now:()=>100000,navigationType:'navigate',lifecycle,
    navigate:url=>calls.push(['navigate',url]),showOpening:()=>calls.push(['opening']),showManual:reason=>calls.push(['manual',reason]),
    schedule:(fn,ms)=>{timers.set(++key,fn);assert.equal(ms,3000);return key;},cancel:id=>timers.delete(id),...overrides};
  return {values,lifecycle,timers,calls,options,start:()=>startPlayerEntry(options)};
}
test('LINE 自動前往原本 LIFF 入口，並先記錄防循環狀態',()=>{
  const f=fixture();f.options.navigate=url=>{assert.equal(f.values.size,1);assert.equal(url,LINE_GAME_URL);f.calls.push(['navigate',url]);};
  const stop=f.start();assert.deepEqual(f.calls.map(c=>c[0]),['opening','navigate']);stop();assert.equal(f.timers.size,0);
});
test('相機／一般瀏覽器不自動跳轉，也不需要儲存權限',()=>{
  const f=fixture({userAgent:'Mozilla/5.0 Safari/604.1',storage:{getItem(){throw Error('blocked');}}});f.start();
  assert.deepEqual(f.calls,[['manual',undefined]]);assert.equal(f.timers.size,0);
});
test('跳轉沒有離開畫面時，三秒後恢復大圓圈且不再次跳轉',()=>{
  const f=fixture();f.start();[...f.timers.values()][0]();assert.equal(f.calls.at(-1)[0],'manual');assert.equal(f.calls.filter(c=>c[0]==='navigate').length,1);assert.equal(f.timers.size,0);
});
test('離開會取消備援計時，從快取返回顯示手動入口',()=>{
  const f=fixture();const dispose=f.start();f.lifecycle.dispatchEvent(new Event('pagehide'));assert.equal(f.timers.size,0);
  const event=new Event('pageshow');Object.defineProperty(event,'persisted',{value:true});f.lifecycle.dispatchEvent(event);
  assert.equal(f.calls.at(-1)[0],'manual');assert.equal(f.calls.filter(c=>c[0]==='navigate').length,1);
  dispose();const count=f.calls.length;f.lifecycle.dispatchEvent(event);assert.equal(f.calls.length,count);
});
test('一般返回上一頁及短時間重新載入不會反覆跳轉',()=>{
  const back=fixture({navigationType:'back_forward'});back.start();assert.equal(back.calls[0][0],'manual');
  const f=fixture();f.start()();f.calls.length=0;f.start()();assert.equal(f.calls[0][0],'manual');
  f.calls.length=0;f.options.now=()=>131000;f.start()();assert.deepEqual(f.calls.map(c=>c[0]),['opening','navigate']);
});
test('隱私模式禁止讀寫儲存空間時，仍可使用手動入口',()=>{
  for(const storage of [{getItem(){throw Error('blocked');}},{getItem:()=>null,setItem(){throw Error('quota');}}]){
    const f=fixture({storage});f.start();assert.deepEqual(f.calls,[['manual',undefined]]);
  }
});
test('瀏覽器拒絕跳轉時立即恢復手動入口',()=>{
  const f=fixture({navigate(){throw Error('blocked navigation');}});f.start();assert.deepEqual(f.calls.map(c=>c[0]),['opening','manual']);assert.equal(f.timers.size,0);
});
