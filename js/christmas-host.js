import {displaySettingsChannel,normalizeDisplaySettings} from './display-settings.js?v=20261210-32';
let initialized=false;
export async function initChristmasHost(demo){
  if(initialized)return;initialized=true;
  const panel=document.createElement('section');panel.className='card snow-controls';
  panel.innerHTML='<h2>❄ 電視飄雪</h2><label class="snow-enable"><input id="host-snow-enabled" type="checkbox" disabled>開啟 TV 背景飄雪</label><div class="snow-speed-heading"><label for="host-snow-speed">飄雪速度</label><output id="host-snow-value" for="host-snow-speed">1.0 倍</output></div><input id="host-snow-speed" type="range" min="0.3" max="2.5" step="0.1" value="1" disabled aria-describedby="snow-help"><div class="snow-speed-labels"><span>慢慢飄 · 0.3 倍</span><span>快速飄 · 2.5 倍</span></div><p id="snow-help" class="privacy">左右拉動就會同步到所有電視，不用按儲存。手機畫面保持靜態；電視若設定「減少動態」，仍會暫停飄雪。</p><p id="snow-status" role="status" aria-live="polite">正在讀取飄雪設定…</p>';
  document.getElementById('workspace').prepend(panel);
  const enabled=panel.querySelector('#host-snow-enabled'),slider=panel.querySelector('#host-snow-speed'),value=panel.querySelector('#host-snow-value'),status=panel.querySelector('#snow-status');
  let channel,settings=normalizeDisplaySettings(null),online=false,loaded=false,saving=false,pending={},timer,error='';
  function paint(){
    const shown={...settings,...pending};enabled.checked=shown.snowEnabled;slider.value=String(shown.snowSpeed);
    value.textContent=`${shown.snowSpeed.toFixed(1)} 倍`;slider.setAttribute('aria-valuetext',`飄雪速度 ${shown.snowSpeed.toFixed(1)} 倍`);
    enabled.disabled=!online||!loaded;slider.disabled=!online||!loaded||!shown.snowEnabled;
    status.textContent=error || (!online?'目前離線，連線恢復後才能調整。':!loaded?'正在讀取飄雪設定…':saving||Object.keys(pending).length?'正在同步飄雪設定…':`電視飄雪${settings.snowEnabled?'已開啟':'已關閉'} · ${settings.snowSpeed.toFixed(1)} 倍`);
  }
  async function flush(){
    clearTimeout(timer);if(saving||!online||!Object.keys(pending).length)return;
    saving=true;error='';
    try{
      while(online&&Object.keys(pending).length){
        const patch=pending;pending={};const next={...settings,...patch};
        settings=next;paint();await channel.save(next);
      }
    }catch(e){error='飄雪設定未儲存，請再調整一次：'+e.message;}
    finally{saving=false;paint();}
  }
  function queue(patch,immediate){pending={...pending,...patch};error='';paint();clearTimeout(timer);if(immediate)flush();else timer=setTimeout(flush,250);}
  enabled.addEventListener('change',()=>queue({snowEnabled:enabled.checked},true));
  slider.addEventListener('input',()=>queue({snowSpeed:Number(slider.value)},false));
  slider.addEventListener('change',flush);
  try{
    channel=await displaySettingsChannel('host',demo);
    channel.connected(on=>{online=on;paint();if(on)flush();});
    channel.watch(raw=>{settings=normalizeDisplaySettings(raw);loaded=true;error='';paint();},e=>{error='讀取飄雪設定失敗：'+e.message;paint();});
  }catch(e){error='無法連接飄雪控制：'+e.message;paint();}
}
