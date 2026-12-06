import {$,isDemo,modeBanner,fail,renderRoster,renderQuestion,renderReveal,progress,connection,el,clear,sound} from './ui.js?v=20261206-3';
import {anonymousLogin} from './auth.js?v=20261206-3';
import {service} from './game-service.js?v=20261206-3';
import {gameIdFromUrl} from './liff-init.js?v=20261206-3';
import {renderQr} from './qrcode.js?v=20261206-3';
import {renderLeaderboard,CLOSING} from './leaderboard.js?v=20261206-3';
let state,roster={},page=0,explanationPage=0,lastStatus;
modeBanner();
function render(){
  if(!state)return;const p=state;
  $('activity-title').textContent=p.title;$('waiting').hidden=p.status!=='WAITING';$('round').hidden=!['QUESTION_OPEN','QUESTION_CLOSED'].includes(p.status);$('answer-screen').hidden=p.status!=='ANSWER_REVEALED';$('finished').hidden=p.status!=='FINISHED';
  if(p.status==='WAITING'){$('player-count').textContent=Object.keys(roster).length;renderRoster($('roster'),Object.fromEntries(Object.entries(roster).slice((page%Math.max(1,Math.ceil(Object.keys(roster).length/18)))*18,(page%Math.max(1,Math.ceil(Object.keys(roster).length/18))+1)*18)));}
  renderQuestion($('question'),p);progress($('progress'),p.statistics);
  const questionText=$('question').querySelector('.question-text');
  if(questionText)questionText.textContent=questionText.textContent.replace(/\n\s*\n/g,'\n');
  $('round-status').textContent=p.status==='QUESTION_CLOSED'?'作答結束，準備揭曉':'請在手機上選擇答案';
  if(p.status==='ANSWER_REVEALED'){
    const r=p.revealedAnswer;renderReveal($('reveal'),r);
    const sections=$('reveal').querySelectorAll('.explanation');sections.forEach((node,i)=>node.hidden=i!==explanationPage%sections.length);
    $('explanation-page').textContent=`解析 ${explanationPage%sections.length+1} / ${sections.length} • 每 12 秒換頁`;
    const counts=p.statistics?.distribution || {},total=p.statistics?.answered || 0,correct=counts[r.correctAnswer] || 0;
    $('correct-rate').textContent=`${correct} 人答對 • 答對率 ${total?Math.round(correct/total*100):0}%（已作答者）`;
    clear($('distribution'));Object.entries(counts).forEach(([key,n])=>{const bar=el('div',`bar option-${key}`);bar.append(el('strong','',key),el('span','bar-track'),el('span','',`${n} 人`));bar.children[1].style.setProperty('--fill',`${total?n/total*100:0}%`);$('distribution').append(bar);});
  }
  if(p.status==='FINISHED'){const rows=Object.values(p.leaderboard || {});renderLeaderboard($('leaderboard'),rows,{page:page%Math.max(1,Math.ceil(rows.length/6)),pageSize:6});$('closing').textContent=CLOSING;}
  if(lastStatus!==p.status){sound(p.status==='FINISHED'?'finish':p.status==='ANSWER_REVEALED'?'reveal':'open');lastStatus=p.status;}
  requestAnimationFrame(fitQuestion);
}
function fitQuestion(){
  const box=$('question');if(!box || $('round').hidden)return;
  box.style.fontSize='';box.classList.remove('split-question');
  if(box.scrollHeight>box.clientHeight+2 && innerWidth>=1000)box.classList.add('split-question');
  let size=parseFloat(getComputedStyle(box).fontSize);
  while(box.scrollHeight>box.clientHeight+2 && size>22){size=Math.max(22,size-1);box.style.fontSize=`${size}px`;}
}
window.addEventListener('resize',fitQuestion);
$('full-screen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().catch(fail);
$('next-explanation').onclick=()=>{explanationPage++;render();};
setInterval(()=>{page++;explanationPage++;render();},12000);
async function init(){let api;if(isDemo)api=await (await import('./demo.js?v=20261206-3')).demoService();else {await anonymousLogin();api=await service();}
  const id=isDemo?'demo-local':gameIdFromUrl();if(!id)throw new Error('請從主持人控制台開啟電視展示，或使用包含 gameId 的網址。');connection(api);renderQr($('qr'),id).catch(e=>{$('qr').textContent=e.message;});
  api.watchPublic(id,p=>{state=p;if(!p){$('activity-title').textContent='等待主持人建立遊戲';for(const section of ['waiting','round','answer-screen','finished'])$(section).hidden=true;}render();},fail);
  api.watchPlayers(id,players=>{roster=players || {};render();},fail);
}
init().catch(fail);
