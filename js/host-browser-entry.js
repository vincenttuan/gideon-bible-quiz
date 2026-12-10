import {isLineBrowser} from './player-entry.js?v=20261210-36';

export const HOST_URL='https://vincenttuan.github.io/gideon-bible-quiz/host.html';
export const EXTERNAL_HOST_URL=HOST_URL+'?openExternalBrowser=1';

// Only a browser compatibility hint. Authorization remains in Firebase rules.
export async function startHostEntry({userAgent,search='',document,clipboard,loadHost}){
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
  if(!demo && isLineBrowser(userAgent)){
    get('login-form').hidden=true;
    get('google-login').disabled=true;
    get('host-browser-help').open=true;
    get('host-browser-message').hidden=false;
    // Do not start Firebase auth in LINE, even if a session was previously saved.
    return 'external-browser-required';
  }
  await loadHost();
  return 'host-loaded';
}
