// Draft choices are local convenience only. A server answer always takes priority.
export function playerDraft(storage,uid){
  const key='gideon-answer-draft:'+uid;
  return {
    read(gameId,questionId){try{const draft=JSON.parse(storage.getItem(key));return draft?.gameId===gameId && draft.questionId===questionId && ['A','B','C','D'].includes(draft.option)?draft.option:null;}catch{return null;}},
    save(gameId,questionId,option){try{storage.setItem(key,JSON.stringify({gameId,questionId,option}));}catch{}},
    clear(){try{storage.removeItem(key);}catch{}}
  };
}
