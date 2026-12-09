// Decorative only: no game state, timers, network requests or pointer handlers.
export function initSnow(){
  const canvas=document.getElementById('christmas-snow'),toggle=document.getElementById('snow-toggle');
  if(!canvas||!toggle)return;
  const context=canvas.getContext('2d');
  if(!context){toggle.checked=false;toggle.disabled=true;return;}
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),key='gideon-tv-snow';
  let requested=true;try{requested=localStorage.getItem(key)!=='off';}catch{}
  let width=0,height=0,flakes=[],frame=0,last=0,speed=1;
  function makeFlake(randomY=true){return {x:Math.random()*width,y:randomY?Math.random()*height:-12,r:1+Math.random()*2.3,speed:10+Math.random()*18,drift:3+Math.random()*9,phase:Math.random()*Math.PI*2,alpha:.16+Math.random()*.22};}
  function resize(){
    width=innerWidth;height=innerHeight;
    const ratio=Math.min(devicePixelRatio||1,1.5);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);context.setTransform(ratio,0,0,ratio,0,0);
    flakes=Array.from({length:Math.min(80,Math.max(24,Math.round(width/36)))},()=>makeFlake());
    last=0;
  }
  function draw(now){
    frame=0;
    if(document.hidden||!toggle.checked)return;
    if(last && now-last<1000/30){frame=requestAnimationFrame(draw);return;}
    const seconds=last?Math.min((now-last)/1000,.08):0;last=now;
    context.clearRect(0,0,width,height);
    for(const flake of flakes){
      flake.y+=flake.speed*seconds*speed;flake.x+=Math.sin(now/4200+flake.phase)*flake.drift*seconds*speed;
      if(flake.y>height+10){Object.assign(flake,makeFlake(false));}
      if(flake.x<-10)flake.x=width+5;if(flake.x>width+10)flake.x=-5;
      context.beginPath();context.arc(flake.x,flake.y,flake.r,0,Math.PI*2);context.fillStyle=`rgba(229,241,255,${flake.alpha})`;context.fill();
    }
    frame=requestAnimationFrame(draw);
  }
  function sync(){
    if(frame)cancelAnimationFrame(frame);frame=0;last=0;
    toggle.checked=requested&&!reduced.matches;toggle.disabled=reduced.matches;
    toggle.title=reduced.matches?'依裝置的減少動態設定，已暫停飄雪':'控制這台電視；主持人調整時會同步更新';
    canvas.dataset.snowSpeed=String(speed);canvas.dataset.snowEnabled=String(toggle.checked);
    canvas.hidden=!toggle.checked;context.clearRect(0,0,width,height);
    if(toggle.checked&&!document.hidden)frame=requestAnimationFrame(draw);
  }
  toggle.addEventListener('change',()=>{requested=toggle.checked;try{localStorage.setItem(key,requested?'on':'off');}catch{}sync();});
  reduced.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('pagehide',()=>{if(frame)cancelAnimationFrame(frame);frame=0;});
  window.addEventListener('pageshow',sync);
  window.addEventListener('resize',resize);
  resize();sync();
  return {applySettings(settings){requested=settings.snowEnabled;speed=settings.snowSpeed;sync();}};
}
