export function requiresReconnect(publicState,acknowledgedVersion=0){
  const version=publicState?.rejoinVersion || 0;
  return version>0 && acknowledgedVersion!==version;
}
export function disconnectPlayers(game){
  if(!game?.public)throw new Error('遊戲不存在或已清除。');
  game.public.rejoinVersion=(game.public.rejoinVersion || 0)+1;
  return game;
}

// Reset the same game so direct links and existing subscriptions stay attached.
export function resetGame(game,timestamp){
  if(!game?.public)throw new Error('遊戲不存在或已清除。');
  const p=game.public,version=p.rejoinVersion || 0,players=game.players || {};
  return {
    ...(game.archives?{archives:game.archives}:{}),
    ...(game.deletedArchiveRuns?{deletedArchiveRuns:game.deletedArchiveRuns}:{}),
    public:{title:p.title,status:'WAITING',currentQuestionIndex:-1,totalQuestions:p.totalQuestions,
      autoCloseEnabled:p.autoCloseEnabled!==false,tvQrVisible:false,createdAt:p.createdAt ?? timestamp,
      resetAt:timestamp,resetVersion:(p.resetVersion || 0)+1,rejoinVersion:version,resetRejoinVersion:version,
      statistics:{answered:0,total:Object.keys(players).length}},
    players,presence:game.presence || {},
    rejoinAcknowledgements:version?Object.fromEntries(Object.keys(players).map(uid=>[uid,version])):{}
  };
}
