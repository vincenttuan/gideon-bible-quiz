import {APP_CONFIG} from './config.js?v=20261207-16b';
export function gameIdFromUrl(url=location.href) {
  const params=new URL(url).searchParams;
  const direct=params.get('gameId');
  const nested=params.get('liff.state');
  let fromState=null;
  if(nested) {try {fromState=new URL(nested,'https://example.invalid/').searchParams.get('gameId');}catch{ /* 無效的 state 不當作遊戲 ID */ }}
  const id=direct || fromState;
  return id && /^[a-zA-Z0-9_-]{8,80}$/.test(id) ? id : null;
}
export function isEventEntry(url=location.href){const params=new URL(url).searchParams;let nested;try{nested=new URL(params.get('liff.state')||'','https://example.invalid/').searchParams;}catch{}return params.get('entry')==='event'||nested?.get('entry')==='event';}
export async function lineProfile() {
  if (!APP_CONFIG.liffId) throw new Error('LINE 入口尚未設定，請先完成 LIFF ID 設定。操作示範不需要 LINE 帳號。');
  const incoming=gameIdFromUrl();
  const eventEntry=isEventEntry();
  if(eventEntry)sessionStorage.removeItem('gideon-game-id');
  if (incoming) sessionStorage.setItem('gideon-game-id',incoming);
  if(!window.liff) await new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src='https://static.line-scdn.net/liff/edge/versions/2.32.0/sdk.js';script.onload=resolve;script.onerror=()=>reject(new Error('LINE 元件載入失敗，請檢查網路後重新整理。'));document.head.append(script);
  });
  await window.liff.init({liffId:APP_CONFIG.liffId});
  const followActive=eventEntry||isEventEntry();
  const id=followActive?null:gameIdFromUrl() || sessionStorage.getItem('gideon-game-id');
  if (!window.liff.isLoggedIn()) {
    const redirect=new URL('play.html',location.href);if(id)redirect.searchParams.set('gameId',id);else redirect.searchParams.set('entry','event');
    window.liff.login({redirectUri:redirect.href});return null;
  }
  const profile=await window.liff.getProfile();
  return {gameId:id,followActive:followActive||!id,displayName:profile.displayName,pictureUrl:profile.pictureUrl || ''};
}
