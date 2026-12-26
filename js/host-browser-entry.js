import {isUnsafeHostBrowser,needsHostBrowserConfirmation} from './host-browser-policy.js?v=20261214-39';

export const HOST_URL='https://vincenttuan.github.io/gideon-bible-quiz/host.html';
export const EXTERNAL_HOST_URL=HOST_URL+'?openExternalBrowser=1';

// Only a browser compatibility hint. Authorization remains in Firebase rules.
export async function startHostEntry({userAgent,mobile=false,search='',document,clipboard,loadHost,navigateExternal=()=>{},onError=()=>{}}){
  const get=id=>document.getElementById(id);
  const bank=new URLSearchParams(search).get('bank');
  const preset=bank && /^[a-zA-Z0-9_-]{10,200}$/.test(bank);
  const direct=preset?HOST_URL+'?bank='+bank:HOST_URL;
  const external=preset?EXTERNAL_HOST_URL+'&bank='+bank:EXTERNAL_HOST_URL;
  get('host-external-link').href=external;
  get('host-url').value=direct;
  get('host-copy-url').onclick=async()=>{
    try{
      await clipboard.writeText(direct);
      get('host-copy-status').textContent='已複製，請開啟 Chrome 或 Safari，貼上網址。';
    }catch{
      get('host-url').focus();get('host-url').select();
      get('host-copy-status').textContent='請長按已選取的網址，選擇「複製」，再貼到 Chrome 或 Safari。';
    }
  };
  const demo=new URLSearchParams(search).get('mode')==='demo';
  const openHost=async()=>{
    await loadHost();
    get('login-form').hidden=false;
    get('host-browser-message').hidden=true;
    get('host-browser-continue').hidden=true;
    get('host-browser-help').open=false;
  };
  if(!demo && needsHostBrowserConfirmation(userAgent,mobile)){
    get('login-form').hidden=true;
    get('google-login').disabled=true;
    get('host-browser-help').open=true;
    get('host-browser-message').hidden=false;
    const blocked=isUnsafeHostBrowser(userAgent);
    get('host-browser-message').textContent=blocked
      ? '這個內建瀏覽器可能無法完成 Google 登入。請先用下方按鈕或瀏覽器選單，改在 Chrome／Safari 開啟。'
      : '手機主持人請先確認：目前已在 Chrome／Safari，而不是 LINE 的網頁視窗。';
    const button=get('host-browser-continue');
    button.hidden=blocked;
    button.onclick=async()=>{
      if(button.disabled || blocked)return;
      button.disabled=true;
      try{await openHost();get('google-login').focus();}
      catch(error){button.disabled=false;onError(error);}
    };
    // Try once per navigation. Keep the flag in embedded browsers to avoid loops.
    if(blocked && new URLSearchParams(search).get('openExternalBrowser')!=='1'){
      get('host-browser-message').textContent='正在嘗試用外部瀏覽器開啟。若沒有跳轉，請按下方按鈕，或從 LINE 選單改用預設瀏覽器。';
      try{await navigateExternal(external);}catch{/* The visible button and copy fallback remain available. */}
    }
    // Do not initialize Firebase until the user leaves a known embedded browser,
    // or explicitly confirms a mobile browser whose origin cannot be detected.
    return blocked?'external-browser-required':'browser-confirmation-required';
  }
  await openHost();
  return 'host-loaded';
}
