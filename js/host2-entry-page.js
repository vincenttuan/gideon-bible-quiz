import {startHost2Entry} from './host2-browser-entry.js?v=20261215-43';

startHost2Entry({
  userAgent:navigator.userAgent,search:location.search,document,
  clipboard:{writeText:text=>navigator.clipboard.writeText(text)},
  navigateExternal:url=>location.replace(url),
  loadHost:()=>import('./host2.js?v=20261215-42'),
}).then(result=>{
  if(result==='host-loaded'){
    const url=new URL(location.href);url.searchParams.delete('openExternalBrowser');
    if(url.href!==location.href)history.replaceState(null,'',url);
  }
}).catch(()=>{
  document.getElementById('host2-external-panel').hidden=false;
  document.getElementById('host2-external-status').textContent='頁面載入失敗，請檢查網路後重新整理，或改用外部瀏覽器開啟。';
});
