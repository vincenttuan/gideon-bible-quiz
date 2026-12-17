import {archiveGame,historyEntries} from './game-history.js?v=20261217-51';
import {assertSameRound} from './round-identity.js?v=20261210-32';
import {assertHostCommand} from './host-controls.js?v=20261210-32';
import {syncRound,canAnswer} from './round-control.js?v=20261217-51';
import {disconnectPlayers,requiresReconnect,resetGame} from './session-control.js?v=20261216-49';
import {onlinePlayers} from './presence.js?v=20261210-32';
// 僅本機示範題，與正式 15 題不同；本模組不匯入 Firebase 或 LIFF。
import {transition,validateBank} from './scoring.js?v=20261217-51';
export const DEMO_ID='demo-local';
export const demoBank=validateBank([
  {id:'demo1',title:'示範一',difficulty:'示範暖身',points:1,question:'這個示範遊戲有幾種答案選項？',options:{A:'一種',B:'兩種',C:'三種',D:'四種'},correctAnswer:'D',scripture:'操作示範，非正式聖經題庫',explanation:'每題有 A、B、C、D 四個選項。點選即送出，停止作答前可修改。',trap:'修改答案會以最後一次送達時間重算速度排名。',reflection:''},
  {id:'demo2',title:'示範二',difficulty:'示範進階',points:2,question:'誰可以發送下一題？',options:{A:'主持人',B:'每位參賽者',C:'電視觀眾',D:'自動倒數'},correctAnswer:'A',scripture:'操作示範，非正式聖經題庫',explanation:'全場跟隨主持人的進度，同步作答。',trap:'重新整理不會跳到下一題。',reflection:''},
  {id:'demo3',title:'示範三',difficulty:'高級',points:3,question:'高級題答對，且是第一位答對，本題共得幾分？',options:{A:'3 分',B:'4 分',C:'6 分',D:'10 分'},correctAnswer:'C',scripture:'操作示範，非正式聖經題庫',explanation:'高級及以上題目答對固定 3 分，第一位答對再加 3 分，共得 6 分。',trap:'每題答對前三名再加 3／2／1 分。排行榜使用基本分加速度加分，同總分比較總作答時間。',reflection:''}
]);
const KEY='gideon-demo-v1',HISTORY_KEY='gideon-demo-history-v1';
function historyStore(){return JSON.parse(localStorage.getItem(HISTORY_KEY) || '{}');}
function keepHistory(game,reason){
  if(!game)return game;
  archiveGame(game,demoBank,reason,Date.now());
  const records=historyStore(),id=game.demoSessionId || 'demo-legacy';
  records[id]={archives:game.archives || {}};
  localStorage.setItem(HISTORY_KEY,JSON.stringify(records));return game;
}
function read(){return JSON.parse(localStorage.getItem(KEY) || 'null');}
function save(game){localStorage.setItem(KEY,JSON.stringify(game));window.dispatchEvent(new Event('gideon-demo-change'));}
async function modify(fn){return navigator.locks.request(KEY,()=>{const game=read();const result=fn(game);if(result!==undefined)save(result);});}
export async function demoService(){
  const uid=localStorage.getItem('gideon-demo-uid') || sessionStorage.getItem('gideon-demo-uid') || `demo-${crypto.randomUUID()}`;localStorage.setItem('gideon-demo-uid',uid);sessionStorage.setItem('gideon-demo-uid',uid);
  const watch=(select,cb)=>{const listener=()=>cb(select(read()));window.addEventListener('storage',listener);window.addEventListener('gideon-demo-change',listener);listener();return()=>{window.removeEventListener('storage',listener);window.removeEventListener('gideon-demo-change',listener);};};
  return {
    uid:()=>uid, now:()=>Date.now(), watchClock(){return()=>{};},
    watchOnlinePlayers:(_,cb)=>watch(onlinePlayers,cb),
    watchOnlineCount:(_,cb)=>watch(g=>Object.keys(onlinePlayers(g)).length,cb),
    watchPublic:(_,cb)=>watch(g=>g?.public,cb),watchPlayers:(_,cb)=>watch(g=>g?.players || {},cb),watchHost:(_,cb)=>watch(g=>g,cb),watchOwn:(_,q,cb)=>watch(g=>g?.answers?.[q]?.[uid] || null,cb),
    connected(cb){cb(true);return()=>{};},
    watchActive:cb=>watch(g=>g?DEMO_ID:null,cb),
    presence(_,version){
      const key=crypto.randomUUID();let stopped=false;
      queueMicrotask(()=>{if(stopped)return;const g=read();if(!g?.players?.[uid])return;g.presence??={};g.presence[uid]??={};g.presence[uid][key]=version;save(g);});
      return()=>{stopped=true;queueMicrotask(()=>{const g=read();if(!g?.presence?.[uid]?.hasOwnProperty(key))return;delete g.presence[uid][key];save(g);});};
    },
    async create(title){await modify(g=>{keepHistory(g,'replace');return {demoSessionId:crypto.randomUUID(),public:{createdAt:Date.now(),title:title || '聖誕智慧挑戰・操作示範',status:'WAITING',autoCloseEnabled:true,tvQrVisible:false,currentQuestionIndex:-1,totalQuestions:3,statistics:{total:0,answered:0}},players:{},answers:{}};});return DEMO_ID;},
    async bank(){return demoBank;},
    async join(_,profile){let result;await modify(g=>{
      if(!g)throw Object.assign(new Error('等待主持人開場。'),{code:'game/join-closed'});
      if(g.players?.[uid]){result={resumed:true,joinedAt:g.players[uid].joinedAt};return;}
      if(g.public.status==='FINISHED'){result={spectator:true};return;}
      g.players ??={};const joinedAt=Date.now();g.players[uid]={...profile,joinedAt};result={resumed:false,joinedAt,entryVersion:g.public.rejoinVersion || 0};return g;
    });return result;},
    async answer(_,q,option,resetVersion=0){let result;await modify(g=>{
      if(requiresReconnect(g?.public,g?.rejoinAcknowledgements?.[uid]))throw new Error('請先按重新連線，再繼續作答。');
      if(!g || resetVersion!==(g.public.resetVersion || 0) || !canAnswer(g.public,Date.now()) || g.public.currentQuestion.id!==q || !g.players?.[uid] || !['A','B','C','D'].includes(option))throw new Error('答案未送出：已停止作答或題目已更新。');
      const previous=g.answers?.[q]?.[uid];if(previous?.selectedOption===option){result={changed:false,answer:previous};return;}
      g.answers??={};g.answers[q]??={};g.answers[q][uid]={selectedOption:option,submittedAt:Date.now()};result={changed:true,answer:g.answers[q][uid]};return g;
    });return result;},
    async setAutoClose(_,enabled){await modify(g=>{if(!g)return;g.public.autoCloseEnabled=enabled;if(!enabled)g.public.autoCloseStartedAt=null;return g;});},
    async disconnectAll(){await modify(g=>disconnectPlayers(g));},
    async reset(){await modify(g=>({...resetGame(keepHistory(g,'reset'),Date.now()),demoSessionId:g.demoSessionId || 'demo-legacy'}));},
    async connectionVersion(){return read()?.rejoinAcknowledgements?.[uid] || 0;},
    async reconnect(_,version){await modify(g=>{if(!g?.players?.[uid]||version!==g.public.rejoinVersion)throw new Error('重新連線狀態已改變，請再按一次。');g.rejoinAcknowledgements ??={};g.rejoinAcknowledgements[uid]=version;return g;});},
    async setTvQrVisible(_,visible){if(typeof visible!=='boolean')throw new Error('QR Code 顯示設定不正確。');await modify(g=>{if(!g?.public)throw new Error('請先建立遊戲。');g.public.tvQrVisible=visible;return g;});},
    async act(_,bank,action,expected){await modify(g=>{
      assertHostCommand(g,expected,action);
      if(action==='close-reveal'){
        assertSameRound(g,expected);const now=Date.now();syncRound(g,now,now);
        if(g.public.status==='QUESTION_OPEN')transition(g,bank,'close',now);
        return transition(g,bank,'reveal',now);
      }
      const next=transition(g,bank,action,Date.now());if(next.public.status==='FINISHED')keepHistory(next,action==='finish'?'finish':'end');return next;
    });},
    async syncCounts(){await modify(g=>{if(syncRound(g,Date.now(),Date.now()))return g;});},
    async simulate(count=12){await modify(g=>{if(!g)throw new Error('請先建立 Demo 遊戲。');g.players ??={};g.answers ??={};for(let i=0;i<count;i++){const id=`sample-${i}`;if(!g.players[id])g.players[id]={displayName:`示範勇士 ${i+1}`,pictureUrl:'',joinedAt:Date.now()};g.presence??={};g.presence[id]={simulated:g.public.rejoinVersion || 0};if(g.public.rejoinVersion){g.rejoinAcknowledgements??={};g.rejoinAcknowledgements[id]=g.public.rejoinVersion;}if(g.public.status==='QUESTION_OPEN'){const q=g.public.currentQuestion.id;g.answers[q] ??={};g.answers[q][id] ??={selectedOption:['A','B','C','D'][i%4],submittedAt:Date.now()+i};}}return g;});},
    async archive(_,reason){await modify(g=>keepHistory(g,reason));},
    async listHistory(){return historyEntries(historyStore());},
    async deleteHistory(id,key){await modify(g=>{
      const records=historyStore();delete records[id]?.archives?.[key];
      if(g && (g.demoSessionId || 'demo-legacy')===id){delete g.archives?.[key];g.deletedArchiveRuns??={};g.deletedArchiveRuns[key]=true;}
      localStorage.setItem(HISTORY_KEY,JSON.stringify(records));return g;
    });},
    async remove(){await modify(g=>{keepHistory(g,'close');return null;});}
  };
}
