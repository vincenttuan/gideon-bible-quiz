import {startPlayerEntry} from './player-entry.js?v=20261210-36';

const manual=document.getElementById('manual-entry');
const opening=document.getElementById('line-opening');
const intro=document.getElementById('entry-intro');
// Accessing sessionStorage itself can throw in privacy-restricted browsers.
const storage={getItem:key=>window.sessionStorage.getItem(key),setItem:(key,value)=>window.sessionStorage.setItem(key,value)};
startPlayerEntry({
  userAgent:navigator.userAgent,storage,
  navigationType:performance.getEntriesByType?.('navigation')?.[0]?.type || '',
  lifecycle:window,navigate:url=>window.location.assign(url),
  showOpening(){manual.hidden=true;opening.hidden=false;},
  showManual(reason){opening.hidden=true;manual.hidden=false;if(reason)intro.textContent=reason;},
});
