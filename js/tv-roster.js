import {avatar,el} from './ui.js?v=20261217-51';

const capacity=60;

// Keep the same image elements as other players join or leave.
export function createTvRoster(waiting,grid,count){
  const tiles=new Map();
  return function update(players,page=0){
    const entries=Object.entries(players);
    const total=entries.length;
    const start=(page%Math.max(1,Math.ceil(total/capacity)))*capacity;
    const visible=new Map(entries.slice(start,start+capacity));
    count.textContent=String(total);
    waiting.classList.toggle('with-players',total>0);
    for(const [id,tile] of tiles){
      if(!visible.has(id)){
        tile.node.remove();
        tiles.delete(id);
      }
    }
    if(!total){
      grid.textContent='目前沒有在線玩家，請掃碼加入或重新連線。';
      return;
    }
    if(!tiles.size)grid.replaceChildren();
    const n=visible.size;
    const columns=n<=4?n:n<=12?4:n<=18?6:n<=32?8:n<=50?10:12;
    grid.style.setProperty('--columns',columns);
    grid.style.setProperty('--rows',Math.ceil(n/columns));
    for(const [id,profile] of visible){
      const {displayName,pictureUrl}=profile;
      const old=tiles.get(id);
      if(old && old.displayName===displayName && old.pictureUrl===pictureUrl)continue;
      const node=old?.node ?? el('div','tv-player');
      node.title=displayName;
      node.replaceChildren(avatar(profile),el('span','tv-player-name',displayName));
      if(!old)grid.append(node);
      tiles.set(id,{node,displayName,pictureUrl});
    }
  };
}
