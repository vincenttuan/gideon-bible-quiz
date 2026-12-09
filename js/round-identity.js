export function roundIdentity(p){return {questionId:p?.currentQuestion?.id,resetVersion:p?.resetVersion || 0};}
export function assertSameRound(game,expected){
 if(!expected?.questionId || game?.public?.currentQuestion?.id!==expected.questionId || (game.public.resetVersion || 0)!==expected.resetVersion)throw new Error('題目已切換或已 Reset，請使用目前題目的按鈕。');
}
