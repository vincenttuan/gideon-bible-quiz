import {stageChannel,onlineStages,STAGE_MODES} from './stage-control.js?v=20261210-32';
let initialized=false;
export async function initStageHost(demo=false){
  if(initialized)return;initialized=true;
  const panel=document.createElement('section');panel.className='card stage-controls';
  panel.innerHTML='<h2>舞台電視遙控</h2><p>舞台電腦先開啟「基甸聖經遊戲電視控制.exe」，你就能用這支手機控制電視。</p><div class="button-row"><button type="button" data-stage="show">顯示電視</button><button type="button" data-stage="black" class="gold">電視黑幕</button><button type="button" data-stage="close" class="secondary">關閉電視視窗</button><button type="button" data-stage="reload" class="secondary">重新載入電視</button></div><p class="stage-status" role="status" aria-live="polite">正在連接舞台電腦…</p><p class="privacy">控制所有已連線的舞台電腦。黑幕／關閉電視不會停止作答；需要暫停時，請使用遊戲的停止作答按鈕。電腦端 EXE 必須保持開啟。</p>';
  document.getElementById('workspace').prepend(panel);
  const status=panel.querySelector('.stage-status'),buttons=[...panel.querySelectorAll('button')];
  let channel,devices={},connected=false,pending='',sending=false,error='',lastAction='';
  function paint(){
    const stages=onlineStages(devices,channel?.now()||Date.now());
    buttons.forEach(b=>b.disabled=!connected || !stages.length || sending);
    if(error){status.textContent=error;return;}
    if(!connected){status.textContent='手機目前離線，恢復連線後才能遙控電視。';return;}
    if(!stages.length){status.textContent='尚無舞台電腦連線。請先在舞台電腦開啟 EXE，並確認網路。';return;}
    const ack=pending?stages.filter(([,d])=>d.commandId===pending).length:0;
    status.textContent=`${stages.length} 台舞台電腦在線 · `+stages.map(([,d],i)=>`電腦 ${i+1}：${STAGE_MODES[d.mode]}（${d.screens} 個畫面）`).join('；')+(pending?` · ${lastAction}：${ack===stages.length?'已回報完成':`等待電腦回應 ${ack}/${stages.length}`}`:'');
  }
  buttons.forEach(button=>button.onclick=async()=>{
    sending=true;error='';lastAction=button.textContent;paint();
    try{pending=await channel.send(button.dataset.stage);}catch(e){error='電視指令未送達：'+e.message;}finally{sending=false;paint();}
  });
  paint();
  try{channel=await stageChannel('host',demo);channel.connected(value=>{connected=value;paint();});channel.watchDevices(value=>{devices=value||{};paint();},e=>{error='無法讀取舞台狀態：'+e.message;paint();});setInterval(paint,3000);}
  catch(e){error='無法連接舞台控制：'+e.message;paint();}
}
