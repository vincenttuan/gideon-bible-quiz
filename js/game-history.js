import {transition} from './scoring.js?v=20261217-51';

export const archiveReasons={finish:'完成頒獎',end:'提前結束',reset:'Reset 重玩',replace:'更換題庫',close:'封存並關閉'};
export const runKey=game=>`run-${game.public.resetVersion || 0}`;
// Called inside the game transaction: a failed archive also aborts the reset.
export function archiveGame(game,questions,reason,now){
  if(!game?.public)throw new Error('找不到要封存的場次。');
  const key=runKey(game);
  if(game.archives?.[key] || game.deletedArchiveRuns?.[key])return game;
  const {archives,deletedArchiveRuns,...current}=game;
  const copy=structuredClone(current);
  if(copy.public.status!=='FINISHED')transition(copy,questions,'end',now);
  game.archives??={};
  game.archives[key]={schemaVersion:1,runNumber:(game.public.resetVersion || 0)+1,
    title:game.public.title,reason,archivedAt:now,
    startedAt:game.public.resetAt ?? game.public.createdAt ?? now,
    playerCount:Object.keys(game.players || {}).length,
    public:copy.public,questions:structuredClone(questions),players:copy.players || {},
    answers:copy.answers || {},openedTimes:copy.openedTimes || {},closedTimes:copy.closedTimes || {}};
  return game;
}
export function historyEntries(games={}){
  return Object.entries(games || {}).flatMap(([gameId,game])=>Object.entries(game.archives || {}).map(([key,a])=>({...a,gameId,key})))
    .sort((a,b)=>b.archivedAt-a.archivedAt || b.runNumber-a.runNumber);
}
