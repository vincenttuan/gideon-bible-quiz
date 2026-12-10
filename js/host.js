import {commandIdentity} from './host-controls.js?v=20261210-31';
import {initStageHost} from './stage-host.js?v=20261210-31';
import {initChristmasHost} from './christmas-host.js?v=20261210-31';
import {activityNameFromFile} from './activity-name.js?v=20261210-31';
import {$,isDemo,modeBanner,fail,notify,renderRoster,renderQuestion,renderReveal,progress,connection,el,clear,sound} from './ui.js?v=20261210-31';
import {hostLogin,isAdmin,logout} from './auth.js?v=20261210-31';
import {service} from './game-service.js?v=20261210-31';
import {distribution,bankMaxScore,RESULTS_VERSION} from './scoring.js?v=20261210-31';
import {renderQr} from './qrcode.js?v=20261210-31';
import {renderLeaderboard,renderFinalResults} from './leaderboard.js?v=20261210-31';
import {downloadResults} from './export-csv.js?v=20261210-31';
import {parseQuestionBank,MAX_BANK_BYTES} from './drive-library.js?v=20261210-31';
import {initDrivePicker} from './drive-picker.js?v=20261210-31';
import {onlinePlayers} from './presence.js?v=20261210-31';
import {deadline,countdownText} from './round-control.js?v=20261210-31';
let api,bank,importedBank,gameId,game,unwatch,countsTimer,busy=false,renderedQr,importBusy=false,drivePicker;
const savedKey=isDemo?'gideon-demo-host-game':'gideon-host-game';
modeBanner();
let migratedGameId,attachEpoch=0,unwatchActive;
let autoSyncBusy=false,lastAutoSync=0,stopClock;
function paintCountdown(){const text=countdownText(game?.public,api?.now());$('countdown').textContent=text;$('countdown').hidden=!text;}
setInterval(()=>{
  paintCountdown();const p=game?.public;
  if(!api||!gameId||!['QUESTION_OPEN','QUESTION_CLOSED'].includes(p?.status)||deadline(p)===null||api.now()<deadline(p)||busy||autoSyncBusy||document.body.dataset.connected==='false'||Date.now()-lastAutoSync<1000)return;
  const id=gameId;lastAutoSync=Date.now();autoSyncBusy=true;buttons();api.act(id,bank,'close-reveal',commandIdentity(p)).catch(fail).finally(()=>{autoSyncBusy=false;buttons();});
},200);
async function work(fn){if(busy)return;busy=true;buttons();notify('');try{await fn();}catch(e){fail(e);}finally{busy=false;buttons();}}
function buttons(){const p=game?.public;for(const action of ['open','reveal','finish']){
  const valid=p && (action==='open'?['WAITING','ANSWER_REVEALED'].includes(p.status)&&p.currentQuestionIndex<p.totalQuestions-1:action==='reveal'?['QUESTION_OPEN','QUESTION_CLOSED'].includes(p.status):p.status!=='FINISHED');
  $(action).disabled=busy||autoSyncBusy||!bank||document.body.dataset.connected!=='true'||!valid;
} $('reveal').textContent=p?.status==='QUESTION_CLOSED'?'公布答案與得分':p?.status==='ANSWER_REVEALED'?'答案已公布':'停止作答並公布答案'; $('auto-close').disabled=busy||!p; $('disconnect-all').disabled=busy||!p; $('show-tv-qr').disabled=busy||!p||p.tvQrVisible===true;$('hide-tv-qr').disabled=busy||!p||p.tvQrVisible!==true;
  $('tv-qr-status').textContent=p?.tvQrVisible?'電視 QR Code 視窗顯示中':'電視 QR Code 視窗已關閉';
 $('create').disabled=busy||importBusy||!(importedBank||bank);$('remove').disabled=busy||!game;$('restart').disabled=busy||importBusy||!game;$('export').disabled=busy||!game?.public?.leaderboard;$('finish').textContent=p?.status==='ANSWER_REVEALED'&&p.currentQuestionIndex===p.totalQuestions-1?'公布最終排行榜 ♛':'提前結束並計分 ♛';$('open').textContent=game?.public?.currentQuestionIndex===-1?'發送第一題 →':'發送下一題 →';}
function setImportBusy(value){importBusy=value;$('question-file').disabled=value;drivePicker?.setBusy(value);buttons();}
function acceptBank(questions,name){importedBank=questions;$('title').value=activityNameFromFile(name);$('bank-status').textContent=`下一場題庫：${name} • ${questions.length} 題，基本滿分 ${bankMaxScore(questions)} 分`;notify('題庫檢查通過，按「用這份題庫開場」套用。進行中的場次仍使用原來的題庫。');buttons();}
function paint(g){
  game=g;$('live').hidden=!g;buttons();if(!g){if(gameId)notify('遊戲不存在或已清除，可匯入題庫建立新場次。');return;}
  const p=g.public;
  $('auto-close').checked=p.autoCloseEnabled!==false;$('auto-close').disabled=busy;
  $('auto-close-info').textContent=p.status==='QUESTION_OPEN'?`本題以發題時在線的 ${p.roundExpected ?? 0} 位玩家為準；離線不會減少人數。主持人可隨時停止並公布答案，或關閉自動倒數。`:'發題時固定在線玩家名單；全員送出後保留 5 秒檢查時間，到期停止並公布答案。請保持主控台開啟。';paintCountdown();
  const online=onlinePlayers(g),onlineCount=Object.keys(online).length;
  $('reconnect-status').textContent=`目前在線玩家 ${onlineCount} 人`;
  $('game-title').textContent=p.title;$('game-id').textContent=gameId;
  const names={WAITING:'READY・等待開始',QUESTION_OPEN:'正在作答',QUESTION_CLOSED:'已停止作答',ANSWER_REVEALED:'已公布答案',FINISHED:'遊戲已結束'};
  $('status').textContent=names[p.status];$('question-count').textContent=`${p.currentQuestionIndex+1} / ${p.totalQuestions}`;
  const total=Object.keys(g.players || {}).length, answered=Object.keys(g.answers?.[p.currentQuestion?.id] || {}).length;
  $('player-count').textContent=onlineCount;$('answered-count').textContent=p.currentQuestion?answered:'—';$('remaining-count').textContent=p.currentQuestion?total-answered:'—';
  if(p.status==='WAITING')$('progress').textContent=`${onlineCount} 位勇士在線，等待開始`;else {progress($('progress'),{total,answered});$('progress').textContent+='・包含離線玩家';}renderRoster($('roster'),online);
  if(!onlineCount)$('roster').textContent='目前沒有在線玩家，請掃碼或按「重新連線」回來。';
  $('waiting-host').hidden=p.status!=='WAITING';renderQuestion($('question'),p);
  const q=bank?.[p.currentQuestionIndex];$('host-answer').hidden=!q;if(q)renderReveal($('host-answer'),q);
  const counts=distribution(g.answers?.[q?.id]);clear($('host-distribution'));Object.entries(counts).forEach(([k,v])=>$('host-distribution').append(el('span',`vote option-${k}`,`${k}：${v} 人`)));
  if(p.status==='FINISHED'){renderFinalResults($('leaderboard'),p,{role:'host'});if(p.resultsVersion!==RESULTS_VERSION && migratedGameId!==gameId){migratedGameId=gameId;api.act(gameId,bank,'refresh-results').catch(fail);}}else if(p.leaderboard)renderLeaderboard($('leaderboard'),p.leaderboard);else clear($('leaderboard'));
  const url=new URL('display.html',location.href);if(isDemo){url.searchParams.set('mode','demo');url.searchParams.set('gameId',gameId);}$('display-link').href=url.href;
  if(renderedQr!==gameId){renderedQr=gameId;renderQr($('qr'),gameId,{controls:true}).catch(e=>{$('qr').textContent=e.message;});}
  clearTimeout(countsTimer);countsTimer=setTimeout(()=>api.syncCounts(gameId).catch(fail),150);
}
async function attach(id){
  const epoch=++attachEpoch;unwatch?.();clearTimeout(countsTimer);gameId=id;game=null;bank=null;$('live').hidden=true;notify('');buttons();
  if(!id)return;
  const questions=await api.bank(id);if(epoch!==attachEpoch)return;
  if(!questions)throw new Error('找不到此場題庫，請確認遊戲連結或建立新遊戲。');
  bank=questions;localStorage.setItem(savedKey,id);
  const url=new URL(location.href);if(isDemo)url.searchParams.set('gameId',id);else url.search='';history.replaceState(null,'',url);
  let initial=true;unwatch=api.watchHost(id,g=>{if(epoch!==attachEpoch)return;if(initial&&g){initial=false;if(!importedBank)$('title').value=g.public.title || '';}paint(g);},fail);
  $('bank-status').textContent=`本場已載入 ${bank.length} 題 • 基本滿分 ${bankMaxScore(bank)} 分`;
}
async function enter(){
  api=isDemo?await (await import('./demo.js?v=20261210-31')).demoService():await service('host');
  stopClock?.();stopClock=api.watchClock();
  $('login-panel').hidden=true;$('workspace').hidden=false;connection(api,()=>buttons());
  initStageHost(isDemo).catch(fail);
  initChristmasHost(isDemo).catch(fail);
  $('change-bank').hidden=isDemo;if(isDemo){bank=(await import('./demo.js?v=20261210-31')).demoBank;importedBank=bank;$('title').value='操作示範';$('import-box').hidden=true;$('demo-tools').hidden=false;}
  else if(!drivePicker)drivePicker=initDrivePicker({onImport:acceptBank,onBusy:setImportBusy});
  const id=isDemo?new URLSearchParams(location.search).get('gameId') || localStorage.getItem(savedKey):await api.activeGameId();
  if(id){try{await attach(id);}catch(e){localStorage.removeItem(savedKey);fail(e);}}
  unwatchActive?.();unwatchActive=api.watchActive(id=>{if(id!==gameId)attach(id).catch(fail);},fail);
  buttons();
}
$('login-form').onsubmit=e=>{e.preventDefault();work(async()=>{try{await hostLogin($('password').value);await enter();}finally{$('password').value='';}});};
$('logout').onclick=()=>work(async()=>{if(!isDemo)await logout();location.href='index.html';});
$('question-file').onchange=async e=>{const file=e.target.files[0];if(!file||importBusy)return;setImportBusy(true);try{if(file.size>MAX_BANK_BYTES)throw new Error('題庫檔案過大，請使用 500 KB 以內的 JSON。');acceptBank(parseQuestionBank(await file.text()),file.name);}catch(err){fail(err);}finally{setImportBusy(false);e.target.value='';}};
$('create-form').onsubmit=e=>{e.preventDefault();if(importBusy)return;work(async()=>{if(game && !confirm('要清除目前場次並使用選取的題庫開新一場嗎？目前成績將刪除。'))return;clearTimeout(countsTimer);const id=await api.create($('title').value,importedBank||bank,{replaceId:gameId});await attach(id);notify('已開場！玩家掃固定 QR Code 即可加入。');});};
$('open').onclick=()=>work(async()=>{await api.act(gameId,bank,'open',commandIdentity(game?.public));sound('open');});
$('reveal').onclick=()=>work(async()=>{await api.act(gameId,bank,'close-reveal',commandIdentity(game?.public));sound('reveal');});
$('disconnect-all').onclick=()=>work(async()=>{await api.disconnectAll(gameId);notify('已全部踢出。玩家須自行按「重新連線」繼續，答案與分數保留。');});
$('show-tv-qr').onclick=()=>work(()=>api.setTvQrVisible(gameId,true));
$('hide-tv-qr').onclick=()=>work(()=>api.setTvQrVisible(gameId,false));
$('auto-close').onchange=()=>{const enabled=$('auto-close').checked;work(async()=>{await api.setAutoClose(gameId,enabled);await api.syncCounts(gameId);}).finally(()=>{$('auto-close').checked=game?.public?.autoCloseEnabled!==false;});};
$('finish').onclick=()=>work(async()=>{const p=game.public,id=gameId,questions=bank,expected=commandIdentity(p);const normal=p.status==='ANSWER_REVEALED'&&p.currentQuestionIndex===p.totalQuestions-1;if(!normal&&!confirm('現在結束遊戲並計分？目前已送出的答案會納入結算；未出題目不計分。若未出完全部題目，三個獎項都從缺。'))return;await api.act(id,questions,normal?'finish':'end',expected);sound('finish');notify(normal?'最終成績已公布。':'已提前結束並結算，可下載成績或重新選題開場。');});
$('restart').onclick=()=>work(async()=>{if(!confirm('Reset 回到 READY？本場答案與成績將清空，保留題庫及玩家身分，所有玩家自動回到準備畫面，不必重新掃碼。'))return;clearTimeout(countsTimer);await api.reset(gameId);notify('已 Reset：答案與成績歸零，玩家與 TV 回到 READY。確認大家就緒後，再發送第一題。');});
$('change-bank').onclick=()=>{$('import-box').scrollIntoView({behavior:'smooth',block:'start'});$('drive-search').focus({preventScroll:true});notify('先選擇並載入新題庫，再按「用這份題庫開場」。確認後才會清除目前場次並重開。');};
$('remove').onclick=()=>work(async()=>{if(!confirm('確定清除這一場的答案、成績及參賽紀錄？之後可以再選題庫開場。'))return;clearTimeout(countsTimer);await api.remove(gameId);unwatch?.();localStorage.removeItem(savedKey);gameId=null;game=null;renderedQr=null;$('live').hidden=true;history.replaceState(null,'',isDemo?'host.html?mode=demo':'host.html');notify('本場紀錄已清除。選好題庫後，可再開新一場。');});
$('export').onclick=()=>{try{downloadResults(Object.values(game.public.leaderboard || {}),game.answers,game.public.endedEarly?bank.slice(0,game.public.scoredQuestions):bank);}catch(e){fail(e);}};
$('simulate').onclick=()=>work(()=>api.simulate(12));
$('simulate60').onclick=()=>work(()=>api.simulate(60));
if(isDemo)enter().catch(fail);else isAdmin().then(ok=>{if(ok)return enter();}).catch(fail);
