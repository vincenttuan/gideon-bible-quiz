import {isUnsafeHostBrowser,needsHostBrowserConfirmation} from './host-browser-policy.js?v=20261214-38';

export const HOST_URL='https://vincenttuan.github.io/gideon-bible-quiz/host.html';
export const EXTERNAL_HOST_URL=HOST_URL+'?openExternalBrowser=1';

// Only a browser compatibility hint. Authorization remains in Firebase rules.
export async function startHostEntry({userAgent,mobile=false,search='',document,clipboard,loadHost,onError=()=>{}}){
  const get=id=>document.getElementById(id);
  get('host-external-link').href=EXTERNAL_HOST_URL;
  get('host-url').value=HOST_URL;
  get('host-copy-url').onclick=async()=>{
    try{
      await clipboard.writeText(HOST_URL);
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
    // Do not initialize Firebase until the user leaves a known embedded browser,
    // or explicitly confirms a mobile browser whose origin cannot be detected.
    return blocked?'external-browser-required':'browser-confirmation-required';
  }
  await openHost();
  return 'host-loaded';
}
