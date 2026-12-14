// Compatibility hints only. These checks never grant Firebase permissions.
export function isUnsafeHostBrowser(userAgent=''){
  const ua=String(userAgent);
  if(/(?:^|[\s;(])Line(?:\/|[\s;)]|$)/i.test(ua))return true;
  if(/Android/i.test(ua) && /;\s*wv\b|Version\/4\.0.*Chrome\//i.test(ua))return true;
  if(/iPhone|iPad|iPod/i.test(ua) && !/Safari\/|CriOS\/|FxiOS\/|EdgiOS\/|OPiOS\//i.test(ua))return true;
  return false;
}

export function needsHostBrowserConfirmation(userAgent='',mobile=false){
  return mobile || !String(userAgent).trim() || /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) || isUnsafeHostBrowser(userAgent);
}
