import {assertSameRound} from './round-identity.js?v=20261210-32';
import {assertHostCommand} from './host-controls.js?v=20261210-32';
import {initFirebase} from './firebase-init.js?v=20261210-32';
import {validateBank,transition} from './scoring.js?v=20261217-51';
import {disconnectPlayers,resetGame} from './session-control.js?v=20261216-49';
import {archiveGame,historyEntries,runKey} from './game-history.js?v=20261217-51';
import {trackPresence} from './presence.js?v=20261210-32';
import {syncRound,deadline,needsRoundSync} from './round-control.js?v=20261217-51';
import {createOnlineIndex} from './data-index.js?v=20261217-51';
export function validGameId(id) { if(!/^[a-zA-Z0-9_-]{8,80}$/.test(id || ''))throw new Error('請掃描主持人的 QR Code，或輸入完整遊戲連結。');return id; }
export async function service(role='player') {
  return createGameService(await initFirebase(role));
}
export function createGameService({auth,db,dbSdk:s}) {
  let timeOffset=0;
  const ref=path=>s.ref(db,path);
  const gamePath=id=>`games/${validGameId(id)}`;
  const syncing=new Map();
  function watchPresenceIndex(id,callback,onError,countOnly){
    const index=createOnlineIndex(),ready=new Set(),stops=[];let queued=false,stopped=false,lastCount;
    const publish=()=>{
      if(stopped||queued||ready.size!==4)return;queued=true;
      queueMicrotask(()=>{queued=false;if(stopped)return;
        if(countOnly){if(lastCount===index.count)return;lastCount=index.count;callback(lastCount);}
        else callback(index.roster());
      });
    };
    stops.push(s.onValue(ref(`${gamePath(id)}/public/rejoinVersion`),snap=>{const changed=index.setVersion(snap.val());const initial=!ready.has('version');ready.add('version');if(changed||initial)publish();},onError));
    for(const kind of ['players','presence','rejoinAcknowledgements']){
      const target=ref(`${gamePath(id)}/${kind}`);
      const update=snap=>{if(index.update(kind,snap.key,snap.val()))publish();};
      stops.push(s.onChildAdded(target,update,onError),s.onChildChanged(target,update,onError),s.onChildRemoved(target,snap=>{if(index.update(kind,snap.key,null))publish();},onError));
      stops.push(s.onValue(target,()=>{ready.add(kind);publish();},onError,{onlyOnce:true}));
    }
    return()=>{stopped=true;for(const stop of stops)stop();};
  }
  async function loadedTransaction(path,update){
    const target=ref(path);let stop;
    try{
      await new Promise((resolve,reject)=>{stop=s.onValue(target,()=>resolve(),reject);});
      return await s.runTransaction(target,update,{applyLocally:false});
    }finally{stop?.();}
  }
  return {
    uid:()=>auth.currentUser?.uid,
    now:()=>Date.now()+timeOffset,
    watchClock(){return this.watch('.info/serverTimeOffset',offset=>{timeOffset=offset || 0;});},
    watch(path,callback,onError){return s.onValue(ref(path),snapshot=>callback(snapshot.val()),onError);},
    watchPublic(id,cb,err){return this.watch(`${gamePath(id)}/public`,cb,err);},
    watchPlayers(id,cb,err){return this.watch(`${gamePath(id)}/players`,cb,err);},
    watchOnlinePlayers(id,cb,err){return watchPresenceIndex(id,cb,err,false);},
    watchOnlineCount(id,cb,err){return watchPresenceIndex(id,cb,err,true);},
    watchHost(id,cb,err){
      // Keep the transaction cache warm, but don't deserialize past archives on
      // every live answer. History is read explicitly through listHistory().
      return s.onValue(ref(gamePath(id)),snapshot=>{
        const game={};
        for(const key of ['public','players','answers','openedTimes','closedTimes','presence','rejoinAcknowledgements','roundParticipants']){
          const value=snapshot.child(key).val();if(value!==null)game[key]=value;
        }
        cb(game.public?game:null);
      },err);
    },
    watchOwn(id,questionId,cb,err){return this.watch(`${gamePath(id)}/answers/${questionId}/${auth.currentUser.uid}`,cb,err);},
    connected(cb){return this.watch('.info/connected',cb);},
    presence(id,version,onError){return trackPresence({db,s,path:`${gamePath(id)}/presence/${auth.currentUser.uid}`,version,onError});},
    watchActive(cb,err){return this.watch('activeGameId',cb,err);},
    async activeGameId(){return (await s.get(ref('activeGameId'))).val();},
    async create(title,bank,{replaceId,publish=true}={}){
      bank=validateBank(bank);
      const id=crypto.randomUUID();
      const changes={};
      changes[`privateQuestionBanks/${id}/questions`]=bank;
      changes[`games/${id}`]={public:{title:title.trim().slice(0,100) || '聖誕節聖經智慧挑戰賽',status:'WAITING',autoCloseEnabled:true,tvQrVisible:false,currentQuestionIndex:-1,totalQuestions:bank.length,statistics:{answered:0,total:0},createdAt:s.serverTimestamp()}};
      if(replaceId)await this.archive(replaceId,'replace');
      if(publish)changes.activeGameId=id;
      await s.update(s.ref(db),changes);return id;
    },
    async bank(id){const bank=(await s.get(ref(`privateQuestionBanks/${validGameId(id)}/questions`))).val();return bank?validateBank(bank):null;},
    async join(id,profile){
      const path=`${gamePath(id)}/players/${auth.currentUser.uid}`;
      const existing=await s.get(ref(path));
      const resumed=snapshot=>({resumed:true,...(Number.isFinite(snapshot.val()?.joinedAt)?{joinedAt:snapshot.val().joinedAt}:{})});
      if(existing.exists())return resumed(existing);
      const p=(await s.get(ref(`${gamePath(id)}/public`))).val();
      if(p?.status==='FINISHED')return {spectator:true};
      if(!['WAITING','QUESTION_OPEN','QUESTION_CLOSED','ANSWER_REVEALED'].includes(p?.status))throw Object.assign(new Error('等待主持人開場後自動加入。'),{code:'game/join-closed'});
      try{await s.set(ref(path),{displayName:String(profile.displayName).slice(0,80),pictureUrl:profile.pictureUrl || '',joinedAt:s.serverTimestamp()});}
      catch(error){
        const other=await s.get(ref(path));if(other.exists())return resumed(other);
        if((await s.get(ref(`${gamePath(id)}/public/status`))).val()==='FINISHED')return {spectator:true};
        throw error;
      }
      const player=(await s.get(ref(path))).val();
      return {resumed:false,joinedAt:player.joinedAt,entryVersion:p.rejoinVersion || 0};
    },
    async setTvQrVisible(id,visible){
      if(typeof visible!=='boolean')throw new Error('QR Code 顯示設定不正確。');
      const result=await s.runTransaction(ref(gamePath(id)),game=>{
        if(!game?.public)return;
        game.public.tvQrVisible=visible;return game;
      },{applyLocally:false});
      if(!result.committed)throw new Error('遊戲不存在或已清除，請重新開場。');
    },
    async disconnectAll(id){
      const result=await s.runTransaction(ref(gamePath(id)),game=>game?.public?disconnectPlayers(game):undefined,{applyLocally:false});
      if(!result.committed)throw new Error('遊戲不存在或已清除。');
    },
    async reset(id){
      const questions=await this.bank(id);
      if(!questions)throw new Error('題庫無法讀取，未清除本場資料。');
      const result=await loadedTransaction(gamePath(id),game=>game?.public?resetGame(archiveGame(game,questions,'reset',this.now()),s.serverTimestamp()):undefined);
      if(!result.committed)throw new Error('遊戲不存在或已清除。');
    },
    async connectionVersion(id){return (await s.get(ref(`${gamePath(id)}/rejoinAcknowledgements/${auth.currentUser.uid}`))).val() || 0;},
    async reconnect(id,version){
      if(!Number.isInteger(version)||version<1)throw new Error('重新連線狀態已改變，請重新整理。');
      await s.set(ref(`${gamePath(id)}/rejoinAcknowledgements/${auth.currentUser.uid}`),version);
    },
    async answer(id,questionId,option,resetVersion=0){
      if(!['A','B','C','D'].includes(option))throw new Error('請選擇 A、B、C 或 D。');
      const result=await s.runTransaction(ref(`${gamePath(id)}/answers/${questionId}/${auth.currentUser.uid}`),answer=>{
        if(answer?.selectedOption===option)return;
        return {selectedOption:option,submittedAt:s.serverTimestamp(),...(resetVersion?{resetVersion}:{})};
      },{applyLocally:false});
      return {changed:result.committed,answer:result.snapshot.val()};
    },
    async setAutoClose(id,enabled){
      if(typeof enabled!=='boolean')throw new Error('自動停止設定不正確。');
      await s.runTransaction(ref(gamePath(id)),game=>{if(!game?.public)return;game.public.autoCloseEnabled=enabled;if(!enabled)game.public.autoCloseStartedAt=null;return game;},{applyLocally:false});
    },
    async act(id,questions,action,expected){
      const combined=action==='close-reveal';
      const guarded=!!expected?.status;
      // .info is a local SDK virtual path; get() would query an invalid server path.
      if(guarded && !await new Promise((resolve,reject)=>s.onValue(ref('.info/connected'),snap=>resolve(snap.val()===true),reject,{onlyOnce:true})))throw new Error('連線中斷，請等候重新連線再操作。');
      const request=guarded?{expiresAt:this.now()+10000}:null;
      const guard=game=>{
        if(request && this.now()>request.expiresAt)throw new Error('操作已逾時，請確認目前題目後再按一次。');
        assertHostCommand(game,expected,action);
        if(combined)assertSameRound(game,expected);
      };
      const stamp=game=>{if(request)game.controlRequest={...request,id:crypto.randomUUID()};return game;};
      // Freeze open answers first so serverTimestamp resolves before calculating
      // unanswered durations. A failed second transaction is safely retryable.
      if(action==='end'||combined){
        await s.runTransaction(ref(gamePath(id)),game=>{
          if(!game?.public)return;
          guard(game);
          if(game.public.status!=='QUESTION_OPEN')return;
          syncRound(game,s.serverTimestamp(),this.now());
          return stamp(game.public.status==='QUESTION_OPEN'?transition(game,questions,'close',s.serverTimestamp()):game);
        },{applyLocally:false});
      }
      // 整場交易：答案、狀態與分數同一快照，衝突時重算；禁止盲目累加。
      let error;
      const result=await s.runTransaction(ref(gamePath(id)),game=>{
        if(!game)return;
        try{guard(game);const limit=deadline(game.public);const next=stamp(transition(game,questions,combined?'reveal':action,action==='close' && limit!==null && this.now()>=limit?limit:s.serverTimestamp()));if(next.public.status==='FINISHED')archiveGame(next,questions,action==='finish'?'finish':'end',this.now());return next;}
        catch(e){error=e;return;}
      },{applyLocally:false});
      if(!result.committed)throw error || new Error('遊戲狀態已改變，請稍候再試。');
    },
    async syncCounts(id,snapshot){
      if(snapshot && !needsRoundSync(snapshot,this.now()))return;
      if(syncing.has(id))return syncing.get(id);
      const pending=s.runTransaction(ref(gamePath(id)),game=>{
        if(!game)return;
        if(syncRound(game,s.serverTimestamp(),this.now()))return game;
      },{applyLocally:false});
      syncing.set(id,pending);try{await pending;}finally{if(syncing.get(id)===pending)syncing.delete(id);}
    },
    async archive(id,reason='close'){
      const questions=await this.bank(id);
      if(!questions)throw new Error('題庫無法讀取，未清除本場資料。');
      const result=await loadedTransaction(gamePath(id),game=>{
        if(!game?.public)return;
        archiveGame(game,questions,reason,this.now());
        if(game.public.status!=='FINISHED')transition(game,questions,'end',this.now());
        return game;
      });
      if(!result.committed)throw new Error('封存失敗，請確認連線後再試。');
    },
    async listHistory(){return historyEntries((await s.get(ref('games'))).val());},
    async deleteHistory(id,key){
      if(!/^run-\d+$/.test(key))throw new Error('歷史場次編號不正確。');
      const active=await this.activeGameId();
      await loadedTransaction(gamePath(id),game=>{
        if(!game?.archives?.[key])return;
        delete game.archives[key];game.deletedArchiveRuns??={};game.deletedArchiveRuns[key]=true;
        if(active!==id && runKey(game)===key){
          for(const field of ['players','answers','scores','presence','openedTimes','closedTimes','roundParticipants','rejoinAcknowledgements'])delete game[field];
          game.public={title:game.public.title,status:'FINISHED',resetVersion:game.public.resetVersion || 0};
        }
        game.historyDeleteAt=s.serverTimestamp();return game;
      });
      // Removing an inactive game's final archive also removes its duplicate live data.
      if(active!==id){
        const result=await loadedTransaction(gamePath(id),game=>game && !Object.keys(game.archives || {}).length?null:undefined);
        if(result.committed)await s.remove(ref(`privateQuestionBanks/${id}`));
      }
    },
    async remove(id){await this.archive(id,'close');await loadedTransaction('activeGameId',active=>active===id?null:undefined);}
  };
}
