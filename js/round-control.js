export const REVIEW_MS=5000;
export function deadline(p){return p?.autoCloseEnabled!==false && Number.isFinite(p?.autoCloseStartedAt)?p.autoCloseStartedAt+REVIEW_MS:null;}
export function canAnswer(p,now){return p?.status==='QUESTION_OPEN' && (deadline(p)===null || now<deadline(p));}
export function countdownText(p,now){
  if(p?.status!=='QUESTION_OPEN'||deadline(p)===null)return '';
  const seconds=Math.max(0,Math.ceil((deadline(p)-now)/1000));
  return seconds?`全員已作答，${seconds} 秒後停止，可再確認答案`:'作答已截止，等待主持人公布答案';
}
// The opening roster is fixed: a player leaving must not shrink the quorum.
export function syncRound(game,timestamp,now){
  if(!game?.public)return false;
  const p=game.public,answers=game.answers?.[p.currentQuestion?.id] || {};
  const total=Object.keys(game.players || {}).length,answered=Object.keys(answers).length;
  let changed=p.statistics?.total!==total || p.statistics?.answered!==answered;
  if(changed)p.statistics={...p.statistics,total,answered};
  if(p.status!=='QUESTION_OPEN'||p.autoCloseEnabled===false)return changed;
  if(deadline(p)!==null){
    if(now>=deadline(p)){p.status='QUESTION_CLOSED';p.closedAt=deadline(p);game.closedTimes??={};game.closedTimes[p.currentQuestion.id]=p.closedAt;changed=true;}
    return changed;
  }
  const expected=Object.keys(game.roundParticipants || {});
  if(expected.length && expected.every(uid=>answers[uid])){p.autoCloseStartedAt=timestamp;changed=true;}
  return changed;
}
