import {APP_CONFIG} from './config.js?v=20261206-1';
import {isDemo,el} from './ui.js?v=20261206-1';
export function gameLink(id){if(isDemo){const url=new URL('play.html',location.href);url.searchParams.set('mode','demo');url.searchParams.set('gameId',id);return url.href;}if(!APP_CONFIG.liffId)throw new Error('請先設定 LIFF ID，才能產生正式 LINE 遊戲 QR Code。');return `https://liff.line.me/${encodeURIComponent(APP_CONFIG.liffId)}?gameId=${encodeURIComponent(id)}`;}
export async function qrCanvas(text,size=320){
  if(!window.qrcode)throw new Error('QR Code 元件尚未載入，請重新整理。');
  const qr=window.qrcode(0,'M');qr.addData(text);qr.make();
  const count=qr.getModuleCount(),scale=Math.max(1,Math.floor(size/(count+8))),canvas=document.createElement('canvas');canvas.width=canvas.height=(count+8)*scale;
  const context=canvas.getContext('2d');context.fillStyle='#ffffff';context.fillRect(0,0,canvas.width,canvas.height);context.fillStyle='#123d34';
  for(let row=0;row<count;row++)for(let col=0;col<count;col++)if(qr.isDark(row,col))context.fillRect((col+4)*scale,(row+4)*scale,scale,scale);
  canvas.setAttribute('aria-label','加入遊戲 QR Code');return canvas;
}
export async function renderQr(node,id,{controls=false}={}){
  node.replaceChildren();
  if(isDemo){node.append(el('p','muted','Demo 只在同一瀏覽器分頁間同步。手機掃碼無法與這個 Demo 主持人同步，正式活動 QR Code 會在 LIFF 設定後啟用。'));const a=el('a','button secondary','開啟示範手機畫面 ↗');a.href=gameLink(id);a.target='_blank';node.append(a);return;}
  const link=gameLink(id),canvas=await qrCanvas(link);node.append(canvas);
  const a=el('a','game-link',link);a.href=link;a.target='_blank';a.rel='noopener';node.append(a);
  if(controls){const row=el('div','button-row');const copy=el('button','secondary','複製連結');copy.onclick=async()=>{try{await navigator.clipboard.writeText(link);copy.textContent='已複製';}catch{copy.textContent='請選取上方連結複製';}};
    const download=el('button','secondary','下載 QR PNG');download.onclick=()=>{const a=el('a');a.href=canvas.toDataURL('image/png');a.download='gideon-game-qr.png';a.click();};
    const zoom=el('button','secondary','放大 QR Code');zoom.onclick=()=>{const dialog=el('dialog','qr-dialog'),close=el('button','secondary','關閉');close.onclick=()=>{dialog.close();dialog.remove();};const image=el('img');image.src=canvas.toDataURL();image.alt='加入遊戲 QR Code';dialog.append(image,close);document.body.append(dialog);dialog.showModal();};row.append(copy,download,zoom);node.append(row);}
}
