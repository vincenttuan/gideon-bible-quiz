export function requiresReconnect(publicState,acknowledgedVersion=0){
  const version=publicState?.rejoinVersion || 0;
  return version>0 && acknowledgedVersion!==version;
}
export function disconnectPlayers(game){
  if(!game?.public)throw new Error('遊戲不存在或已清除。');
  game.public.rejoinVersion=(game.public.rejoinVersion || 0)+1;
  return game;
}
