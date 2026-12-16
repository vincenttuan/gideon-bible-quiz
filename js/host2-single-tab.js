// Browser-local duplicate prevention, never an authorization mechanism.
export const HOST2_WINDOW_NAME='gideon-bible-host2';
export function createHost2TabGuard({locks,channel,focus=()=>{},key=HOST2_WINDOW_NAME,setTimer=setTimeout,clearTimer=clearTimeout}){
  let owned=false,disposed=false,pending,releaseLock,lockTask;
  let serial=0;const requests=new Map();
  const onMessage=({data})=>{
    if(!data||disposed)return;
    if(data.type==='focus'&&owned){try{focus();}catch{}channel?.postMessage({type:'present',id:data.id});}
    if(data.type==='present'&&requests.has(data.id))requests.get(data.id)(true);
  };
  channel?.addEventListener('message',onMessage);
  function acquire(){
    if(disposed)return Promise.resolve(false);
    if(owned)return Promise.resolve(true);
    if(pending)return pending;
    if(!locks?.request){owned=true;return Promise.resolve(true);}
    pending=new Promise((resolve,reject)=>{
      lockTask=locks.request(key,{ifAvailable:true},async lock=>{
        if(!lock||disposed){resolve(false);return;}
        owned=true;
        const hold=new Promise(done=>{releaseLock=done;});
        resolve(true);await hold;owned=false;
      });
      lockTask.catch(reject);
    }).finally(()=>{pending=null;});
    return pending;
  }
  function requestFocus(){
    if(disposed||owned||!channel)return Promise.resolve(false);
    const id=++serial;
    return new Promise(resolve=>{
      const timer=setTimer(()=>finish(false),800);
      function finish(found){clearTimer(timer);requests.delete(id);resolve(found&&!owned);}
      requests.set(id,finish);channel.postMessage({type:'focus',id});
    });
  }
  async function dispose(){
    disposed=true;owned=false;releaseLock?.();
    for(const finish of [...requests.values()])finish(false);
    channel?.removeEventListener('message',onMessage);channel?.close();
    await lockTask?.catch(()=>{});
  }
  return {acquire,requestFocus,dispose};
}
