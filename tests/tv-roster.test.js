import test from 'node:test';
import assert from 'node:assert/strict';
import {createOnlineIndex} from '../js/data-index.js';

class Element {
  children=[];
  style=new Map();
  constructor(){this.style.setProperty=this.style.set;}
  append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
  replaceChildren(...nodes){this.children=[];this.append(...nodes);}
  remove(){this.parent.children=this.parent.children.filter(node=>node!==this);}
}
globalThis.location={search:''};
globalThis.document={createElement:()=>new Element()};
const {createTvRoster}=await import('../js/tv-roster.js');
function setup(){
  const grid=new Element(),count={},waiting={classList:{toggle(_,enabled){waiting.active=enabled;}}};
  return {grid,count,waiting,update:createTvRoster(waiting,grid,count)};
}
const profile=i=>({displayName:'勇士'+i,pictureUrl:'https://profile.line-scdn.net/'+i});

test('60 位玩家同時顯示，計時換頁及其他玩家離線不重建頭像',()=>{
  const {grid,count,waiting,update}=setup(),index=createOnlineIndex();
  for(let i=1;i<=60;i++){
    index.update('players','p'+i,profile(i));
    index.update('presence','p'+i,{phone:0});
    update(index.roster());
    assert.equal(grid.children.length,i);
  }
  assert.equal(count.textContent,'60');
  assert.equal(grid.style.get('--columns'),12);
  assert.equal(grid.style.get('--rows'),5);
  const images=grid.children.map(node=>node.children[0].children[0]);
  assert.equal(new Set(images.map(img=>img.src)).size,60);
  update(index.roster(),7);
  images.forEach((img,i)=>assert.equal(grid.children[i].children[0].children[0],img));
  index.update('presence','p2',null);
  update(index.roster());
  assert.equal(count.textContent,'59');
  assert.equal(grid.children[1].children[0].children[0],images[2]);
  index.update('presence','p2',{phone:0,tablet:0});
  update(index.roster());
  assert.equal(grid.children.length,60);
  assert.equal(grid.children.at(-1).title,'勇士2');
  index.setVersion(1);
  update(index.roster());
  assert.equal(grid.children.length,0);
  assert.equal(waiting.active,false);
  assert.equal(count.textContent,'0');
});

test('缺圖、載入失敗與變更 LINE 照片時保留姓名',()=>{
  const {grid,update}=setup();
  update({a:profile(1),b:{displayName:'小明'}});
  const [a,b]=grid.children;
  const wrap=a.children[0];
  wrap.children[0].onerror();
  assert.equal(wrap.children.length,0);
  assert.equal(wrap.textContent,'勇');
  assert.equal(b.children[0].textContent,'小');
  update({a:profile(2),b:{displayName:'小明'}});
  assert.equal(a.children[0].children[0].src,profile(2).pictureUrl);
  assert.equal(a.children[1].textContent,'勇士2');
});

test('意外超過 60 人時，下一頁仍可看到其餘玩家',()=>{
  const {grid,count,update}=setup();
  const players=Object.fromEntries(Array.from({length:61},(_,i)=>['p'+i,profile(i+1)]));
  update(players);
  assert.equal(grid.children.length,60);
  update(players,1);
  assert.equal(count.textContent,'61');
  assert.equal(grid.children.length,1);
  assert.equal(grid.children[0].title,'勇士61');
  update(players,2);
  assert.equal(grid.children.length,60);
});
