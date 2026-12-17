import {el,clear,avatar,roundScoreText} from './ui.js?v=20261217-51';
import {titleFor,RESULTS_VERSION} from './scoring.js?v=20261217-51';
import {leaderboardIndex} from './data-index.js?v=20261217-51';
export const CLOSING='聖誕節最大的奧祕，不只是童女如何生下一個嬰孩，而是創造宇宙的主，如何真實地成為祂所創造的人。';
export function renderLeaderboard(node,rows,{uid,questionId,page=0,pageSize=100000}={}) {
  clear(node);const index=leaderboardIndex(rows);rows=index.rows;
  const mine=index.byUid.get(uid);
  if(mine){const personal=el('div','personal-score');personal.append(el('span','eyebrow',`你的總分 • 第 ${mine.rank} 名`),el('strong','score-number',`${mine.totalScore ?? mine.rawScore}`),el('p','',`基本 ${mine.rawScore}＋速度加分 ${mine.speedBonus ?? 0}＝總分 ${mine.totalScore ?? mine.rawScore}`),el('p','muted',`答對 ${mine.correctCount} 題 • 基本分 ${mine.rawScore} / ${mine.maxScore ?? "—"}`));
    const result=mine.questionResults?.[questionId];if(result)personal.append(el('p',result.speedBonus?'round-points speed-award':'round-points',`最後一題：${roundScoreText(result)}`));
    personal.append(el('h3','',titleFor(mine.finalScore)),el('small','muted','趣味稱號依基本分換算，不代表實際神學資格。'));node.append(personal);}
  const podium=el('div','podium');rows.filter(r=>r.rank<=3).slice(0,6).forEach(r=>{const card=el('div',`podium-card rank-${r.rank}`);card.append(el('span','medal',r.rank===1?'♛':r.rank===2?'✦':'✧'),avatar(r),el('strong','',r.displayName),el('span','',`第 ${r.rank} 名　${r.totalScore ?? r.rawScore} 分`),el('small','',`答對 ${r.correctCount} 題 • 速度 +${r.speedBonus ?? 0}`));podium.append(card);});node.append(podium);
  const list=el('ol','ranking');rows.slice(page*pageSize,(page+1)*pageSize).forEach(r=>{const row=el('li',r.uid===uid?'mine':'');row.append(el('span','rank',String(r.rank)),avatar(r),el('span','name',r.displayName),el('strong','',`${r.totalScore ?? r.rawScore} 分`),el('small','',`基本 ${r.rawScore}＋速度 ${r.speedBonus ?? 0}`));list.append(row);});node.append(list);
}

export function formatTime(ms){return Number.isFinite(ms)?`${(ms/1000).toFixed(3)} 秒`:'時間紀錄不完整';}
export function accuracy(row){return row.totalQuestions?`${Math.floor(row.correctCount*1000/row.totalQuestions)/10}%`:'—';}
export function renderFinalResults(node,p,{role='player',uid,page=0}={}) {
  clear(node);
  if(p.resultsVersion!==RESULTS_VERSION){node.append(el('p','notice','正在更新頒獎結果，請主持人保持主控台開啟。'));return;}
  const {rows,byUid}=leaderboardIndex(p.leaderboard),awards=Object.values(p.awards || {});
  const rule=el('section','ranking-rule');
  rule.append(el('strong','','排名看總分＝基本分＋速度加分'),el('p','','先達獎項答對率門檻，再比總分；同分時，總作答時間較短者優先。'),el('p','ranking-example','答對題數較多，不一定排名較前；速度加分也會影響總分。'));
  node.append(rule);
  const podium=el('div','award-podium');
  for(const award of awards){
    const winners=(award.winners || []).map(id=>byUid.get(id)).filter(Boolean);
    const card=el('section',`award-card award-${award.place}${winners.length?'':' vacant'}`);
    card.append(el('h3','award-title',`${['🥇','🥈','🥉'][award.place-1]} 第 ${award.place} 名`),el('small','award-threshold',`得獎門檻：答對至少 ${award.threshold}%（${award.minCorrect} 題）`));
    if(!winners.length)card.append(el('strong','vacancy','從缺'),el('p','','無符合資格的得獎者'));
    // TV rotates tied winners without hiding another award or overflowing the screen.
    const shown=role==='tv'&&winners.length?[winners[page%winners.length]]:winners;
    for(const r of shown){const winner=el('div','award-winner');winner.append(avatar(r,'large'),el('strong','winner-name',r.displayName),el('strong','winner-score',`總分 ${r.totalScore} 分`),el('span','winner-breakdown',`基本 ${r.rawScore} 分＋速度加分 ${r.speedBonus} 分`),el('span','winner-accuracy',`答對 ${r.correctCount}／${r.totalQuestions} 題（${accuracy(r)}）`),el('small','winner-time',`總作答時間 ${formatTime(r.totalAnswerTime)}`));card.append(winner);}
    if(winners.length>1)card.append(el('small','tie-note',`同分同時間，共 ${winners.length} 人並列${role==='tv'&&winners.length>1?'・每 12 秒輪播':''}`));
    podium.append(card);
  }
  node.append(podium);
  if(p.scoredQuestions<p.totalQuestions)node.append(el('p','results-note',`本場僅出 ${p.scoredQuestions}／${p.totalQuestions} 題，未完成整份題庫，三個獎項從缺。`));
  if(role!=='tv')node.append(el('p','results-note','第一／二／三名答對率門檻為 80%／70%／60%，依序從尚未得獎且達門檻者中選出。答對率用於判定資格，名次以總分與總作答時間決定；兩者皆相同則並列。漏答計 0 分並算錯，答對率以整份題庫計算。答錯計入時間，漏答以該題開放全長計算。'));
  const mine=byUid.get(uid);
  if(role==='player'){
    if(mine){const personal=el('section','personal-score');personal.append(el('h2','','我的成績'),el('p','',mine.awardPlace?`🎉 恭喜獲得第 ${mine.awardPlace} 名！`:'謝謝你一起挑戰聖經智慧！'),el('strong','score-number',`總分 ${mine.totalScore} 分`),el('p','',`分數排名：第 ${mine.rank} 名／${rows.length} 人`),el('p','',`基本 ${mine.rawScore} 分＋速度加分 ${mine.speedBonus} 分`),el('p','',`已作答 ${mine.answeredCount}／${mine.totalQuestions} 題・答對 ${mine.correctCount} 題（${accuracy(mine)}）`),el('p','',`總作答時間：${formatTime(mine.totalAnswerTime)}`),el('p','award-reason',mine.awardReason));if(mine.notParticipatedCount)personal.append(el('p','',`未參與 ${mine.notParticipatedCount} 題，各計 0 分`));const last=mine.questionResults?.[p.currentQuestion?.id];if(last)personal.append(el('p','final-round-points',`最後一題：${roundScoreText(last)}`));node.prepend(personal);}
    else node.append(el('p','notice','本場沒有你的參賽紀錄，請使用原本的 LINE／瀏覽器查看。'));
  }
  if(role==='host'){
    node.append(el('h3','',`全體成績（${rows.length} 人，包含離線玩家）`));
    const wrap=el('div','results-scroll');wrap.tabIndex=0;wrap.setAttribute('aria-label','全體成績表，可橫向捲動');
    const table=el('table','results-table'),head=el('thead'),header=el('tr');
    for(const label of ['總分排名','玩家','獎項／資格','總分','基本分＋速度加分','已答／全題','答對／全題','答對率','總作答時間']){const th=el('th','',label);th.scope='col';header.append(th);}head.append(header);table.append(head);
    const body=el('tbody');for(const r of rows){const tr=el('tr');for(const value of [r.rank,r.displayName,r.awardReason,r.totalScore,`${r.rawScore}＋${r.speedBonus}`,`${r.answeredCount}／${r.totalQuestions}`,`${r.correctCount}／${r.totalQuestions}`,accuracy(r),formatTime(r.totalAnswerTime)])tr.append(el('td','',String(value)));body.append(tr);}table.append(body);wrap.append(table);node.append(wrap);
  }
}
