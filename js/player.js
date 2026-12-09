import {watchJoinableGame} from './join-session.js?v=20261209-21';
import {requiresReconnect} from './session-control.js?v=20261209-21';
import {canAnswer,countdownText} from './round-control.js?v=20261209-21';
import {$,isDemo,modeBanner,fail,notify,avatar,renderQuestion,renderReveal,connection,sound} from './ui.js?v=20261209-21';
import {anonymousLogin} from './auth.js?v=20261209-21';
import {service} from './game-service.js?v=20261209-21';
import {lineProfile,gameIdFromUrl} from './liff-init.js?v=20261209-21';
import {renderFinalResults,CLOSING} from './leaderboard.js?v=20261209-21';
let api,gameId,profile,state,own=null,selected=null,questionId,stopOwn,stopPublic,stopOnline,onlineCount=null,loadingOwn=false,sending=false,previousStatus,generation=0,acknowledgedVersion=0,reconnecting=false,changedAnswer=false,lastAccepting=false;
modeBanner();
let stopPresence,presenceVersion=null,pageAway=false,answerEpoch=0,joined=false,joining=false,joinSession;
function clearAnswerState(){answerEpoch++;stopOwn?.();stopOwn=null;questionId=null;own=null;selected=null;loadingOwn=false;sending=false;changedAnswer=false;lastAccepting=false;previousStatus=null;for(const id of ['question','reveal','leaderboard','answer-status','current-score','countdown'])$(id).replaceChildren();}
function clearPresence(){stopPresence?.();stopPresence=null;presenceVersion=null;}
function syncPresence(){
  if(pageAway||!joined||!state||requiresReconnect(state,acknowledgedVersion)){clearPresence();return;}
  const version=state.rejoinVersion || 0;
  if(stopPresence&&presenceVersion===version)return;
  clearPresence();presenceVersion=version;stopPresence=api.presence(gameId,version,fail);
}
window.addEventListener('pagehide',()=>{pageAway=true;clearPresence();});
window.addEventListener('pageshow',()=>{pageAway=false;syncPresence();});
function paintOnlineCount(){$('joined-count').textContent=onlineCount===null?'正在同步在線人數…':`${onlineCount} 位勇士在線`;}
function paint(){
  if(!state)return;const p=state;
  if(document.body.dataset.connected==='false'){$('loading').hidden=false;$('loading').textContent='連線中斷，正在同步最新遊戲狀態…';$('player-content').hidden=true;$('disconnected').hidden=true;return;}
  $('loading').hidden=true;const blocked=!joined||requiresReconnect(p,acknowledgedVersion);$('disconnected').hidden=!blocked;$('player-content').hidden=blocked;
  if(blocked){
    $('retry').hidden=true;document.querySelector('.player-shell').classList.remove('is-playing');
    $('lobby-label').textContent=joined?'待重新連線':joining?'正在加入':'等待加入';
    $('lobby-title').textContent=joined?'主持人已讓你回到準備區':p.status==='WAITING'?'準備加入這一場':'等待主持人開放加入';
    $('lobby-message').textContent=joined?'你的答案與分數保留。按「重新連線」才會恢復參賽。':p.status==='WAITING'?'正在確認參賽身分，加入後會自動顯示「準備好了」。':'這個瀏覽器尚未加入本場。保持畫面開啟，主持人按 Reset 或開新場後會自動加入。';
    $('reconnect').textContent=joined?'重新連線':joining?'正在加入…':'重新連線／檢查開場';$('reconnect').disabled=joining||reconnecting;
    return;
  }
  document.querySelector('.player-shell').classList.toggle('is-playing',['QUESTION_OPEN','QUESTION_CLOSED','ANSWER_REVEALED'].includes(p.status));
  document.querySelector('.player-shell').classList.toggle('is-ready',p.status==='WAITING');
  $('activity-title').textContent=p.title;paintOnlineCount();
  $('waiting').hidden=p.status!=='WAITING';$('round').hidden=p.status==='WAITING'||p.status==='FINISHED';$('finished').hidden=p.status!=='FINISHED';
  if(p.status==='FINISHED'){lastAccepting=false;previousStatus=p.status;$('session-status').textContent='本場已結束，成績已結算。感謝你的參與！';renderFinalResults($('leaderboard'),p,{uid:api.uid()});$('closing').textContent=CLOSING;return;}
  if(p.status==='WAITING'){lastAccepting=false;previousStatus=p.status;$('ready-message').textContent=p.resetVersion?'主持人已重設，答案與成績已歸零。你已就位，等待發送第一題。':'你已就位，不用再按任何按鈕。保持畫面開啟，開始後會自動顯示題目。';return;}
  const accepting=canAnswer(p,api.now());lastAccepting=accepting;
  if(p.currentQuestion){renderQuestion($('question'),p,{select:sending?selected:own?.selectedOption,disabled:!accepting||loadingOwn||sending||document.body.dataset.connected==='false',onSelect:submitAnswer});}
  $('countdown').textContent=countdownText(p,api.now());$('countdown').hidden=!$('countdown').textContent;
  $('answer-status').textContent=sending?`正在送出 ${selected}…請等待伺服器確認。`:!accepting?`本題已停止作答${own?`，你的答案：${own.selectedOption}`:''}，等待公布答案。`:own?`${changedAnswer?'已改為':'已送出'} ${own.selectedOption} ✓，停止作答前仍可修改。速度排名以最後一次變更的送達時間計算。`:'點選選項即送出，不用再按確認；停止作答前可修改。';
  $('reveal').hidden=p.status!=='ANSWER_REVEALED';
  const row=Object.values(p.leaderboard || {}).find(r=>r.uid===api.uid());
  $('current-score').textContent=row?`目前累積 ${row.totalScore ?? row.rawScore} 分（基本 ${row.rawScore}＋速度 ${row.speedBonus ?? 0}）`:'目前累積 0 分（本題公布後更新）';
  if(p.status==='ANSWER_REVEALED'){
    $('answer-status').textContent='答案已公布，等待主持人發送下一題。';
    renderReveal($('reveal'),p.revealedAnswer,own?.selectedOption || null,p.currentQuestion.points,row?.questionResults?.[p.currentQuestion.id]);
    if(previousStatus!==p.status && own?.selectedOption===p.revealedAnswer.correctAnswer)sound('reveal');
  }
  previousStatus=p.status;
}
function update(p){const before=state;const reset=!!before && !!p && (p.resetVersion || 0)!==(before?.resetVersion || 0);state=p;if(reset){if(joined)acknowledgedVersion=p.resetRejoinVersion || 0;clearAnswerState();notify('');$('retry').hidden=true;}if(!p || p.status==='WAITING' && (before?.status!=='WAITING'||questionId))clearAnswerState();syncPresence();if(!p){$('disconnected').hidden=true;$('loading').hidden=false;$('loading').textContent='主持人正在準備下一場，請稍候…';$('player-content').hidden=true;return;}
  if(reset || (p.rejoinVersion || 0)!==(before?.rejoinVersion || 0))window.scrollTo({top:0,behavior:'instant'});
  if(!joined||requiresReconnect(p,acknowledgedVersion)){clearAnswerState();paint();return;}
  const next=p.currentQuestion?.id;
  if(next && next!==questionId){stopOwn?.();const epoch=++answerEpoch;sending=false;questionId=next;own=null;selected=null;changedAnswer=false;loadingOwn=true;const attempt=generation;stopOwn=api.watchOwn(gameId,next,a=>{if(attempt!==generation||epoch!==answerEpoch||questionId!==next)return;own=a;loadingOwn=false;if(a&&!sending)selected=null;paint();},e=>{if(attempt!==generation||epoch!==answerEpoch||questionId!==next)return;fail(e);$('retry').hidden=false;});}
  paint();
  if(reset || p.status==='WAITING'&&before?.status!=='WAITING' || next!==before?.currentQuestion?.id || p.status==='FINISHED'&&before?.status!=='FINISHED')window.scrollTo({top:0,behavior:'instant'});
}
async function submitAnswer(option){
  if(!joined||sending||loadingOwn||!canAnswer(state,api.now())||option===own?.selectedOption||requiresReconnect(state,acknowledgedVersion))return;
  if(document.body.dataset.connected==='false'){notify('目前已離線，請等待恢復連線再點選。','error');return;}
  const q=questionId,attempt=generation,epoch=answerEpoch,resetVersion=state.resetVersion || 0,hadAnswer=!!own;selected=option;sending=true;paint();notify('');
  try{const result=await api.answer(gameId,q,option,resetVersion);if(generation===attempt&&epoch===answerEpoch&&questionId===q){
    if(result.answer && (!own || result.answer.submittedAt>=own.submittedAt))own=result.answer;
    if(result.changed&&hadAnswer)changedAnswer=true;
  }}catch(e){if(generation===attempt&&epoch===answerEpoch&&questionId===q)fail(e);}
  finally{if(generation===attempt&&epoch===answerEpoch&&questionId===q){sending=false;selected=null;paint();}}
}
setInterval(()=>{
  if(!api||!joined||!state||requiresReconnect(state,acknowledgedVersion))return;
  const text=countdownText(state,api.now());$('countdown').textContent=text;$('countdown').hidden=!text;
  if(lastAccepting!==canAnswer(state,api.now()))paint();
},200);
async function enterGame(id){
  if(id&&id===gameId)return;
  const attempt=++generation;stopPublic?.();stopOwn?.();stopOnline?.();stopPublic=stopOwn=stopOnline=null;onlineCount=null;paintOnlineCount();
  clearPresence();joined=false;joining=false;joinSession=null;clearAnswerState();
  acknowledgedVersion=0;$('disconnected').hidden=true;gameId=id;state=null;own=null;selected=null;questionId=null;previousStatus=null;loadingOwn=false;sending=false;changedAnswer=false;notify('');
  $('player-content').hidden=true;$('loading').hidden=false;$('retry').hidden=true;
  $('loading').textContent=id?'正在加入這一場…':'等待主持人開場，這個畫面會自動更新。';
  if(!id)return;
  joinSession=watchJoinableGame({api,id,profile,
    onState:p=>{if(attempt===generation)update(p);},
    onJoining:value=>{if(attempt===generation){joining=value;paint();}},
    onJoined:(result,version,p)=>{
      if(attempt!==generation)return;
      joined=true;acknowledgedVersion=version;notify('');$('retry').hidden=true;
      stopOnline=api.watchOnlinePlayers(id,players=>{if(attempt===generation){onlineCount=Object.keys(players || {}).length;paintOnlineCount();}},e=>{if(attempt===generation){onlineCount=null;paintOnlineCount();fail(e);}});
      $('session-status').textContent=result?.resumed?'已恢復本場紀錄：答案與分數保留。':'已加入本場，等待主持人開始。';
      update(p);
    },
    onError:e=>{if(attempt!==generation)return;if(e.code==='game/join-closed'){notify('');paint();}else{fail(e);$('retry').hidden=false;}}
  });
  stopPublic=joinSession.stop;

}
async function init(){
  if(isDemo){api=await (await import('./demo.js?v=20261209-21')).demoService();gameId='demo-local';profile={displayName:'體驗玩家',pictureUrl:''};}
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
  const attempt=generation,id=gameId,version=state.rejoinVersion;reconnecting=true;$('reconnect').disabled=true;notify('');
  try{await api.reconnect(id,version);if(attempt!==generation)return;acknowledgedVersion=version;update(state);$('session-status').textContent='已重新連線，原本的答案與分數已恢復。';}
  catch(e){if(attempt===generation)fail(e);}
  finally{reconnecting=false;$('reconnect').disabled=false;}
};
$('retry').onclick=()=>{if(joinSession&&!joined){notify('');joinSession.retry();}else location.reload();};
init().catch(e=>{$('loading').textContent='尚未加入遊戲';$('retry').hidden=false;fail(e);});
