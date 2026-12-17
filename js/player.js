import {playerDestination,createPlayerNavigator} from './player-navigation.js?v=20261210-32';
import {leaderboardIndex} from './data-index.js?v=20261217-51';
import {watchJoinableGame} from './join-session.js?v=20261210-32';
import {requiresReconnect} from './session-control.js?v=20261210-32';
import {canAnswer,countdownText,deadline} from './round-control.js?v=20261217-51';
import {$,isDemo,modeBanner,fail,notify,avatar,renderQuestion,renderReveal,connection,sound} from './ui.js?v=20261217-51';
import {anonymousLogin} from './auth.js?v=20261210-32';
import {service} from './game-service.js?v=20261217-51';
import {lineProfile,gameIdFromUrl} from './liff-init.js?v=20261210-32';
import {renderFinalResults,CLOSING} from './leaderboard.js?v=20261217-51';
let api,gameId,profile,state,own=null,selected=null,questionId,stopOwn,stopPublic,stopOnline,onlineCount=null,loadingOwn=false,sending=false,previousStatus,generation=0,acknowledgedVersion=0,reconnecting=false,changedAnswer=false,lastAccepting=false;
modeBanner();
let stopPresence,presenceVersion=null,pageAway=false,answerEpoch=0,joined=false,joining=false,joinSession,spectator=false,joinedAt=null,answerError=null;
function clearAnswerState(){answerError=null;answerEpoch++;stopOwn?.();stopOwn=null;questionId=null;own=null;selected=null;loadingOwn=false;sending=false;changedAnswer=false;lastAccepting=false;previousStatus=null;for(const id of ['question','reveal','leaderboard','answer-status','current-score','countdown'])$(id).replaceChildren();}
function clearPresence(){stopPresence?.();stopPresence=null;presenceVersion=null;}
function syncPresence(){
  if(pageAway||!joined||!state||requiresReconnect(state,acknowledgedVersion)){clearPresence();return;}
  const version=state.rejoinVersion || 0;
  if(stopPresence&&presenceVersion===version)return;
  clearPresence();presenceVersion=version;stopPresence=api.presence(gameId,version,fail);
}
window.addEventListener('pagehide',()=>{pageAway=true;clearPresence();});
window.addEventListener('pageshow',()=>{pageAway=false;syncPresence();playerNavigator.reset();paint();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){playerNavigator.reset();paint();}});
function paintOnlineCount(){$('joined-count').textContent=onlineCount===null?'正在同步在線人數…':`${onlineCount} 位勇士在線`;}
const playerNavigator=createPlayerNavigator({
  schedule:fn=>requestAnimationFrame(fn),cancel:id=>cancelAnimationFrame(id),
  move:id=>{
    const node=$(id);if(!node || !node.getClientRects().length)return false;
    const sticky=$('answer-status');
    const offset=id==='question' && getComputedStyle(sticky).position==='sticky'?sticky.getBoundingClientRect().height+24:16;
    const top=node.getBoundingClientRect().top+window.scrollY-offset;
    node.setAttribute('tabindex','-1');node.focus({preventScroll:true});
    window.scrollTo({top:Math.max(0,top),behavior:'instant'});return true;
  }
});
function paint(){
  renderPlayer();
  playerNavigator.sync(playerDestination({gameId,state,joined,online:document.body.dataset.connected!=='false',
    blocked:!!state && (!joined&&!spectator || requiresReconnect(state,acknowledgedVersion)&&!spectator),loadingOwn,now:api?.now()}));
}
function renderPlayer(){
  document.querySelector('.player-shell').classList.toggle('is-revealed',state?.status==='ANSWER_REVEALED');
  $('network-panel').hidden=document.body.dataset.connected!=='false';
  if(document.body.dataset.connected==='false'){$('loading').hidden=true;$('retry').hidden=true;$('player-content').hidden=true;$('disconnected').hidden=true;return;}
  if(!state){$('loading').hidden=false;$('disconnected').hidden=true;$('player-content').hidden=true;return;}const p=state;$('activity-title').textContent=p.title;
  if(spectator && p.status==='FINISHED'){
    $('loading').hidden=true;$('disconnected').hidden=true;$('player-content').hidden=false;$('waiting').hidden=true;$('round').hidden=true;$('finished').hidden=false;
    $('finished-title').textContent='本場已結束，等待下一場';$('session-status').textContent='可以先看看前三名，主持人重開後會自動加入。';
    renderFinalResults($('leaderboard'),p,{role:'viewer'});$('closing').textContent='保持畫面開啟，下一場準備好就會通知你。';return;
  }
  $('loading').hidden=true;const blocked=!joined||requiresReconnect(p,acknowledgedVersion);$('disconnected').hidden=!blocked;$('player-content').hidden=blocked;
  if(blocked){
    $('retry').hidden=true;document.querySelector('.player-shell').classList.remove('is-playing');
    const pending=joining||reconnecting;
    $('lobby-action').textContent=pending?'連線中…':'重新加入';
    $('lobby-label').textContent=pending?'請稍候':'點一下圓圈';
    $('lobby-title').textContent=joined?'請點圓圈，回到遊戲':'現在也可以加入一起玩';
    $('lobby-message').textContent=joined?'已送出的答案與分數都會保留。':'錯過的題目計 0 分，不用補答。';
    $('reconnect').disabled=pending;

    return;
  }
  document.querySelector('.player-shell').classList.toggle('is-playing',['QUESTION_OPEN','QUESTION_CLOSED','ANSWER_REVEALED'].includes(p.status));
  document.querySelector('.player-shell').classList.toggle('is-ready',p.status==='WAITING');
  $('activity-title').textContent=p.title;paintOnlineCount();
  $('waiting').hidden=p.status!=='WAITING';$('round').hidden=p.status==='WAITING'||p.status==='FINISHED';$('finished').hidden=p.status!=='FINISHED';
  if(p.status==='FINISHED'){$('finished-title').textContent='本場已結束，謝謝你！';lastAccepting=false;previousStatus=p.status;$('session-status').textContent='本場已結束，成績已結算。感謝你的參與！';renderFinalResults($('leaderboard'),p,{uid:api.uid()});$('closing').textContent=CLOSING;return;}
  if(p.status==='WAITING'){lastAccepting=false;previousStatus=p.status;$('ready-message').textContent=p.resetVersion?'主持人已重設，答案與成績已歸零。你已就位，等待發送第一題。':'你已就位，不用再按任何按鈕。保持畫面開啟，開始後會自動顯示題目。';return;}
  const accepting=canAnswer(p,api.now());lastAccepting=accepting;
  if(p.currentQuestion){renderQuestion($('question'),p,{select:sending?selected:own?.selectedOption,disabled:!accepting||loadingOwn||sending||document.body.dataset.connected==='false',onSelect:submitAnswer});}
  $('countdown').textContent=countdownText(p,api.now());$('countdown').hidden=!$('countdown').textContent||!accepting;
  const missedCurrent=!own && Number.isFinite(joinedAt) && Number.isFinite(p.closedAt ?? deadline(p)) && joinedAt>=(p.closedAt ?? deadline(p));
  $('entry-note').hidden=!(Number.isFinite(joinedAt)&&p.currentQuestionIndex>0&&joinedAt>=p.openedAt);
  $('entry-note').textContent='你已加入！先前未參與的題目計 0 分。';
  $('answer-status').textContent=sending?'正在送出，請稍候…':answerError || (!accepting?(missedCurrent?'已加入，等待下一題':`作答結束，等待公布${own?`。你的答案是 ${own.selectedOption}`:''}`):own?`✓ 已選 ${own.selectedOption}，還可以修改`:'請點選一個答案');
  $('answer-help').textContent=accepting?'點選就送出，不用再按確認。改答案會重算搶答時間。':'現在不能修改，請等待主持人。';

  $('reveal').hidden=p.status!=='ANSWER_REVEALED';
  const row=leaderboardIndex(p.leaderboard).byUid.get(api.uid());
  $('current-score').textContent=row?`目前累積 ${row.totalScore ?? row.rawScore} 分（基本 ${row.rawScore}＋速度 ${row.speedBonus ?? 0}）`:'目前累積 0 分（本題公布後更新）';
  if(p.status==='ANSWER_REVEALED'){
    $('answer-status').textContent=missedCurrent?'本題未參與，0 分。等待下一題。':'答案已公布，等待下一題。';
    renderReveal($('reveal'),p.revealedAnswer,own?.selectedOption || null,p.currentQuestion.points,row?.questionResults?.[p.currentQuestion.id]);
    if(missedCurrent){const heading=$('reveal').querySelector('h2');if(heading)heading.textContent='本題未參與，0 分';}
    if(previousStatus!==p.status && own?.selectedOption===p.revealedAnswer.correctAnswer)sound('reveal');
  }
  previousStatus=p.status;
}
function update(p){const before=state;const reset=!!before && !!p && (p.resetVersion || 0)!==(before?.resetVersion || 0);state=p;if(reset){if(joined)acknowledgedVersion=p.resetRejoinVersion || 0;clearAnswerState();notify('');$('retry').hidden=true;}if(!p || p.status==='WAITING' && (before?.status!=='WAITING'||questionId))clearAnswerState();syncPresence();if(!p){$('disconnected').hidden=true;$('loading').hidden=false;$('loading').textContent='主持人正在準備下一場，請稍候…';$('player-content').hidden=true;paint();return;}
  if(!joined||requiresReconnect(p,acknowledgedVersion)){clearAnswerState();paint();return;}
  const next=p.currentQuestion?.id;
  if(next && next!==questionId){stopOwn?.();const epoch=++answerEpoch;answerError=null;sending=false;questionId=next;own=null;selected=null;changedAnswer=false;loadingOwn=true;const attempt=generation;stopOwn=api.watchOwn(gameId,next,a=>{if(attempt!==generation||epoch!==answerEpoch||questionId!==next)return;own=a;loadingOwn=false;if(a&&!sending)selected=null;paint();},e=>{if(attempt!==generation||epoch!==answerEpoch||questionId!==next)return;fail(e);$('retry').hidden=false;});}
  paint();
}
async function submitAnswer(option){
  if(!joined||sending||loadingOwn||!canAnswer(state,api.now())||option===own?.selectedOption||requiresReconnect(state,acknowledgedVersion))return;
  if(document.body.dataset.connected==='false'){notify('目前已離線，請等待恢復連線再點選。','error');return;}
  const q=questionId,attempt=generation,epoch=answerEpoch,resetVersion=state.resetVersion || 0,hadAnswer=!!own;selected=option;answerError=null;sending=true;paint();notify('');
  try{const result=await api.answer(gameId,q,option,resetVersion);if(generation===attempt&&epoch===answerEpoch&&questionId===q){
    if(result.answer && (!own || result.answer.submittedAt>=own.submittedAt))own=result.answer;
    if(result.changed&&hadAnswer)changedAnswer=true;
  }}catch(e){if(generation===attempt&&epoch===answerEpoch&&questionId===q){answerError=own?`這次修改未送出，目前答案仍是 ${own.selectedOption}`:'尚未送出，請確認連線後再點一次';notify('這次沒有送出。若已停止作答，請等待下一題。','error');}}
  finally{if(generation===attempt&&epoch===answerEpoch&&questionId===q){sending=false;selected=null;paint();}}
}
setInterval(()=>{
  if(!api||!joined||!state||requiresReconnect(state,acknowledgedVersion))return;
  const text=countdownText(state,api.now());$('countdown').textContent=text;$('countdown').hidden=!text||!canAnswer(state,api.now());
  if(lastAccepting!==canAnswer(state,api.now()))paint();
},200);
async function enterGame(id){
  if(id&&id===gameId)return;
  playerNavigator.reset();
  const attempt=++generation;stopPublic?.();stopOwn?.();stopOnline?.();stopPublic=stopOwn=stopOnline=null;onlineCount=null;paintOnlineCount();
  clearPresence();joined=false;spectator=false;joinedAt=null;joining=false;joinSession=null;clearAnswerState();
  acknowledgedVersion=0;$('disconnected').hidden=true;gameId=id;state=null;own=null;selected=null;questionId=null;previousStatus=null;loadingOwn=false;sending=false;changedAnswer=false;notify('');
  $('player-content').hidden=true;$('loading').hidden=false;$('retry').hidden=true;
  $('loading').textContent=id?'正在加入這一場…':'等待主持人開場，這個畫面會自動更新。';
  paint();if(!id)return;
  joinSession=watchJoinableGame({api,id,profile,
    onState:p=>{if(attempt===generation)update(p);},
    onJoining:value=>{if(attempt===generation){joining=value;paint();}},
    onJoined:(result,version,p)=>{
      if(attempt!==generation)return;
      joined=!result?.spectator;spectator=!!result?.spectator;joinedAt=result?.joinedAt ?? null;acknowledgedVersion=version;notify('');$('retry').hidden=true;
      if(joined)stopOnline=api.watchOnlineCount(id,count=>{if(attempt===generation){onlineCount=count;paintOnlineCount();}},e=>{if(attempt===generation){onlineCount=null;paintOnlineCount();fail(e);}});
      $('session-status').textContent=result?.resumed?'已恢復本場紀錄：答案與分數保留。':'已加入本場，等待主持人開始。';
      update(p);
    },
    onError:e=>{if(attempt!==generation)return;if(e.code==='game/join-closed'){notify('');paint();}else{fail(e);$('retry').hidden=false;}}
  });
  stopPublic=joinSession.stop;

}
async function init(){
  if(isDemo){api=await (await import('./demo.js?v=20261217-51')).demoService();gameId='demo-local';profile={displayName:'體驗玩家',pictureUrl:''};}
  else {profile=await lineProfile();if(!profile)return;await anonymousLogin();api=await service();}
  api.watchClock();
  connection(api,online=>{paint();if(online&&!joined)joinSession?.retry();});
  $('profile-avatar').append(avatar(profile,'large'));$('profile-name').textContent=profile.displayName;
  if(isDemo){gameId=null;await enterGame('demo-local');}
  else if(profile.followActive)api.watchActive(id=>{enterGame(id).catch(fail);},fail);
  else await enterGame(profile.gameId || gameIdFromUrl());
}
$('reconnect').onclick=async()=>{
  if(reconnecting||joining||!state)return;
  if(!joined){notify('');await joinSession?.retry();return;}
  if(!requiresReconnect(state,acknowledgedVersion))return;
  const attempt=generation,id=gameId,version=state.rejoinVersion;reconnecting=true;paint();notify('');
  try{await api.reconnect(id,version);if(attempt!==generation)return;acknowledgedVersion=version;update(state);$('session-status').textContent='已重新連線，原本的答案與分數已恢復。';}
  catch(e){if(attempt===generation)fail(e);}
  finally{reconnecting=false;paint();}
};
$('retry').onclick=()=>{if(joinSession&&!joined){notify('');joinSession.retry();}else location.reload();};
$('network-retry').onclick=()=>location.reload();
function textSize(large){document.body.classList.toggle('larger-text',large);$('text-size').setAttribute('aria-pressed',String(large));$('text-size').textContent=large?'恢復大字':'字再大一點';try{localStorage.setItem('gideon-large-text',String(large));}catch{}}
try{textSize(localStorage.getItem('gideon-large-text')==='true');}catch{}
$('text-size').onclick=()=>textSize(!document.body.classList.contains('larger-text'));
init().catch(e=>{$('loading').textContent='尚未加入遊戲';$('retry').hidden=false;fail(e);});
