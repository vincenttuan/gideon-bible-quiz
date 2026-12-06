import {$,isDemo,modeBanner,fail,notify,avatar,renderQuestion,renderReveal,connection,sound} from './ui.js?v=20261206-10';
import {anonymousLogin} from './auth.js?v=20261206-10';
import {service} from './game-service.js?v=20261206-10';
import {lineProfile,gameIdFromUrl} from './liff-init.js?v=20261206-10';
import {renderLeaderboard,CLOSING} from './leaderboard.js?v=20261206-10';
let api,gameId,profile,state,own=null,selected=null,questionId,stopOwn,stopPublic,loadingOwn=false,sending=false,previousStatus,generation=0;
modeBanner();
function paint(){
  if(!state)return;const p=state;
  $('loading').hidden=true;$('player-content').hidden=false;
  $('activity-title').textContent=p.title;$('joined-count').textContent=`${p.statistics?.total || 0} 位勇士已加入`;
  $('waiting').hidden=p.status!=='WAITING';$('round').hidden=p.status==='WAITING'||p.status==='FINISHED';$('finished').hidden=p.status!=='FINISHED';
  if(p.status==='FINISHED'){renderLeaderboard($('leaderboard'),p.leaderboard,{uid:api.uid(),questionId:p.currentQuestion?.id});$('closing').textContent=CLOSING;return;}
  if(p.currentQuestion){renderQuestion($('question'),p,{select:own?.selectedOption || selected,disabled:p.status!=='QUESTION_OPEN'||!!own||loadingOwn||sending,onSelect:key=>{selected=key;paint();}});}
  $('submit').hidden=p.status!=='QUESTION_OPEN'||!!own;
  $('submit').disabled=!selected||loadingOwn||sending||document.body.dataset.connected==='false';
  $('submit').textContent=sending?'正在確認送出…':'確認送出答案';
  $('answer-status').textContent=sending?'正在等待伺服器確認，請不要關閉畫面。':own?`答案已成功送出：${own.selectedOption}。等待主持人公布答案。`:p.status==='QUESTION_CLOSED'?'本題已停止作答，等待公布答案。':p.status==='QUESTION_OPEN'?'選擇一個答案，再按「確認送出」。':'';
  $('reveal').hidden=p.status!=='ANSWER_REVEALED';
  if(p.status==='ANSWER_REVEALED'){
    $('answer-status').textContent='答案已公布，等待主持人發送下一題。';
    const row=Object.values(p.leaderboard || {}).find(r=>r.uid===api.uid());
    renderReveal($('reveal'),p.revealedAnswer,own?.selectedOption || null,p.currentQuestion.points,row?.questionResults?.[p.currentQuestion.id]);
    $('current-score').textContent=row?`目前累積 ${row.totalScore ?? row.rawScore} 分（基本 ${row.rawScore}＋速度 ${row.speedBonus ?? 0}）`:'等待成績更新';
    if(previousStatus!==p.status && own?.selectedOption===p.revealedAnswer.correctAnswer)sound('reveal');
  }else $('current-score').textContent='';
  previousStatus=p.status;
}
function update(p){state=p;if(!p){$('loading').hidden=false;$('loading').textContent='主持人正在準備下一場，請稍候…';$('player-content').hidden=true;return;}
  const next=p.currentQuestion?.id;
  if(next && next!==questionId){stopOwn?.();questionId=next;own=null;selected=null;loadingOwn=true;stopOwn=api.watchOwn(gameId,next,a=>{own=a;loadingOwn=false;paint();},fail);}
  paint();
}
$('submit').onclick=async()=>{
  if(sending||!selected||own)return;
  if(document.body.dataset.connected==='false'){notify('目前已離線，請等待恢復連線再送出。','error');return;}
  const q=questionId,option=selected,attempt=generation;sending=true;paint();notify('');
  try{await api.answer(gameId,q,option);if(generation===attempt&&questionId===q)own={selectedOption:option};}
  catch(e){if(generation===attempt)fail(e);}finally{if(generation===attempt){sending=false;paint();}}
};
async function enterGame(id){
  if(id&&id===gameId)return;
  const attempt=++generation;stopPublic?.();stopOwn?.();stopPublic=stopOwn=null;
  gameId=id;state=null;own=null;selected=null;questionId=null;previousStatus=null;loadingOwn=false;sending=false;notify('');
  $('player-content').hidden=true;$('loading').hidden=false;
  $('loading').textContent=id?'正在加入這一場…':'等待主持人開場，這個畫面會自動更新。';
  if(!id)return;
  try{await api.join(id,profile);if(attempt!==generation)return;stopPublic=api.watchPublic(id,p=>{if(attempt===generation)update(p);},fail);}
  catch(e){if(attempt===generation){$('loading').textContent='尚未加入遊戲';fail(e);}}
}
async function init(){
  if(isDemo){api=await (await import('./demo.js?v=20261206-10')).demoService();gameId='demo-local';profile={displayName:'體驗玩家',pictureUrl:''};}
  else {profile=await lineProfile();if(!profile)return;await anonymousLogin();api=await service();}
  connection(api);
  $('profile-avatar').append(avatar(profile,'large'));$('profile-name').textContent=profile.displayName;
  if(isDemo){gameId=null;await enterGame('demo-local');}
  else if(profile.followActive)api.watchActive(id=>{enterGame(id).catch(fail);},fail);
  else await enterGame(profile.gameId || gameIdFromUrl());
}
init().catch(e=>{$('loading').textContent='尚未加入遊戲';fail(e);});
