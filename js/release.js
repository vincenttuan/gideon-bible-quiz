// 分享入口保持固定；版本只顯示於頁首及內部資源名稱。
(() => {
  const url=new URL(location.href);
  url.searchParams.delete('v');
  if(url.pathname.endsWith('/host.html') && url.searchParams.get('mode')!=='demo'){
    // Preserve the handoff marker until host entry has checked it.
    const external=url.searchParams.get('openExternalBrowser')==='1';
    const bank=url.searchParams.get('bank');
    url.search=external?'?openExternalBrowser=1':'';
    if(bank && /^[a-zA-Z0-9_-]{10,200}$/.test(bank))url.searchParams.set('bank',bank);
  }
  if(url.href!==location.href)history.replaceState(null,'',url);
})();
