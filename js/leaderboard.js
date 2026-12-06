import {el,clear,avatar} from './ui.js?v=20261206-7';
import {titleFor} from './scoring.js?v=20261206-7';
export const CLOSING='聖誕節最大的奧祕，不只是童女如何生下一個嬰孩，而是創造宇宙的主，如何真實地成為祂所創造的人。';
export function renderLeaderboard(node,rows,{uid,page=0,pageSize=100000}={}) {
  clear(node);rows=Array.isArray(rows)?rows:Object.values(rows || {});
  const mine=rows.find(r=>r.uid===uid);
  if(mine){const personal=el('div','personal-score');personal.append(el('span','eyebrow',`你的成績 • 第 ${mine.rank} 名`),el('strong','score-number',`${mine.finalScore}`),el('p','',`${mine.rawScore} / ${mine.maxScore ?? 90} 分 • 答對 ${mine.correctCount} 題`),el('h3','',titleFor(mine.finalScore)),el('small','muted','趣味稱號，不代表實際神學資格。'));node.append(personal);}
  const podium=el('div','podium');rows.filter(r=>r.rank<=3).slice(0,6).forEach(r=>{const card=el('div',`podium-card rank-${r.rank}`);card.append(el('span','medal',r.rank===1?'♛':r.rank===2?'✦':'✧'),avatar(r),el('strong','',r.displayName),el('span','',`第 ${r.rank} 名　${r.finalScore} 分`),el('small','',`答對 ${r.correctCount} 題`));podium.append(card);});node.append(podium);
  const list=el('ol','ranking');rows.slice(page*pageSize,(page+1)*pageSize).forEach(r=>{const row=el('li',r.uid===uid?'mine':'');row.append(el('span','rank',String(r.rank)),avatar(r),el('span','name',r.displayName),el('strong','',`${r.finalScore} 分`),el('small','',`${r.correctCount} 題 / ${r.rawScore} 原始分`));list.append(row);});node.append(list);
}
