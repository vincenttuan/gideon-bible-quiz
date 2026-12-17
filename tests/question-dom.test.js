import test from 'node:test';
import assert from 'node:assert/strict';
class Element{
 constructor(){this.children=[];this.attributes={};this.classList={toggle:()=>{}};}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
 setAttribute(k,v){this.attributes[k]=v;}
}
globalThis.location={search:''};globalThis.document={createElement:()=>new Element()};
const {renderQuestion}=await import('../js/ui.js');
test('50 次其他玩家更新保留答案按鈕與焦點節點；改選、停止、新題與 Reset 正確刷新',()=>{
 const node=new Element(),p={currentQuestion:{id:'q',difficulty:'基本',question:'題目',options:{A:'甲',B:'乙',C:'丙',D:'丁'}},currentQuestionIndex:0,totalQuestions:5};
 let answer;const onSelect=v=>{answer=v;};renderQuestion(node,p,{onSelect});
 const original=node.children[3].children[0];
 for(let i=0;i<50;i++)renderQuestion(node,{...structuredClone(p),statistics:{answered:i}},{onSelect});
 assert.equal(node.children[3].children[0],original);original.onclick();assert.equal(answer,'A');
 renderQuestion(node,p,{select:'A',disabled:true,onSelect});assert.equal(original.disabled,true);assert.equal(original.attributes['aria-pressed'],'true');
 renderQuestion(node,p,{select:'B',onSelect});assert.equal(original.disabled,false);assert.equal(original.attributes['aria-pressed'],'false');
 renderQuestion(node,{...p,currentQuestion:{...p.currentQuestion,id:'q2',question:'新題目'}},{onSelect});assert.notEqual(node.children[3].children[0],original);
 renderQuestion(node,{},{onSelect});assert.equal(node.children.length,0);
 renderQuestion(node,p,{onSelect});assert.equal(node.children[3].children.length,4);
});
