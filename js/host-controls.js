// Capture the screen the host acted on, not the state arriving after the click.
export function commandIdentity(p){
  return {status:p?.status,index:p?.currentQuestionIndex,questionId:p?.currentQuestion?.id || null,resetVersion:p?.resetVersion || 0};
}
export function assertHostCommand(game,expected,action){
  if(!expected?.status)return; // Compatibility with older round-only callers.
  const actual=commandIdentity(game?.public);
  const same=actual.index===expected.index && actual.questionId===expected.questionId && actual.resetVersion===expected.resetVersion;
  const allowed=action==='close-reveal'?['QUESTION_OPEN','QUESTION_CLOSED','ANSWER_REVEALED']:
    action==='end'&&expected.status==='QUESTION_OPEN'?['QUESTION_OPEN','QUESTION_CLOSED']:[expected.status];
  if(!same || !allowed.includes(actual.status))throw new Error('後台已更新題目或重設場次，請依目前畫面重新操作。');
}
export function pastorControls(p){
  const total=p?.totalQuestions || 0,index=p?.currentQuestionIndex ?? -1,status=p?.status;
  const current=Math.max(0,index+1),remaining=Math.max(0,total-current);
  return {current,total,remaining,
    open:!!total && ['WAITING','ANSWER_REVEALED'].includes(status) && current<total,
    reveal:['QUESTION_OPEN','QUESTION_CLOSED'].includes(status),
    finish:status==='ANSWER_REVEALED' && current===total && total>0,
    openLabel:index<0?'遊戲開始':'下一題',
    status:({WAITING:'準備好了，可以開始',QUESTION_OPEN:'玩家正在作答',QUESTION_CLOSED:'已停止作答，請公布答案',ANSWER_REVEALED:'答案已公布',FINISHED:'總成績已公布，謝謝參與！'})[status] || '請等候後台準備題庫',
    openHint:!p?'後台準備後才能開始':status==='FINISHED'?'本場已結束':current>=total?'已出完全部題目':status==='WAITING'?'立即發送第一題':status==='ANSWER_REVEALED'?`發送第 ${current+1} 題`:'公布答案後才能按',
    revealHint:['QUESTION_OPEN','QUESTION_CLOSED'].includes(status)?'停止作答，公布答案與得分':status==='ANSWER_REVEALED'?'本題答案已公布':'出題後才能按',
    finishHint:status==='FINISHED'?'請看電視上的頒獎結果':status==='ANSWER_REVEALED'&&current===total?'全部完成，準備頒獎':'最後一題揭曉後開放'};
}
