import {startHostEntry} from './host-browser-entry.js?v=20261214-38';

function showError(){
  const notice=document.getElementById('notice');
  notice.hidden=false;
  notice.textContent='登入服務載入失敗，請檢查網路後重新整理，或改用 Chrome／Safari 開啟。';
  document.getElementById('host-browser-help').open=true;
}

startHostEntry({
  userAgent:navigator.userAgent,mobile:navigator.userAgentData?.mobile===true,search:location.search,document,
  clipboard:{writeText:text=>navigator.clipboard.writeText(text)},
  loadHost:()=>import('./host.js?v=20261214-38'),onError:showError,
}).catch(showError);
