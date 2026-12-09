// Subscribe before joining: a rejected late entry must still receive Reset.
export function watchJoinableGame({api,id,profile,onState,onJoined,onError,onJoining=()=>{}}){
  let latest=null,stopped=false,joined=false,inFlight=null,lastAttempt=null;
  const key=()=>latest?`${latest.status}:${latest.resetVersion || 0}:${latest.rejoinVersion || 0}`:null;
  function retry(force=true){
    if(stopped||joined||!latest)return Promise.resolve();
    if(inFlight)return inFlight;
    const attempted=key();
    if(!force&&attempted===lastAttempt)return Promise.resolve();
    lastAttempt=attempted;
    // Defer work so even a synchronous subscription callback cannot start two joins.
    inFlight=Promise.resolve().then(async()=>{
      if(stopped)return;
      onJoining(true);
      try{
        const result=await api.join(id,profile);
        if(stopped)return;
        let version=result?.spectator?0:await api.connectionVersion(id);
        if(stopped)return;
        // Reset admits everyone, including a second tab racing a new entry. A later kick still blocks.
        const newEntryVersion=result?.entryVersion;
        const resetAllowsEntry=latest?.status==='WAITING' && latest.resetVersion>0 && latest.rejoinVersion===latest.resetRejoinVersion;
        if(!result?.spectator && latest.rejoinVersion>0 && ((!result?.resumed && newEntryVersion===latest.rejoinVersion) || resetAllowsEntry) && version!==latest.rejoinVersion){
          const target=latest.rejoinVersion;
          await api.reconnect(id,target);
          if(stopped)return;
          version=target;
        }
        joined=!result?.spectator;onJoined(result,version,latest);
      }catch(error){if(!stopped)onError(error);}
      finally{
        inFlight=null;
        if(!stopped){
          onJoining(false);
          // Reset may arrive while the old join request is still failing.
          if(!joined&&latest?.status==='WAITING'&&key()!==attempted)void retry(false);
        }
      }
    });
    return inFlight;
  }
  const unsubscribe=api.watchPublic(id,p=>{
    if(stopped)return;
    latest=p;onState(p);
    if(p&&!joined&&(lastAttempt===null||p.status==='WAITING'))void retry(false);
  },error=>{if(!stopped)onError(error);});
  return {retry,stop(){stopped=true;unsubscribe();},isJoined:()=>joined};
}
