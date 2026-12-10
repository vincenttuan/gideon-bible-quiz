export const STAGE_ACTIONS=Object.freeze(['show','black','close','reload']);
export const STAGE_MODES=Object.freeze({show:'電視顯示中',black:'電視黑幕中',closed:'電視視窗已關閉',hidden:'電視暫時隱藏'});
export function validStageCommand(command,now){
  return Boolean(command && STAGE_ACTIONS.includes(command.action) && typeof command.id==='string' && command.id.length>0 && command.id.length<=80 && Number.isFinite(command.issuedAt) && now-command.issuedAt>=-5000 && now-command.issuedAt<=30000);
}
export function onlineStages(devices,now){
  return Object.entries(devices || {}).filter(([,d])=>d?.online===true && Number.isFinite(d.updatedAt) && now-d.updatedAt<65000 && now-d.updatedAt>=-5000 && Object.hasOwn(STAGE_MODES,d.mode));
}
export async function stageChannel(role,demo=false){
  if(demo){
    const key='gideon-stage-demo',device='demo-stage';
    const read=()=>JSON.parse(localStorage.getItem(key)||'{}');
    const save=data=>{localStorage.setItem(key,JSON.stringify(data));window.dispatchEvent(new Event(key));};
    const watch=(field,fn)=>{const cb=()=>fn(read()[field]||null);window.addEventListener('storage',cb);window.addEventListener(key,cb);cb();return()=>{window.removeEventListener('storage',cb);window.removeEventListener(key,cb);};};
    return {now:()=>Date.now(),connected(fn){fn(true);return()=>{};},watchCommand:fn=>watch('command',fn),watchDevices:fn=>watch('devices',fn),
      async send(action){if(!STAGE_ACTIONS.includes(action))throw new Error('無效的電視指令');const command={action,id:crypto.randomUUID(),issuedAt:Date.now()};save({...read(),command});return command.id;},
      async report(status){save({...read(),devices:{[device]:{...status,online:true,updatedAt:Date.now()}}});},
      async offline(){save({...read(),devices:{[device]:{...read().devices?.[device],online:false,updatedAt:Date.now()}}});}};
  }
  const {initFirebase}=await import('./firebase-init.js?v=20261210-32');
  // The persistent desktop listener has its own auth namespace; opening/closing TV pages cannot replace it.
  const {db,dbSdk:s,auth,authSdk}=await initFirebase(role==='host'?'host':'stage');
  if(role==='device'&&!auth.currentUser)await authSdk.signInAnonymously(auth);
  const ref=path=>s.ref(db,path);let offset=0;
  s.onValue(ref('.info/serverTimeOffset'),snap=>{offset=snap.val()||0;});
  const devicePath=`stageDevices/${auth.currentUser.uid}`;
  return {now:()=>Date.now()+offset,
    connected:fn=>s.onValue(ref('.info/connected'),snap=>fn(snap.val()===true)),
    watchCommand:(fn,error)=>s.onValue(ref('stageControl'),snap=>fn(snap.val()),error),
    watchDevices:(fn,error)=>s.onValue(ref('stageDevices'),snap=>fn(snap.val()),error),
    async send(action){if(!STAGE_ACTIONS.includes(action))throw new Error('無效的電視指令');const id=crypto.randomUUID();await s.set(ref('stageControl'),{action,id,issuedAt:s.serverTimestamp()});return id;},
    async report(status){await s.set(ref(devicePath),{...status,online:true,updatedAt:s.serverTimestamp()});await s.onDisconnect(ref(devicePath)).update({online:false,updatedAt:s.serverTimestamp()});},
    async offline(){await s.update(ref(devicePath),{online:false,updatedAt:s.serverTimestamp()});}};
}
