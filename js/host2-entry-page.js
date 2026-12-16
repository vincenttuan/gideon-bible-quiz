import {startHost2Entry} from './host2-browser-entry.js?v=20261216-48';
import {createHost2TabGuard,HOST2_WINDOW_NAME} from './host2-single-tab.js?v=20261216-48';
const $=id=>document.getElementById(id);
let guard,running=false;
function getGuard(){
  if(guard)return guard;
  const key=HOST2_WINDOW_NAME+(new URLSearchParams(location.search).get('mode')==='demo'?'-demo':'');
  let channel;try{channel=new BroadcastChannel(key);}catch{}
  return guard=createHost2TabGuard({locks:navigator.locks,channel,key,focus:()=>window.focus()});
}
async function returnToExisting(){
  $('host2-duplicate-status').textContent='正在嘗試回到原分頁…';
  if(await getGuard().requestFocus()){
    // Script-opened tabs can close; external tabs may be kept open by Chrome.
    try{window.close();}catch{}
  }
  $('host2-duplicate-status').textContent='若未自動切換，請按 Chrome 的分頁按鈕，選擇原本的「第二控制台」。';
}
async function boot(){
  if(running)return;running=true;$('host2-check-again').disabled=true;
  try{
    await startHost2Entry({
      userAgent:navigator.userAgent,search:location.search,document,
      clipboard:{writeText:text=>navigator.clipboard.writeText(text)},
      navigateExternal:url=>location.replace(url),
      acquireTab:async()=>{
        const acquired=await getGuard().acquire();
        if(acquired){window.name=HOST2_WINDOW_NAME;$('host2-duplicate-panel').hidden=true;}
        return acquired;
      },
      showDuplicate:()=>{
        $('host2-duplicate-panel').hidden=false;$('connection').textContent='已在其他分頁開啟';
        returnToExisting();
      },
      loadHost:()=>import('./host2.js?v=20261216-48'),
    });
    // Like Bingo, retain LINE's handoff marker. Shared entry URLs stay parameter-free.
  }catch{
    await guard?.dispose();guard=null;
    $('host2-external-panel').hidden=false;
    $('host2-external-status').textContent='頁面載入失敗，請檢查網路後重新整理，或改用外部瀏覽器開啟。';
  }finally{running=false;$('host2-check-again').disabled=false;}
}
$('host2-return-tab').onclick=returnToExisting;
$('host2-check-again').onclick=boot;
window.addEventListener('pagehide',()=>{guard?.dispose();});
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
boot();
