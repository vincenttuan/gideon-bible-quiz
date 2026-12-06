function cell(value) {
  let text=String(value ?? '');
  if (/^[\s\uFEFF]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)) text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
}
export function resultsCsv(rows,answers,questions) {
  const header=['名次','LINE名稱','答對題數','基本分數','基本計分滿分','基本分百分制','速度加分','總分','答對題目累計作答時間（秒）',...questions.flatMap((q,i)=>[`第${i+1}題答案`,`第${i+1}題基本分`,`第${i+1}題速度加分`,`第${i+1}題得分`,`第${i+1}題答對順序`])];
  return '\uFEFF'+[header,...rows.map(r=>[r.rank,r.displayName,r.correctCount,r.rawScore,r.maxScore ?? 90,r.finalScore,r.speedBonus ?? 0,r.totalScore ?? r.rawScore,(r.totalCorrectAnswerTime/1000).toFixed(3),...questions.flatMap(q=>{const result=r.questionResults?.[q.id];return [answers?.[q.id]?.[r.uid]?.selectedOption || '未作答',result?.baseScore ?? '',result?.speedBonus ?? '',result?.totalScore ?? '',result?.correctOrder || ''];})])].map(row=>row.map(cell).join(',')).join('\r\n');
}
export function downloadBlob(blob,name) { const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000); }
export function downloadResults(rows,answers,questions) {
  const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date()).replace(/[-:]/g,'').replace(' ','-');
  downloadBlob(new Blob([resultsCsv(rows,answers,questions)],{type:'text/csv;charset=utf-8'}),`gideon-bible-quiz-results-${date}.csv`);
}
