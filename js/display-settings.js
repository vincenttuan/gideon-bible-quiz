export const SNOW_MIN=.3,SNOW_MAX=2.5;
export function normalizeDisplaySettings(value){
  return {snowEnabled:typeof value?.snowEnabled==='boolean'?value.snowEnabled:true,
    snowSpeed:Number.isFinite(value?.snowSpeed)?Math.max(SNOW_MIN,Math.min(SNOW_MAX,Math.round(value.snowSpeed*10)/10)):1};
}
export async function displaySettingsChannel(role,demo=false){
  if(demo){
    const key='gideon-display-settings-demo';
    return {connected(fn){fn(true);},watch(fn){const cb=()=>fn(JSON.parse(localStorage.getItem(key)||'null'));window.addEventListener('storage',cb);window.addEventListener(key,cb);cb();},
      async save(value){localStorage.setItem(key,JSON.stringify({...normalizeDisplaySettings(value),updatedAt:Date.now()}));window.dispatchEvent(new Event(key));}};
  }
  const {initFirebase}=await import('./firebase-init.js?v=20261210-31');
  const {db,dbSdk:s}=await initFirebase(role);
  return {connected:fn=>s.onValue(s.ref(db,'.info/connected'),snap=>fn(snap.val()===true)),
    watch:(fn,error)=>s.onValue(s.ref(db,'displaySettings'),snap=>fn(snap.val()),error),
    save:value=>s.set(s.ref(db,'displaySettings'),{...normalizeDisplaySettings(value),updatedAt:s.serverTimestamp()})};
}
