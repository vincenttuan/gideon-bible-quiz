import {isUnsafeHostBrowser} from './host-browser-policy.js?v=20261214-39';

export const HOST2_URL='https://vincenttuan.github.io/gideon-bible-quiz/host2.html';
export const HOST2_EXTERNAL_URL=HOST2_URL+'?openExternalBrowser=1';

export async function startHost2Entry({userAgent,search='',document,clipboard,navigateExternal,loadHost,acquireTab=async()=>true,showDuplicate=()=>{}}){
  const get=id=>document.getElementById(id);
  get('host2-external-link').href=HOST2_EXTERNAL_URL;
  get('host2-external-url').value=HOST2_URL;
  get('host2-copy-url').onclick=async()=>{
    try{
      await clipboard.writeText(HOST2_URL);
      get('host2-copy-status').textContent='已複製，請貼到 Chrome 或 Safari 開啟。';
    }catch{
      get('host2-external-url').focus();get('host2-external-url').select();
      get('host2-copy-status').textContent='請長按已選取的網址並複製，再貼到 Chrome 或 Safari。';
    }
  };
  const params=new URLSearchParams(search);
  if(params.get('mode')!=='demo' && isUnsafeHostBrowser(userAgent)){
    get('login-panel').hidden=true;get('workspace').hidden=true;
    get('host2-external-panel').hidden=false;
    get('google-login').disabled=true;get('request-access').disabled=true;
    get('connection').textContent='請切換瀏覽器';
    get('host2-external-heading').textContent='請用外部瀏覽器開啟';
    get('host2-external-status').textContent='若沒有跳出 LINE，請按下方按鈕，或從 LINE 選單選「使用預設瀏覽器開啟」。';
    // Keep the handoff marker if LINE stays on the page; never loop or start Auth here.
    if(params.get('openExternalBrowser')!=='1'){
      try{await navigateExternal(HOST2_EXTERNAL_URL);}catch{/* Manual recovery stays visible. */}
    }
    return 'external-browser-required';
  }
  get('host2-external-panel').hidden=true;get('login-panel').hidden=false;
  if(!await acquireTab()){
    get('login-panel').hidden=true;get('workspace').hidden=true;
    showDuplicate();return 'duplicate-tab';
  }
  await loadHost();
  return 'host-loaded';
}
