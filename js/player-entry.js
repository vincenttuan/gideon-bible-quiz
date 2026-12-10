export const LINE_GAME_URL='https://liff.line.me/2013014402-MxAPJHoA?entry=event';
const AUTO_KEY='gideon-line-entry-auto-at';
const AUTO_COOLDOWN_MS=30000;

// This is a navigation hint only, never an authentication or authorization check.
// The plain entry URL is outside the LIFF endpoint, so do not initialize LIFF here.
export function isLineBrowser(userAgent){
  return typeof userAgent==='string' && /(?:^|[\s;(])Line\/\d+(?:\.\d+)+(?:[\s;)]|$)/i.test(userAgent);
}

export function startPlayerEntry({userAgent,storage,navigationType='',now=Date.now,
  navigate,showOpening,showManual,schedule=setTimeout,cancel=clearTimeout,lifecycle}){
  let timer;
  const stopTimer=()=>{if(timer!==undefined){cancel(timer);timer=undefined;}};
  const manual=reason=>{stopTimer();showManual(reason);};
  const onShow=event=>{if(event.persisted)manual('返回入口後，請點大圓圈重新開啟。');};
  lifecycle?.addEventListener('pageshow',onShow);
  lifecycle?.addEventListener('pagehide',stopTimer);
  const dispose=()=>{stopTimer();lifecycle?.removeEventListener('pageshow',onShow);lifecycle?.removeEventListener('pagehide',stopTimer);};

  if(!isLineBrowser(userAgent)||navigationType==='back_forward'){
    manual();return dispose;
  }
  try{
    // Record before leaving. A failed redirect or browser Back must not loop.
    const time=now(),stored=storage.getItem(AUTO_KEY),last=Number(stored);
    if(stored!==null && Number.isFinite(last) && time-last<AUTO_COOLDOWN_MS){
      manual('請點大圓圈，重新開啟 LINE 遊戲。');return dispose;
    }
    storage.setItem(AUTO_KEY,String(time));
  }catch{
    // If storage is blocked we cannot safely guard repeated navigation.
    manual();return dispose;
  }
  showOpening();
  timer=schedule(()=>manual('尚未開啟？請點下方大圓圈。'),3000);
  try{navigate(LINE_GAME_URL);}catch{manual('尚未開啟？請點下方大圓圈。');}
  return dispose;
}
