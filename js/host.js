import {$,isDemo,modeBanner,fail,notify,renderRoster,renderQuestion,renderReveal,progress,connection,el,clear,sound} from './ui.js?v=20261206-2';
import {hostLogin,isAdmin,logout} from './auth.js?v=20261206-2';
import {service} from './game-service.js?v=20261206-2';
import {validateBank,distribution} from './scoring.js?v=20261206-2';
import {renderQr} from './qrcode.js?v=20261206-2';
import {renderLeaderboard} from './leaderboard.js?v=20261206-2';
import {downloadResults} from './export-csv.js?v=20261206-2';
let api,bank,importedBank,gameId,game,unwatch,countsTimer,busy=false,renderedQr;
const savedKey=isDemo?'gideon-demo-host-game':'gideon-host-game';
modeBanner();
async function work(fn){if(busy)return;busy=true;buttons();notify('');try{await fn();}catch(e){fail(e);}finally{busy=false;buttons();}}
function buttons(){const p=game?.public;for(const action of ['open','close','reveal','finish']){
  const valid=p && (action==='open'?['WAITING','ANSWER_REVEALED'].includes(p.status)&&p.currentQuestionIndex<p.totalQuestions-1:action==='close'?p.status==='QUESTION_OPEN':action==='reveal'?p.status==='QUESTION_CLOSED':p.status==='ANSWER_REVEALED'&&p.currentQuestionIndex===p.totalQuestions-1);
  $(action).disabled=busy||!valid;
} $('create').disabled=busy||!(importedBank||bank);$('remove').disabled=busy||!game;$('export').disabled=busy||!game?.public?.leaderboard;$('open').textContent=game?.public?.currentQuestionIndex===-1?'發送第一題 →':'發送下一題 →';}
function paint(g){
  game=g;$('live').hidden=!g;buttons();if(!g){if(gameId)notify('遊戲不存在或已清除，可匯入題庫建立新場次。');return;}
  const p=g.public;
  $('game-title').textContent=p.title;$('game-id').textContent=gameId;
  const names={WAITING:'等待大家加入',QUESTION_OPEN:'正在作答',QUESTION_CLOSED:'已停止作答',ANSWER_REVEALED:'已公布答案',FINISHED:'遊戲已結束'};
  $('status').textContent=names[p.status];$('question-count').textContent=`${p.currentQuestionIndex+1} / ${p.totalQuestions}`;
  const total=Object.keys(g.players || {}).length, answered=Object.keys(g.answers?.[p.currentQuestion?.id] || {}).length;
  $('player-count').textContent=total;$('answered-count').textContent=answered;$('remaining-count').textContent=total-answered;
  progress($('progress'),{total,answered});renderRoster($('roster'),g.players);
  $('waiting-host').hidden=p.status!=='WAITING';renderQuestion($('question'),p);
  const q=bank?.[p.currentQuestionIndex];$('host-answer').hidden=!q;if(q)renderReveal($('host-answer'),q);
  const counts=distribution(g.answers?.[q?.id]);clear($('host-distribution'));Object.entries(counts).forEach(([k,v])=>$('host-distribution').append(el('span',`vote option-${k}`,`${k}：${v} 人`)));
  if(p.leaderboard)renderLeaderboard($('leaderboard'),p.leaderboard);else clear($('leaderboard'));
  const url=new URL('display.html',location.href);url.searchParams.set('gameId',gameId);if(isDemo)url.searchParams.set('mode','demo');$('display-link').href=url.href;
  if(renderedQr!==gameId){renderedQr=gameId;renderQr($('qr'),gameId,{controls:true}).catch(e=>{$('qr').textContent=e.message;});}
  clearTimeout(countsTimer);countsTimer=setTimeout(()=>api.syncCounts(gameId).catch(fail),150);
}
async function attach(id){unwatch?.();bank=await api.bank(id);if(!bank)throw new Error('找不到此場題庫，請確認遊戲連結或建立新遊戲。');gameId=id;localStorage.setItem(savedKey,id);const url=new URL(location.href);url.searchParams.set('gameId',id);history.replaceState(null,'',url);unwatch=api.watchHost(id,paint,fail);$('bank-status').textContent=`本場已載入 ${bank.length} 題 • 原始滿分 90 分`;}
async function enter(){
  api=isDemo?await (await import('./demo.js?v=20261206-2')).demoService():await service();
  $('login-panel').hidden=true;$('workspace').hidden=false;connection(api);
  if(isDemo){bank=(await import('./demo.js?v=20261206-2')).demoBank;$('import-box').hidden=true;$('demo-tools').hidden=false;}
  const id=new URLSearchParams(location.search).get('gameId') || localStorage.getItem(savedKey);
  if(id){try{await attach(id);}catch(e){localStorage.removeItem(savedKey);fail(e);}}
  buttons();
}
$('login-form').onsubmit=e=>{e.preventDefault();work(async()=>{try{await hostLogin($('email').value,$('password').value);await enter();}finally{$('password').value='';}});};
$('logout').onclick=()=>work(async()=>{if(!isDemo)await logout();location.href='index.html';});
$('question-file').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>500000)throw new Error('題庫檔案過大，請使用提供的 15 題 JSON。');importedBank=validateBank(JSON.parse(await file.text()));$('bank-status').textContent='新場次題庫檢查通過：15 題，總分 90 分。';notify('新題庫已在這台電腦讀取，建立下一場遊戲後才會上傳受保護的 Firebase 節點。');buttons();}catch(err){importedBank=null;fail(err);buttons();}};
$('create-form').onsubmit=e=>{e.preventDefault();work(async()=>{if(game && !confirm('要建立另一場遊戲嗎？目前這場資料會保留，請先下載成績並記下遊戲連結。'))return;const id=await api.create($('title').value,importedBank||bank);await attach(id);notify('遊戲已建立，請讓參賽者掃碼加入。');});};
for(const action of ['open','close','reveal','finish'])$(action).onclick=()=>work(async()=>{await api.act(gameId,bank,action);sound(action);});
$('remove').onclick=()=>work(async()=>{if(!confirm('確定清除本場遊戲、參賽者與所有答案？清除後無法復原。請先下載 CSV。'))return;await api.remove(gameId);unwatch?.();localStorage.removeItem(savedKey);gameId=null;game=null;renderedQr=null;$('live').hidden=true;history.replaceState(null,'',isDemo?'host.html?mode=demo':'host.html');notify('本場遊戲資料已清除。');});
$('export').onclick=()=>{try{downloadResults(Object.values(game.public.leaderboard || {}),game.answers,bank);}catch(e){fail(e);}};
$('simulate').onclick=()=>work(()=>api.simulate(12));
$('simulate60').onclick=()=>work(()=>api.simulate(60));
if(isDemo)enter().catch(fail);else isAdmin().then(ok=>{if(ok)return enter();}).catch(fail);
