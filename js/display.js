import {$,isDemo,modeBanner,fail,renderRoster,renderQuestion,renderReveal,progress,connection,el,clear,sound} from './ui.js?v=20261210-32';
import {anonymousLogin} from './auth.js?v=20261210-32';
import {activityDisplayName} from './activity-name.js?v=20261210-32';
import {initSnow} from './christmas-snow.js?v=20261210-32';
import {displaySettingsChannel,normalizeDisplaySettings} from './display-settings.js?v=20261210-32';
const snow=initSnow();
import {service} from './game-service.js?v=20261210-32';
import {renderQr} from './qrcode.js?v=20261210-32';
import {renderFinalResults,CLOSING} from './leaderboard.js?v=20261210-32';
import {countdownText,canAnswer} from './round-control.js?v=20261210-32';
import {createDisplayAudio} from './display-native.js?v=20261215-44';
const displaySound=createDisplayAudio({bridge:window.chrome?.webview,checkbox:$('sound'),fallback:sound});
let api,state,roster={},page=0,explanationPage=0,lastStatus,stopPublic,stopPlayers;
function paintCountdown(){const text=countdownText(state,api?.now());$('countdown').textContent=text;$('countdown').hidden=!text;if(state?.status==='QUESTION_OPEN'&&!canAnswer(state,api?.now()))$('round-status').textContent='作答結束，準備揭曉';}
setInterval(paintCountdown,200);
modeBanner();
function render(){
  paintCountdown();
  $('tv-qr-overlay').hidden=state?.tvQrVisible!==true;
  if(!state){$('waiting-heading').textContent='掃碼加入，等候主持人開場';$('player-count').textContent='0';renderRoster($('roster'),{});return;}const p=state;
  $('activity-title').textContent=activityDisplayName(p.title);
  $('waiting-heading').replaceChildren(el('span','waiting-line',`本場共 ${p.totalQuestions} 題`),el('span','waiting-line','掃碼加入，準備開始！'));
  $('waiting').hidden=p.status!=='WAITING';$('round').hidden=!['QUESTION_OPEN','QUESTION_CLOSED'].includes(p.status);$('answer-screen').hidden=p.status!=='ANSWER_REVEALED';$('finished').hidden=p.status!=='FINISHED';
  if(p.status==='WAITING'){$('player-count').textContent=Object.keys(roster).length;renderRoster($('roster'),Object.fromEntries(Object.entries(roster).slice((page%Math.max(1,Math.ceil(Object.keys(roster).length/18)))*18,(page%Math.max(1,Math.ceil(Object.keys(roster).length/18))+1)*18)));if(!Object.keys(roster).length)$('roster').textContent='目前沒有在線玩家，請掃碼加入或重新連線。';}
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
  if(p.status==='FINISHED'){$('finished-summary').textContent=p.endedEarly?`本場提前結束 · 計分 ${p.scoredQuestions} 題 · 基本滿分 ${p.scoreMax} 分＋速度加分`:'全場完成，恭喜所有勇士！';renderFinalResults($('leaderboard'),p,{role:'tv',page});$('closing').textContent=CLOSING;}
  if(lastStatus!==p.status){displaySound(p.status==='FINISHED'?'finish':p.status==='ANSWER_REVEALED'?'reveal':'open');lastStatus=p.status;}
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
async function init(){if(isDemo)api=await (await import('./demo.js?v=20261210-32')).demoService();else {await anonymousLogin();api=await service();}
  api.watchClock();
  displaySettingsChannel('player',isDemo).then(channel=>channel.watch(raw=>{if(raw)snow?.applySettings(normalizeDisplaySettings(raw));},console.warn)).catch(console.warn);
  connection(api);for(const target of ['qr','tv-qr-code'])renderQr($(target),isDemo?'demo-local':null,{size:900}).catch(e=>{$(target).textContent=e.message;});
  function attach(id){stopPublic?.();stopPlayers?.();state=null;roster={};page=0;explanationPage=0;lastStatus=null;$('tv-qr-overlay').hidden=true;
    $('activity-title').textContent='等待主持人開場';$('waiting-heading').textContent='掃碼加入，等候主持人開場';$('player-count').textContent='0';renderRoster($('roster'),{});$('waiting').hidden=false;for(const section of ['round','answer-screen','finished'])$(section).hidden=true;
    if(!id)return;
    stopPublic=api.watchPublic(id,p=>{state=p;if(!p){$('activity-title').textContent='主持人正在準備下一場';for(const section of ['round','answer-screen','finished'])$(section).hidden=true;$('waiting').hidden=false;}render();},fail);
    stopPlayers=api.watchOnlinePlayers(id,players=>{roster=players || {};render();},fail);
  }
  if(isDemo)attach('demo-local');else api.watchActive(attach,fail);
}
init().catch(fail);
