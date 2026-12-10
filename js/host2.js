import {$,isDemo,modeBanner,renderQuestion,renderReveal} from './ui.js?v=20261210-32';
import {hostLogin,isAdmin} from './auth.js?v=20261210-32';
import {service} from './game-service.js?v=20261210-32';
import {commandIdentity,pastorControls} from './host-controls.js?v=20261210-32';
import {activityDisplayName} from './activity-name.js?v=20261210-32';
import {onlinePlayers} from './presence.js?v=20261210-32';
import {deadline} from './round-control.js?v=20261210-32';

let api,game,bank,gameId,stopGame,epoch=0,connected=false,busy=false,entered=false,lockedUntil=0,pendingConfirm,paintedRound='',screenKey='',syncBusy=false,lastAuto=0;
modeBanner();
function message(text,error=false){$('notice').textContent=text;$('notice').hidden=!text;$('notice').className=`notice${error?' error':''}`;}
function currentToken(){return JSON.stringify([gameId,commandIdentity(game?.public)]);}
function cancelConfirm(){pendingConfirm=null;if($('confirm-dialog').open)$('confirm-dialog').close();}
function controls(){
  const view=pastorControls(game?.public),blocked=!connected||!bank||busy||syncBusy||Date.now()<lockedUntil;
  for(const action of ['open','reveal','finish'])$(action).disabled=blocked||!view[action];
  $('open-label').textContent=view.openLabel;
  for(const action of ['open','reveal','finish'])$(action+'-hint').textContent=view[action+'Hint'];
}
function clock(){
  const p=game?.public,limit=deadline(p),active=p?.status==='QUESTION_OPEN'&&limit!==null;
  $('countdown').hidden=!active;
  if(active){const seconds=Math.max(0,Math.ceil((limit-api.now())/1000));$('countdown').textContent=seconds?`全員已答，${seconds} 秒後公布答案`:'正在自動公布答案…';}
  controls();
}
function paint(){
  const p=game?.public,view=pastorControls(p),token=currentToken();
  if(pendingConfirm&&pendingConfirm.token!==token)cancelConfirm();
  const nextKey=JSON.stringify([gameId,p?.resetVersion,p?.currentQuestionIndex,p?.status]);
  if(screenKey&&screenKey!==nextKey){
    lockedUntil=Date.now()+900;
    // New questions / Reset must not leave the pastor reading the previous explanation.
    if(p?.status==='WAITING'||p?.status==='QUESTION_OPEN'||p?.status==='FINISHED')$('main').scrollIntoView({block:'start',behavior:'instant'});
  }
  screenKey=nextKey;
  $('activity-title').textContent=p?activityDisplayName(p.title):'等待後台準備';
  $('question-count').textContent=view.current?`目前第 ${view.current} 題`:'尚未開始';
  $('remaining').textContent=p?`共 ${view.total} 題・還有 ${view.remaining} 題未出`:'題庫準備中';
  $('stage-status').textContent=view.status;
  const count=Object.keys(onlinePlayers(game)).length,answered=Object.keys(game?.answers?.[p?.currentQuestion?.id]||{}).length;
  $('attendance').textContent=p?`${count} 位玩家在線${view.current?`・本題已收到 ${answered} 份答案`:''}`:'';
  if(!busy)$('operation-status').textContent=!connected?'連線中斷，請等候恢復後再操作。':!bank?'請等候後台準備題庫。':p?.status==='FINISHED'?'請看電視上的頒獎結果。':'請按亮起的按鈕，操作後會自動同步。';
  const q=bank?.[p?.currentQuestionIndex],notesKey=JSON.stringify([gameId,p?.resetVersion,q?.id]);
  $('pastor-notes').hidden=!q;$('notes-link').hidden=!q;
  if(notesKey!==paintedRound){paintedRound=notesKey;$('question').replaceChildren();$('private-answer').replaceChildren();if(q){renderQuestion($('question'),p);renderReveal($('private-answer'),q);$('private-answer').querySelector('h2').textContent=`正確答案 ${q.correctAnswer}：${q.options[q.correctAnswer]}`;}}
  clock();
}
async function attach(id){
  if(id===gameId)return;
  const attempt=++epoch;stopGame?.();stopGame=null;cancelConfirm();gameId=id;game=null;bank=null;paintedRound='';message('');paint();
  if(!id)return;
  try{
    const questions=await api.bank(id);if(attempt!==epoch)return;
    if(!questions)throw new Error('題庫尚未就緒，請後台重新準備場次。');
    bank=questions;
    stopGame=api.watchHost(id,g=>{if(attempt!==epoch)return;game=g;paint();},e=>{if(attempt===epoch){bank=null;cancelConfirm();message('讀取場次失敗，請重新整理或請後台協助。',true);paint();}});
  }catch(e){if(attempt===epoch){message(e.message,true);paint();}}
}
async function execute(action,expected,token){
  if(busy||!connected||token!==currentToken()||!pastorControls(game?.public)[action])return;
  const id=gameId,questions=bank;busy=true;message('');controls();
  $('operation-status').textContent=action==='open'?`正在發送第 ${(game.public.currentQuestionIndex ?? -1)+2} 題…`:action==='reveal'?'正在公布本題答案…':'正在公布總成績…';
  try{await api.act(id,questions,action==='reveal'?'close-reveal':action,expected);}
  catch(e){if(id===gameId)message(/permission|逾時|network/i.test(e.message)?'操作未確認完成，請查看目前題目與連線，再試一次。':e.message,true);}
  finally{busy=false;lockedUntil=Date.now()+900;paint();}
}
function request(action){
  if($(action).disabled)return;
  const expected=commandIdentity(game.public),token=currentToken();
  const empty=action==='open'&&game.public.status==='WAITING'&&!Object.keys(onlinePlayers(game)).length;
  if(action==='finish'||empty){
    pendingConfirm={action,expected,token};
    $('confirm-title').textContent=empty?'目前沒有玩家在線':'準備公布總成績';
    $('confirm-copy').textContent=empty?'仍要立即發送第一題嗎？':`全部 ${game.public.totalQuestions} 題已完成，要現在頒獎嗎？`;
    $('accept-confirm').textContent=empty?'仍要開始':'確認公布';$('confirm-dialog').showModal();
  }else execute(action,expected,token);
}
for(const action of ['open','reveal','finish'])$(action).onclick=()=>request(action);
$('cancel-confirm').onclick=cancelConfirm;
$('confirm-dialog').addEventListener('cancel',()=>{pendingConfirm=null;});
$('accept-confirm').onclick=()=>{const request=pendingConfirm;cancelConfirm();if(request)execute(request.action,request.expected,request.token);};
async function enter(){
  if(entered)return;entered=true;
  try{
    api=isDemo?await(await import('./demo.js?v=20261210-32')).demoService():await service('host');api.watchClock();
    $('login-panel').hidden=true;$('workspace').hidden=false;
    api.connected(on=>{connected=!!on;$('connection').textContent=on?(isDemo?'● 示範':'● 已連線'):'● 已斷線';$('connection').classList.toggle('offline',!on);if(!on)cancelConfirm();paint();});
    api.watchActive(id=>attach(id),e=>{bank=null;cancelConfirm();message('無法取得目前場次，請重新整理或請後台協助。',true);paint();});
    setInterval(async()=>{
      clock();if(!connected||!gameId||!bank||busy||syncBusy)return;
      const id=gameId,questions=bank,expected=commandIdentity(game?.public),limit=deadline(game?.public);
      if(!['QUESTION_OPEN','QUESTION_CLOSED'].includes(game?.public?.status))return;
      if(Date.now()-lastAuto<800)return;lastAuto=Date.now();syncBusy=true;
      try{await api.syncCounts(id);if(id===gameId&&limit!==null&&api.now()>=limit)await api.act(id,questions,'close-reveal',expected);}
      catch(e){if(id===gameId&&!/後台已更新|題目已切換/.test(e.message))message('自動同步未完成，可按「公布本題答案」重試。',true);}
      finally{syncBusy=false;controls();}
    },200);
  }catch(e){entered=false;throw e;}
}
$('login-form').onsubmit=async e=>{e.preventDefault();$('login').disabled=true;message('');try{await hostLogin($('password').value);await enter();}catch(e){message(e.message,true);}finally{$('password').value='';$('login').disabled=false;}};
if(isDemo)enter().catch(e=>message(e.message,true));else isAdmin().then(ok=>{if(ok)return enter();}).catch(e=>message('連線未完成，請輸入密碼登入。',true));
