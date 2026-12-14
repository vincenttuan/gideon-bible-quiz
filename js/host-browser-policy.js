// Compatibility hints only. These checks never grant Firebase permissions.
export function isUnsafeHostBrowser(userAgent=''){
  const ua=String(userAgent);
  if(/(?:^|[\s;(])Line(?:\/|[\s;)]|$)/i.test(ua))return true;
  if(/Android/i.test(ua) && /;\s*wv\b|Version\/4\.0.*Chrome\//i.test(ua))return true;
  if(/iPhone|iPad|iPod/i.test(ua) && !/Safari\/|CriOS\/|FxiOS\/|EdgiOS\/|OPiOS\//i.test(ua))return true;
  return false;
}

export function needsHostBrowserConfirmation(userAgent='',mobile=false){
  const ua=String(userAgent);
  if(isUnsafeHostBrowser(ua))return true;
  if(/Chrome\/|CriOS\/|Safari\/|Firefox\/|FxiOS\/|Edg\/|EdgiOS\//i.test(ua))return false;
  return mobile || !ua.trim() || /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
}
