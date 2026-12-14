// 分享入口保持固定；版本只顯示於頁首及內部資源名稱。
(() => {
  const url=new URL(location.href);
  url.searchParams.delete('v');
  if(url.pathname.endsWith('/host.html') && url.searchParams.get('mode')!=='demo'){
    // Preserve the handoff marker until host entry has checked it.
    const external=url.searchParams.get('openExternalBrowser')==='1';
    url.search=external?'?openExternalBrowser=1':'';
  }
  if(url.href!==location.href)history.replaceState(null,'',url);
})();
