import {renderFinalResults} from './leaderboard.js?v=20261216-47';
import {downloadBlob,resultsCsv} from './export-csv.js?v=20261210-32';
import {archiveReasons} from './game-history.js?v=20261216-49';

const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const date=value=>Number.isFinite(value)?new Date(value).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false}):'未記錄';
const title=a=>String(a.title || '未命名活動').replace(/\.json$/i,'');
const filename=a=>`${title(a).replace(/[<>:"/\\|?*\x00-\x1f]/g,'_')}-${a.gameId}-${a.key}`;
export function initHistoryPanel(root,api,onError){
  root.replaceChildren();root.append(node('h2','歷史場次'));
  root.append(node('p','結束、Reset、換題庫或關閉本場前自動封存。未出完題目會標為提前結束。刪除歷史不會重置目前遊戲。'));
  const refresh=node('button','載入／重新整理歷史','secondary');refresh.type='button';
  const search=node('input');search.type='search';search.placeholder='搜尋活動名稱';search.setAttribute('aria-label','搜尋歷史活動名稱');
  const status=node('p');status.setAttribute('role','status');
  const list=node('div'),detail=node('section');detail.tabIndex=-1;detail.className='history-detail';detail.hidden=true;
  root.append(refresh,search,status,list,detail);
  let entries=[],limit=20,loading=false;
  const button=(label,fn,cls='secondary')=>{const b=node('button',label,cls);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){onError(e);}finally{b.disabled=false;}};return b;};
  function show(a){
    detail.replaceChildren();detail.hidden=false;
    detail.append(node('h3',`${title(a)}・第 ${a.runNumber} 場`),node('p',`${date(a.startedAt)} → ${date(a.archivedAt)}（台灣時間）`));
    detail.append(node('p',`${archiveReasons[a.reason] || a.reason}・${a.public.endedEarly?'提前結束':'已完成'}・已出 ${a.public.scoredQuestions || 0} / ${a.public.totalQuestions} 題・${a.playerCount} 位玩家`));
    const results=node('div');renderFinalResults(results,a.public,{role:'host'});detail.append(results);
    const rows=Object.values(a.public.leaderboard || {});
    detail.append(node('h3','逐題答案與作答紀錄'));
    a.questions.forEach((q,i)=>{
      const box=node('details');box.append(node('summary',`第 ${i+1} 題：${q.question}${i>=(a.public.scoredQuestions || 0)?'（尚未出題）':''}`));
      box.append(node('p',Object.entries(q.options).map(([key,value])=>`${key}．${value}`).join('　')),
        node('p',`正確答案：${q.correctAnswer}．${q.options[q.correctAnswer]}`),node('p',q.explanation || ''));
      if(q.scripture)box.append(node('p',q.scripture));
      rows.forEach(r=>{
        const answer=a.answers?.[q.id]?.[r.uid],score=r.questionResults?.[q.id];
        box.append(node('p',`${r.displayName}：${answer?.selectedOption || '未作答'}；基本 ${score?.baseScore || 0} ＋速度 ${score?.speedBonus || 0} ＝ ${score?.totalScore || 0} 分`));
      });detail.append(box);
    });
    detail.append(button('收起明細',()=>{detail.hidden=true;refresh.focus();}));
    detail.focus({preventScroll:true});detail.scrollIntoView({behavior:'smooth',block:'start'});
  }
  function draw(){
    const filtered=entries.filter(a=>title(a).toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase()));
    status.textContent=`共 ${entries.length} 場${search.value?`，符合搜尋 ${filtered.length} 場`:''}`;
    list.replaceChildren();
    if(!filtered.length){list.append(node('p','尚無符合的歷史場次。新版啟用前已刪除的紀錄無法還原。'));return;}
    filtered.slice(0,limit).forEach(a=>{
      const card=node('article',undefined,'history-item');
      card.append(node('h3',`${title(a)}・第 ${a.runNumber} 場`),node('p',`${date(a.archivedAt)}・${a.playerCount} 人・${a.public.scoredQuestions || 0}/${a.public.totalQuestions} 題・${a.public.endedEarly?'提前結束':'已完成'}（${archiveReasons[a.reason] || a.reason}）`));
      const actions=node('div',undefined,'button-row');
      actions.append(button('查看完整成績',()=>show(a)),button('下載 CSV',()=>downloadBlob(new Blob([resultsCsv(Object.values(a.public.leaderboard || {}),a.answers,a.questions)],{type:'text/csv;charset=utf-8'}),`${filename(a)}.csv`)),
        button('下載完整 JSON',()=>downloadBlob(new Blob([JSON.stringify(a,null,2)],{type:'application/json'}),`${filename(a)}.json`)),
        button('刪除此場',async()=>{
          if(!confirm(`永久刪除「${title(a)}」第 ${a.runNumber} 場的歷史紀錄？無法復原，建議先下載。正在進行的遊戲不受影響。`))return;
          await api.deleteHistory(a.gameId,a.key);detail.hidden=true;await load();
        },'danger'));
      card.append(actions);list.append(card);
    });
    if(filtered.length>limit)list.append(button('顯示更多',()=>{limit+=20;draw();}));
  }
  async function load(){
    if(loading)return;loading=true;refresh.disabled=true;status.textContent='正在載入歷史場次…';
    try{entries=await api.listHistory();limit=20;draw();}catch(e){status.textContent='讀取失敗，請確認連線後重新整理。';onError(e);}finally{loading=false;refresh.disabled=false;}
  }
  refresh.onclick=load;search.oninput=()=>{limit=20;draw();};
  return {refresh:load};
}
