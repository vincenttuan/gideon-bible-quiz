import {$,isDemo,modeBanner,fail,notify,avatar,renderQuestion,renderReveal,connection,sound} from './ui.js?v=20261206-2';
import {anonymousLogin} from './auth.js?v=20261206-2';
import {service} from './game-service.js?v=20261206-2';
import {lineProfile,gameIdFromUrl} from './liff-init.js?v=20261206-2';
import {renderLeaderboard,CLOSING} from './leaderboard.js?v=20261206-2';
let api,gameId,profile,state,own=null,selected=null,questionId,stopOwn,loadingOwn=false,sending=false,previousStatus;
modeBanner();
function paint(){
  if(!state)return;const p=state;
  $('loading').hidden=true;$('player-content').hidden=false;
  $('activity-title').textContent=p.title;$('joined-count').textContent=`${p.statistics?.total || 0} 位勇士已加入`;
  $('waiting').hidden=p.status!=='WAITING';$('round').hidden=p.status==='WAITING'||p.status==='FINISHED';$('finished').hidden=p.status!=='FINISHED';
  if(p.status==='FINISHED'){renderLeaderboard($('leaderboard'),p.leaderboard,{uid:api.uid()});$('closing').textContent=CLOSING;return;}
  if(p.currentQuestion){renderQuestion($('question'),p,{select:own?.selectedOption || selected,disabled:p.status!=='QUESTION_OPEN'||!!own||loadingOwn||sending,onSelect:key=>{selected=key;paint();}});}
  $('submit').hidden=p.status!=='QUESTION_OPEN'||!!own;
  $('submit').disabled=!selected||loadingOwn||sending||document.body.dataset.connected==='false';
  $('submit').textContent=sending?'正在確認送出…':'確認送出答案';
  $('answer-status').textContent=sending?'正在等待伺服器確認，請不要關閉畫面。':own?`答案已成功送出：${own.selectedOption}。等待主持人公布答案。`:p.status==='QUESTION_CLOSED'?'本題已停止作答，等待公布答案。':p.status==='QUESTION_OPEN'?'選擇一個答案，再按「確認送出」。':'';
  $('reveal').hidden=p.status!=='ANSWER_REVEALED';
  if(p.status==='ANSWER_REVEALED'){
    $('answer-status').textContent='答案已公布，等待主持人發送下一題。';
    renderReveal($('reveal'),p.revealedAnswer,own?.selectedOption || null,p.currentQuestion.points);
    const row=Object.values(p.leaderboard || {}).find(r=>r.uid===api.uid());
    $('current-score').textContent=row?`目前累積 ${row.rawScore} / 90 分（百分制 ${row.finalScore} 分）`:'等待成績更新';
    if(previousStatus!==p.status && own?.selectedOption===p.revealedAnswer.correctAnswer)sound('reveal');
  }else $('current-score').textContent='';
  previousStatus=p.status;
}
function update(p){state=p;if(!p){$('loading').hidden=true;$('player-content').hidden=true;notify('這場遊戲不存在或已清除，請向主持人取得新的 QR Code。','error');return;}
  const next=p.currentQuestion?.id;
  if(next && next!==questionId){stopOwn?.();questionId=next;own=null;selected=null;loadingOwn=true;stopOwn=api.watchOwn(gameId,next,a=>{own=a;loadingOwn=false;paint();},fail);}
  paint();
}
$('submit').onclick=async()=>{
  if(sending||!selected||own)return;
  if(document.body.dataset.connected==='false'){notify('目前已離線，請等待恢復連線再送出。','error');return;}
  const q=questionId,option=selected;sending=true;paint();notify('');
  try{await api.answer(gameId,q,option);if(questionId===q)own={selectedOption:option};}
  catch(e){fail(e);}finally{sending=false;paint();}
};
async function init(){
  if(isDemo){api=await (await import('./demo.js?v=20261206-2')).demoService();gameId='demo-local';profile={displayName:'體驗玩家',pictureUrl:''};}
  else {profile=await lineProfile();if(!profile)return;gameId=profile.gameId || gameIdFromUrl();if(!gameId)throw new Error('請從主持人的 QR Code 進入遊戲，這個連結沒有遊戲編號。');await anonymousLogin();api=await service();}
  connection(api);await api.join(gameId,profile);
  $('profile-avatar').append(avatar(profile,'large'));$('profile-name').textContent=profile.displayName;
  api.watchPublic(gameId,update,fail);
}
init().catch(e=>{$('loading').textContent='尚未加入遊戲';fail(e);});
