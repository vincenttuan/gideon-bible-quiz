// Firebase snapshots are immutable inputs. WeakMap releases indexes with snapshots.
const leaderboards=new WeakMap();
const empty={rows:[],byUid:new Map()};
export function leaderboardIndex(source){
  if(!source || typeof source!=='object')return empty;
  let result=leaderboards.get(source);
  if(!result){const rows=Array.isArray(source)?source:Object.values(source);result={rows,byUid:new Map(rows.map(row=>[row.uid,row]))};leaderboards.set(source,result);}
  return result;
}

// A change to one player's connection never rescans every other player.
export function createOnlineIndex(){
  const players=new Map(),presence=new Map(),ack=new Map(),online=new Map();let version=0;
  const stores={players,presence,rejoinAcknowledgements:ack};
  function refresh(uid){
    const player=players.get(uid),before=online.get(uid);
    const active=!!player && (!version || ack.get(uid)===version) &&
      Object.values(presence.get(uid) || {}).some(value=>value===version);
    if(active)online.set(uid,player);else online.delete(uid);
    return (!!before!==active) || (active && (before?.displayName!==player.displayName || before?.pictureUrl!==player.pictureUrl));
  }
  return {
    update(kind,uid,value){const store=stores[kind];if(!store)throw new Error('Unknown presence collection');if(value===null)store.delete(uid);else store.set(uid,value);return refresh(uid);},
    setVersion(next){next=next || 0;if(version===next)return false;version=next;let changed=false;for(const uid of players.keys())changed=refresh(uid)||changed;return changed;},
    get count(){return online.size;},
    roster:()=>Object.fromEntries(online)
  };
}
