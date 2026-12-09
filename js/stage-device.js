import {stageChannel,validStageCommand} from './stage-control.js?v=20261209-30';
const bridge=window.chrome?.webview;
if(bridge){
  let channel,online=false,lastStatus={mode:'closed',screens:0,commandId:'',version:'1.0.0'},writing=false,dirty=false;
  async function report(){
    dirty=true;if(!channel||!online||writing)return;
    writing=true;
    try{while(dirty&&online){dirty=false;await channel.report(lastStatus);}}
    catch(e){console.error('舞台回報失敗',e);bridge.postMessage({type:'diagnostic',message:'status: '+e.message});}
    finally{writing=false;}
  }
  bridge.addEventListener('message',e=>{const d=e.data;if(d?.type==='status'&&['show','black','closed','hidden'].includes(d.mode)){lastStatus={mode:d.mode,screens:d.screens,commandId:d.commandId,version:d.version};report();}});
  async function init(){
    try{
      channel=await stageChannel('device',new URLSearchParams(location.search).get('mode')==='demo');
      channel.connected(value=>{online=value;bridge.postMessage({type:'connection',online});if(online)report();});
      channel.watchCommand(command=>{if(validStageCommand(command,channel.now()))bridge.postMessage({type:'command',action:command.action,id:command.id});},e=>{bridge.postMessage({type:'diagnostic',message:'watch: '+e.message});bridge.postMessage({type:'connection',online:false});setTimeout(()=>location.reload(),5000);});
      bridge.postMessage({type:'ready'});
      setInterval(report,20000);
      window.addEventListener('pagehide',()=>channel.offline().catch(()=>{}));
    }catch(e){console.error(e);bridge.postMessage({type:'connection',online:false});setTimeout(()=>location.reload(),10000);}
  }
  init();
}
