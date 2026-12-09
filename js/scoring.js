import {deadline} from './round-control.js?v=20261209-24';
import {onlinePlayers} from './presence.js?v=20261209-24';
export const OPTIONS = ['A', 'B', 'C', 'D'];
export const GameStatus = Object.freeze({WAITING:'WAITING',QUESTION_OPEN:'QUESTION_OPEN',QUESTION_CLOSED:'QUESTION_CLOSED',ANSWER_REVEALED:'ANSWER_REVEALED',FINISHED:'FINISHED'});
// Difficulty, not question position/count or legacy JSON points, determines base points.
export function basePoints(difficulty) {
  const name=String(difficulty || '').trim();
  if (/高級|高阶|高階|高難|高难|困難|困难|專家|专家|牧師|牧师|博士|終極|终极|決戰|决战|誇張|夸张|超級|超级/i.test(name) || /^(hard|advanced|expert)$/i.test(name)) return 3;
  if (/進階|进阶|中等|中級|中级/i.test(name) || /^(medium|intermediate)$/i.test(name)) return 2;
  if (/基本|基礎|基础|初級|初级|簡單|简单|入門|入门|暖身/i.test(name) || /^(easy|basic|beginner)$/i.test(name)) return 1;
  throw new Error(`無法辨識難度「${name}」，請填基本、進階或高級（也支援簡單、中等、高難及牧師／博士／終極等級）。`);
}
export function bankMaxScore(questions) { return questions.reduce((sum,q)=>sum+basePoints(q.difficulty),0); }
export function validateBank(input) {
  if (!Array.isArray(input) || !input.length) throw new Error('請匯入至少 1 題的 JSON 題庫。');
  const seen = new Set();
  const result = input.map((q, i) => {
    if (!q || !/^[a-zA-Z0-9_-]{1,40}$/.test(q.id) || seen.has(q.id)) throw new Error(`第 ${i+1} 題 ID 不正確或重複。`);
    seen.add(q.id);
    for (const key of ['difficulty','question','scripture','explanation','trap']) if (typeof q[key] !== 'string' || !q[key].trim() || q[key].length > 15000) throw new Error(`第 ${i+1} 題缺少有效的 ${key}。`);
    if (!OPTIONS.includes(q.correctAnswer) || !q.options || OPTIONS.some(k => typeof q.options[k] !== 'string' || !q.options[k].trim() || q.options[k].length > 5000)) throw new Error(`第 ${i+1} 題選項或答案錯誤。`);
    let points;try{points=basePoints(q.difficulty);}catch(e){throw new Error(`第 ${i+1} 題：${e.message}`);}
    return {id:q.id,title:String(q.title || ''),difficulty:q.difficulty,points,question:q.question,options:Object.fromEntries(OPTIONS.map(k=>[k,q.options[k]])),correctAnswer:q.correctAnswer,scripture:q.scripture,explanation:q.explanation,trap:q.trap,reflection:typeof q.reflection === 'string' ? q.reflection : ''};
  });
  return result;
}
export function publicQuestion(q) { return {id:q.id,difficulty:q.difficulty,points:basePoints(q.difficulty),question:q.question,options:q.options}; }
// Only accepted, timestamped answers from joined players compete for the three awards.
// Equal server milliseconds use UID code-point order; object/insertion order is irrelevant.
export function questionScores(players, answers, question) {
  const correct=Object.keys(players || {}).filter(uid=>answers?.[uid]?.selectedOption===question.correctAnswer);
  const ordered=correct.filter(uid=>Number.isFinite(answers[uid].submittedAt) && answers[uid].submittedAt>=0)
    .sort((a,b)=>answers[a].submittedAt-answers[b].submittedAt || (a<b?-1:a>b?1:0));
  const positions=new Map(ordered.map((uid,i)=>[uid,i+1]));
  return Object.fromEntries(Object.keys(players || {}).map(uid=>{
    const isCorrect=answers?.[uid]?.selectedOption===question.correctAnswer;
    const correctOrder=positions.get(uid) || 0, speedBonus=correctOrder>0 && correctOrder<=3?4-correctOrder:0;
    const baseScore=isCorrect?basePoints(question.difficulty):0;
    return [uid,{baseScore,speedBonus,totalScore:baseScore+speedBonus,correctOrder}];
  }));
}
export function compareScores(a,b) {
  return b.totalScore-a.totalScore || (a.totalAnswerTime ?? Infinity)-(b.totalAnswerTime ?? Infinity) || 0;
}
export function rankScores(players, answers, questions, openedTimes, throughIndex, maxScore=bankMaxScore(questions), closedTimes={}) {
  const scored=questions.slice(0,Math.max(0,throughIndex+1));
  const rounds=scored.map(q=>questionScores(players,answers?.[q.id],q));
  const rows=Object.entries(players || {}).map(([uid,p])=>{
    let rawScore=0,speedBonus=0,correctCount=0,answeredCount=0,notParticipatedCount=0,totalAnswerTime=0,totalCorrectAnswerTime=0,timeComplete=true;
    const questionResults={};
    scored.forEach((q,i)=>{
      const result=rounds[i][uid],a=answers?.[q.id]?.[uid],answered=OPTIONS.includes(a?.selectedOption) && Number.isFinite(a?.submittedAt) && a.submittedAt>=0;
      const opened=openedTimes?.[q.id],closed=closedTimes?.[q.id];
      const end=answered?a.submittedAt:closed;
      const elapsed=Number.isFinite(opened)&&Number.isFinite(end)?Math.max(0,(Number.isFinite(closed)?Math.min(end,closed):end)-opened):null;
      if(elapsed===null)timeComplete=false;else totalAnswerTime+=elapsed;
      if(answered)answeredCount++;
      if(a?.selectedOption===q.correctAnswer){correctCount++;totalCorrectAnswerTime+=elapsed ?? 0;}
      rawScore+=result.baseScore;speedBonus+=result.speedBonus;
      const notParticipated=!answered && Number.isFinite(p.joinedAt) && Number.isFinite(closed) && p.joinedAt>=closed;
      if(notParticipated)notParticipatedCount++;
      questionResults[q.id]={...result,answered,notParticipated,answerTime:elapsed};
    });
    return {uid,displayName:p.displayName,pictureUrl:p.pictureUrl || '',rawScore,speedBonus,totalScore:rawScore+speedBonus,questionResults,maxScore,correctCount,answeredCount,notParticipatedCount,totalQuestions:questions.length,scoredQuestions:scored.length,totalAnswerTime:timeComplete?totalAnswerTime:null,timeComplete,totalCorrectAnswerTime,finalScore:maxScore?Math.round(rawScore/maxScore*100):0};
  });
  rows.sort((a,b)=>compareScores(a,b) || (a.uid<b.uid?-1:a.uid>b.uid?1:0));
  rows.forEach((r,i)=>{const previous=rows[i-1];r.rank=previous && compareScores(previous,r)===0?previous.rank:i+1;});
  return rows;
}
// Award places are independent of score ranks. Exact score/time ties share a place;
// everyone awarded is removed before selecting the next threshold's winners.
export function assignAwards(rows,totalQuestions,scoredQuestions) {
  const awarded=new Set();
  const awards=[80,70,60].map((threshold,index)=>{
    const eligible=rows.filter(r=>!awarded.has(r.uid) && totalQuestions>0 && scoredQuestions===totalQuestions && r.answeredCount===totalQuestions && r.correctCount*100>=threshold*totalQuestions).sort(compareScores);
    const winners=eligible.length?eligible.filter(r=>compareScores(r,eligible[0])===0).map(r=>r.uid):[];
    winners.forEach(uid=>awarded.add(uid));
    return {place:index+1,threshold,minCorrect:Math.ceil(totalQuestions*threshold/100),winners};
  });
  rows.forEach(r=>{
    r.awardPlace=awards.find(a=>a.winners.includes(r.uid))?.place || 0;
    r.awardReason=r.awardPlace?`第 ${r.awardPlace} 名得獎`:
      !totalQuestions||!scoredQuestions?'尚未出題，不頒獎':scoredQuestions<totalQuestions?'提前結束，未完成整份題庫':
      r.answeredCount<totalQuestions?`未全題作答（${r.answeredCount}／${totalQuestions}）`:
      r.correctCount*100<60*totalQuestions?'答對率未達 60%':'符合部分門檻，分數／時間未進入得獎名額';
  });
  return awards;
}
function settle(game,questions,timestamp,endedEarly) {
  const p=game.public,count=Math.max(0,p.currentQuestionIndex+1),scoreMax=bankMaxScore(questions.slice(0,count));
  // Older games lack per-question closing times. Recover only the known last time;
  // unknown timings remain null rather than silently granting a zero-time advantage.
  const closedTimes={...game.closedTimes};
  if(p.currentQuestion && Number.isFinite(p.closedAt))closedTimes[p.currentQuestion.id]??=p.closedAt;
  const rows=rankScores(game.players,game.answers,questions,game.openedTimes,p.currentQuestionIndex,scoreMax,closedTimes);
  const awards=assignAwards(rows,questions.length,count);
  game.scores=Object.fromEntries(rows.map(r=>[r.uid,r]));
  Object.assign(p,{status:GameStatus.FINISHED,endedAt:p.endedAt || timestamp,endedEarly,scoredQuestions:count,scoreMax,leaderboard:rows,awards,resultsVersion:16,tvQrVisible:false});
}
export function titleFor(score) { return score<=40?'伯利恆小牧羊人':score<=60?'尋星的東方博士':score<=75?'聖殿中的拉比':score<=85?'聖經研究大師':score<=95?'神學院資深教授':'超級聖經神學王'; }
export function distribution(answers = {}) { const counts={A:0,B:0,C:0,D:0}; Object.values(answers).forEach(a=>{ if (OPTIONS.includes(a.selectedOption)) counts[a.selectedOption]++; }); return counts; }
export function transition(game, questions, action, timestamp) {
  if (!game?.public) throw new Error('遊戲不存在或已清除。');
  const p=game.public;
  if(questions[p.currentQuestionIndex])p.currentQuestion=publicQuestion(questions[p.currentQuestionIndex]);
  if (action==='open') {
    if (![GameStatus.WAITING,GameStatus.ANSWER_REVEALED].includes(p.status)) throw new Error('請先停止作答並公布答案。');
    const i=p.currentQuestionIndex+1;
    if (!questions[i]) throw new Error('題目已全部完成，請公布排行榜。');
    game.roundParticipants=Object.fromEntries(Object.keys(onlinePlayers(game)).map(uid=>[uid,true]));
    p.roundExpected=Object.keys(game.roundParticipants).length;p.autoCloseStartedAt=null;
    Object.assign(p,{status:GameStatus.QUESTION_OPEN,currentQuestionIndex:i,currentQuestion:publicQuestion(questions[i]),openedAt:timestamp,closedAt:null,revealedAnswer:null,statistics:{answered:0,total:Object.keys(game.players || {}).length}});
    game.openedTimes ??={}; game.openedTimes[questions[i].id]=timestamp;
  } else if (action==='close') {
    if(p.status!==GameStatus.QUESTION_OPEN) throw new Error('目前沒有開放作答的題目。');
    const limit=deadline(p),closedAt=limit!==null && Number.isFinite(timestamp)?Math.min(limit,timestamp):timestamp;
    Object.assign(p,{status:GameStatus.QUESTION_CLOSED,closedAt});
    game.closedTimes??={};game.closedTimes[p.currentQuestion.id]=closedAt;
  } else if (action==='reveal') {
    if (![GameStatus.QUESTION_CLOSED,GameStatus.ANSWER_REVEALED].includes(p.status)) throw new Error('請先停止作答。');
    const q=questions[p.currentQuestionIndex];
    const rows=rankScores(game.players,game.answers,questions,game.openedTimes,p.currentQuestionIndex,bankMaxScore(questions),game.closedTimes);
    game.scores=Object.fromEntries(rows.map(r=>[r.uid,r]));
    Object.assign(p,{status:GameStatus.ANSWER_REVEALED,revealedAnswer:{correctAnswer:q.correctAnswer,scripture:q.scripture,explanation:q.explanation,trap:q.trap,reflection:q.reflection},leaderboard:rows,statistics:{answered:Object.keys(game.answers?.[q.id]||{}).length,total:Object.keys(game.players||{}).length,distribution:distribution(game.answers?.[q.id])}});
  } else if (action==='end') {
    if(p.status===GameStatus.FINISHED)return game;
    if(!Object.values(GameStatus).includes(p.status))throw new Error('目前狀態無法結算。');
    if(p.status===GameStatus.QUESTION_OPEN){
      if(!Number.isFinite(timestamp))throw new Error('請先停止作答再結算。');
      transition(game,questions,'close',timestamp);
    }
    settle(game,questions,timestamp,true);
  } else if (action==='finish') {
    if(p.status!==GameStatus.ANSWER_REVEALED || p.currentQuestionIndex!==questions.length-1) throw new Error('請完成所有題目並公布答案後，再頒獎。');
    settle(game,questions,timestamp,false);
  } else if (action==='refresh-results') {
    if(p.status!==GameStatus.FINISHED)throw new Error('請先結束遊戲。');
    if(p.resultsVersion!==16)settle(game,questions,timestamp,!!p.endedEarly);
  } else throw new Error('不支援的操作。');
  return game;
}
