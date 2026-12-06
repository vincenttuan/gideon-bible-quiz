import {initFirebase} from './firebase-init.js?v=20261206-10';
import {validateBank,transition} from './scoring.js?v=20261206-10';
export function validGameId(id) { if(!/^[a-zA-Z0-9_-]{8,80}$/.test(id || ''))throw new Error('請掃描主持人的 QR Code，或輸入完整遊戲連結。');return id; }
export async function service(role='player') {
  return createGameService(await initFirebase(role));
}
export function createGameService({auth,db,dbSdk:s}) {
  const ref=path=>s.ref(db,path);
  const gamePath=id=>`games/${validGameId(id)}`;
  return {
    uid:()=>auth.currentUser?.uid,
    watch(path,callback,onError){return s.onValue(ref(path),snapshot=>callback(snapshot.val()),onError);},
    watchPublic(id,cb,err){return this.watch(`${gamePath(id)}/public`,cb,err);},
    watchPlayers(id,cb,err){return this.watch(`${gamePath(id)}/players`,cb,err);},
    watchHost(id,cb,err){return this.watch(gamePath(id),cb,err);},
    watchOwn(id,questionId,cb,err){return this.watch(`${gamePath(id)}/answers/${questionId}/${auth.currentUser.uid}`,cb,err);},
    connected(cb){return this.watch('.info/connected',cb);},
    watchActive(cb,err){return this.watch('activeGameId',cb,err);},
    async activeGameId(){return (await s.get(ref('activeGameId'))).val();},
    async create(title,bank,{replaceId,publish=true}={}){
      bank=validateBank(bank);
      const id=crypto.randomUUID();
      const changes={};
      changes[`privateQuestionBanks/${id}/questions`]=bank;
      changes[`games/${id}`]={public:{title:title.trim().slice(0,100) || '聖誕節聖經智慧挑戰賽',status:'WAITING',currentQuestionIndex:-1,totalQuestions:bank.length,statistics:{answered:0,total:0},createdAt:s.serverTimestamp()}};
      if(replaceId){changes[gamePath(replaceId)]=null;changes[`privateQuestionBanks/${replaceId}`]=null;}
      if(publish)changes.activeGameId=id;
      await s.update(s.ref(db),changes);return id;
    },
    async bank(id){const bank=(await s.get(ref(`privateQuestionBanks/${validGameId(id)}/questions`))).val();return bank?validateBank(bank):null;},
    async join(id,profile){
      const path=`${gamePath(id)}/players/${auth.currentUser.uid}`;
      const existing=await s.get(ref(path));if(existing.exists())return;
      await s.set(ref(path),{displayName:String(profile.displayName).slice(0,80),pictureUrl:profile.pictureUrl || '',joinedAt:s.serverTimestamp()});
    },
    async answer(id,questionId,option){
      // 規則驗證一次提交、目前題號、開放狀態；時間由伺服器填入。
      await s.set(ref(`${gamePath(id)}/answers/${questionId}/${auth.currentUser.uid}`),{selectedOption:option,submittedAt:s.serverTimestamp()});
    },
    async act(id,questions,action){
      // 整場交易：答案、狀態與分數同一快照，衝突時重算；禁止盲目累加。
      let error;
      const result=await s.runTransaction(ref(gamePath(id)),game=>{
        if(!game)return;
        try{return transition(game,questions,action,s.serverTimestamp());}
        catch(e){error=e;return;}
      },{applyLocally:false});
      if(!result.committed)throw error || new Error('遊戲狀態已改變，請稍候再試。');
    },
    async syncCounts(id){
      await s.runTransaction(ref(gamePath(id)),game=>{
        if(!game)return;
        const p=game.public, total=Object.keys(game.players || {}).length, answered=Object.keys(game.answers?.[p.currentQuestion?.id] || {}).length;
        if(p.statistics?.total===total && p.statistics?.answered===answered)return;
        p.statistics={...p.statistics,total,answered};return game;
      },{applyLocally:false});
    },
    async remove(id){const paths={};paths[gamePath(id)]=null;paths[`privateQuestionBanks/${id}`]=null;if(await this.activeGameId()===id)paths.activeGameId=null;await s.update(s.ref(db),paths);}
  };
}
