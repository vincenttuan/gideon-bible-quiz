import {basePoints} from './scoring.js?v=20261217-51';
export const $=id=>document.getElementById(id);
export const isDemo=new URLSearchParams(location.search).get('mode')==='demo';
export function el(tag,className,text){const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;}
export function clear(node){node.replaceChildren();return node;}
export function errorMessage(error){
  const code=error?.code || '';
  if (/permission.denied|PERMISSION_DENIED/i.test(code+' '+error?.message)) return '操作未完成：可能已停止作答、需要重新連線、題目已切換，或帳號沒有權限。請確認畫面最新狀態。';
  if (/invalid-credential|wrong-password|user-not-found/.test(code)) return '登入資料不正確，請確認 Email 與密碼。';
  if (/network/.test(code))return '目前網路不穩定，請確認連線。答案必須顯示「已送出」或「已改為」並出現 ✓ 才算完成。';
  if (/too-many/.test(code))return '嘗試次數過多，請稍後再試。';
  if (/operation-not-allowed/.test(code))return 'Firebase 尚未啟用所需的登入方式，請檢查 Authentication 設定。';
  return error?.message || '操作未完成，請稍後再試。';
}
export function notify(message,type='info'){const node=$('notice');if(node){node.textContent=message;node.className=`notice ${type}`;node.hidden=!message;}}
export function fail(error){notify(errorMessage(error),'error');}
export function avatar(profile,size=''){const wrap=el('span',`avatar ${size}`,profile.displayName?.slice(0,1) || '✦');try{const url=new URL(profile.pictureUrl);if(url.protocol==='https:' && (url.hostname==='profile.line-scdn.net' || url.hostname.endsWith('.line-scdn.net'))){const img=el('img');img.src=url.href;img.alt='';img.referrerPolicy='no-referrer';img.onerror=()=>img.remove();wrap.append(img);}}catch{}return wrap;}
export function renderRoster(node,players){clear(node);Object.values(players || {}).forEach(p=>{const chip=el('div','person');chip.append(avatar(p),el('span','',p.displayName));node.append(chip);});if(!node.children.length)node.append(el('p','muted','還沒有參賽者，邀請大家掃碼加入吧。'));}
const questionViews=new WeakMap();
export function renderQuestion(node,p,{select,onSelect,disabled=false}={}) {
  const q=p.currentQuestion;if(!q){clear(node);questionViews.delete(node);return;}
  const fields=[q.id,q.question,q.difficulty,p.currentQuestionIndex,p.totalQuestions,!!onSelect,...['A','B','C','D'].map(key=>q.options[key])];
  let view=questionViews.get(node);
  const update=()=>{view.onSelect=onSelect;for(const [key,item] of view.buttons){item.disabled=disabled;item.classList.toggle('selected',select===key);item.setAttribute('aria-pressed',String(select===key));}};
  if(view && node.children[0]===view.first && fields.every((value,i)=>value===view.fields[i])){update();return;}
  clear(node);view={fields,buttons:new Map(),onSelect};
  const level=basePoints(q.difficulty);
  node.classList.toggle('final-round',p.currentQuestionIndex===p.totalQuestions-1 && level===3);
  const meta=el('div',`eyebrow difficulty question-meta level-${level}`);
  const credit=el('span','question-credit'),logo=el('img');
  logo.src='assets/gideon-warriors-logo.png';logo.alt='基甸勇士 Logo';logo.width=48;logo.height=48;
  credit.append(logo,el('span','','基甸勇士製作'));
  meta.append(el('span','',`第 ${p.currentQuestionIndex+1} / ${p.totalQuestions} 題　•　${q.difficulty}　•　基本 ${level} 分`),credit);node.append(meta);
  node.append(el('div','stars','★'.repeat(level)));
  node.append(el('h2','question-text',q.question));
  const options=el('div','options');
  Object.entries(q.options).forEach(([key,text])=>{const item=el(onSelect?'button':'div',`option option-${key}${select===key?' selected':''}`);item.append(el('span','option-letter',key),el('span','option-copy',text));if(onSelect){item.type='button';item.onclick=()=>view.onSelect(key);view.buttons.set(key,item);}options.append(item);});node.append(options);
  view.first=meta;questionViews.set(node,view);update();
}
export function roundScoreText(result){
  const {baseScore,speedBonus,totalScore,correctOrder}=result;
  return `本題 +${totalScore} 分＝答對 +${baseScore}、速度 +${speedBonus}`+(speedBonus?`（第 ${correctOrder} 位答對）`:baseScore?'（未進入答對前三名）':'（答錯或未作答）');
}
export function renderReveal(node,revealed,selected,points,result){
  clear(node);if(!revealed)return;
  const correct=selected===revealed.correctAnswer;
  if(selected!==undefined) {
    node.append(el('h2',correct?'correct':'',correct?`恭喜答對！＋${result?.totalScore ?? points} 分`:'這題再學一點，一起加油！'),el('p','',`你的答案：${selected || '未作答'}　｜　正確答案：${revealed.correctAnswer}`));
    if(result)node.append(el('p',result.speedBonus?'round-points speed-award':'round-points',roundScoreText(result)));
  }
  else node.append(el('h2','correct',`正確答案 ${revealed.correctAnswer}`));
  [['聖經經文',revealed.scripture],['一起讀懂',revealed.explanation],['留意這個陷阱',revealed.trap],['延伸思想',revealed.reflection]].forEach(([title,text])=>{if(text){const section=el('section','explanation');section.append(el('h3','',title),el('p','',text));node.append(section);}});
}
export function progress(node,stats={}){const total=stats.total || 0, answered=stats.answered || 0;node.textContent=`${answered} / ${total} 人已作答（${total?Math.round(answered/total*100):0}%）`;}
export function connection(service,onChange=()=>{}){return service.connected(online=>{const node=$('connection');if(node){node.textContent=online?(isDemo?'● 本機 Demo':'● 即時連線中'):'○ 連線中斷・正在重新連線';node.classList.toggle('offline',!online);}document.body.dataset.connected=String(!!online);onChange(!!online);});}
export function modeBanner(){if(isDemo){const banner=el('div','demo-banner','操作示範 • 僅限這個瀏覽器／同一網址的分頁同步，不會寫入正式 Firebase');document.body.prepend(banner);}}
let audio;
export function sound(kind){if(!$('sound')?.checked)return;try{audio ??=new (window.AudioContext || window.webkitAudioContext)();audio.resume();const notes=kind==='finish'?[523,659,784,1047]:kind==='reveal'?[659,784]:[523,659];notes.forEach((f,i)=>{const o=audio.createOscillator(),g=audio.createGain(),at=audio.currentTime+i*.16;o.frequency.value=f;g.gain.setValueAtTime(.07,at);g.gain.exponentialRampToValueAtTime(.001,at+.3);o.connect(g);g.connect(audio.destination);o.start(at);o.stop(at+.3);});}catch{}}
