import {initFirebase} from './firebase-init.js?v=20261209-20';
import {validateBank,transition} from './scoring.js?v=20261209-20';
import {disconnectPlayers,resetGame} from './session-control.js?v=20261209-20';
import {trackPresence,onlinePlayers} from './presence.js?v=20261209-20';
import {syncRound,deadline} from './round-control.js?v=20261209-20';
export function validGameId(id) { if(!/^[a-zA-Z0-9_-]{8,80}$/.test(id || ''))throw new Error('請掃描主持人的 QR Code，或輸入完整遊戲連結。');return id; }
export async function service(role='player') {
  return createGameService(await initFirebase(role));
}
export function createGameService({auth,db,dbSdk:s}) {
  let timeOffset=0;
  const ref=path=>s.ref(db,path);
  const gamePath=id=>`games/${validGameId(id)}`;
  return {
    uid:()=>auth.currentUser?.uid,
    now:()=>Date.now()+timeOffset,
    watchClock(){return this.watch('.info/serverTimeOffset',offset=>{timeOffset=offset || 0;});},
    watch(path,callback,onError){return s.onValue(ref(path),snapshot=>callback(snapshot.val()),onError);},
    watchPublic(id,cb,err){return this.watch(`${gamePath(id)}/public`,cb,err);},
    watchPlayers(id,cb,err){return this.watch(`${gamePath(id)}/players`,cb,err);},
    watchOnlinePlayers(id,cb,err){
      const game={},ready=new Set();
      const stops=['public','players','presence','rejoinAcknowledgements'].map(key=>this.watch(`${gamePath(id)}/${key}`,value=>{
        game[key]=value;ready.add(key);if(ready.size===4)cb(onlinePlayers(game));
      },err));
      return()=>stops.forEach(stop=>stop());
    },
    watchHost(id,cb,err){return this.watch(gamePath(id),cb,err);},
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
      if(replaceId){changes[gamePath(replaceId)]=null;changes[`privateQuestionBanks/${replaceId}`]=null;}
      if(publish)changes.activeGameId=id;
      await s.update(s.ref(db),changes);return id;
    },
    async bank(id){const bank=(await s.get(ref(`privateQuestionBanks/${validGameId(id)}/questions`))).val();return bank?validateBank(bank):null;},
    async join(id,profile){
      const path=`${gamePath(id)}/players/${auth.currentUser.uid}`;
      const existing=await s.get(ref(path));if(existing.exists())return {resumed:true};
      const status=(await s.get(ref(`${gamePath(id)}/public/status`))).val();
      if(status!=='WAITING')throw new Error(status?'本場已開始，找不到這個瀏覽器的參賽紀錄。請用原本的 LINE／瀏覽器開啟，勿切換無痕模式。':'主持人正在準備下一場，請稍後重新連線。');
      try{await s.set(ref(path),{displayName:String(profile.displayName).slice(0,80),pictureUrl:profile.pictureUrl || '',joinedAt:s.serverTimestamp()});}
      catch(error){
        // A second tab may have joined with the same persisted identity meanwhile.
        if((await s.get(ref(path))).exists())return {resumed:true};
        throw error;
      }
      return {resumed:false};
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
      const result=await s.runTransaction(ref(gamePath(id)),game=>game?.public?resetGame(game,s.serverTimestamp()):undefined,{applyLocally:false});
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
    async act(id,questions,action){
      // Freeze open answers first so serverTimestamp resolves before calculating
      // unanswered durations. A failed second transaction is safely retryable.
      if(action==='end'){
        await s.runTransaction(ref(gamePath(id)),game=>{
          if(!game?.public || game.public.status!=='QUESTION_OPEN')return;
          syncRound(game,s.serverTimestamp(),this.now());
          return game.public.status==='QUESTION_OPEN'?transition(game,questions,'close',s.serverTimestamp()):game;
        },{applyLocally:false});
      }
      // 整場交易：答案、狀態與分數同一快照，衝突時重算；禁止盲目累加。
      let error;
      const result=await s.runTransaction(ref(gamePath(id)),game=>{
        if(!game)return;
        try{const limit=deadline(game.public);return transition(game,questions,action,action==='close' && limit!==null && this.now()>=limit?limit:s.serverTimestamp());}
        catch(e){error=e;return;}
      },{applyLocally:false});
      if(!result.committed)throw error || new Error('遊戲狀態已改變，請稍候再試。');
    },
    async syncCounts(id){
      await s.runTransaction(ref(gamePath(id)),game=>{
        if(!game)return;
        if(syncRound(game,s.serverTimestamp(),this.now()))return game;
      },{applyLocally:false});
    },
    async remove(id){const paths={};paths[gamePath(id)]=null;paths[`privateQuestionBanks/${id}`]=null;if(await this.activeGameId()===id)paths.activeGameId=null;await s.update(s.ref(db),paths);}
  };
}
