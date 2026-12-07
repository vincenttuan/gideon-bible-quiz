import {requiresReconnect} from './session-control.js?v=20261207-16b';

// One record per browser tab/connection: closing one tab must not remove another.
export function trackPresence({db,s,path,version,onError=()=>{}}){
  let stopped=false,epoch=0;
  const records=new Set();
  const remove=record=>s.remove(record).catch(()=>{});
  const unsubscribe=s.onValue(s.ref(db,'.info/connected'),snapshot=>{
    const attempt=++epoch;
    if(!snapshot.val()||stopped)return;
    const record=s.push(s.ref(db,path));records.add(record);
    (async()=>{
      // Register server cleanup before announcing this connection.
      await s.onDisconnect(record).remove();
      if(stopped||attempt!==epoch){await remove(record);return;}
      await s.set(record,version);
      if(stopped||attempt!==epoch)await remove(record);
    })().catch(error=>{if(!stopped&&attempt===epoch)onError(error);});
  },onError);
  return()=>{if(stopped)return;stopped=true;++epoch;unsubscribe();for(const record of records)remove(record);};
}

export function onlinePlayers(game){
  if(!game?.public)return {};
  const version=game?.public?.rejoinVersion || 0;
  return Object.fromEntries(Object.entries(game?.players || {}).filter(([uid])=>
    !requiresReconnect(game.public,game.rejoinAcknowledgements?.[uid]) &&
    Object.values(game.presence?.[uid] || {}).some(value=>value===version)
  ));
}
