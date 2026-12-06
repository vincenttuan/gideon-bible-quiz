// 分享入口保持固定；版本只顯示於頁首及內部資源名稱。
(() => {
  const url=new URL(location.href);
  url.searchParams.delete('v');
  if(url.pathname.endsWith('/host.html') && url.searchParams.get('mode')!=='demo')url.search='';
  if(url.href!==location.href)history.replaceState(null,'',url);
})();
