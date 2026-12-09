import {canAnswer,deadline} from './round-control.js?v=20261209-24';

// A semantic screen key ignores scores, answer updates and ticking seconds.
export function playerDestination({gameId,state,joined,online=true,blocked=false,loadingOwn=false,now=Date.now()}) {
  const base=[gameId || '',state?.resetVersion || 0,state?.currentQuestion?.id || ''].join(':');
  const view=(phase,target)=>({key:`${base}:${phase}`,target});
  if(!online)return view('offline','network-panel');
  if(!state)return view('loading','loading');
  if(blocked)return view('blocked','disconnected');
  if(state.status==='FINISHED')return view('finished','finished');
  if(!joined)return view('joining','disconnected');
  if(state.status==='WAITING')return view('ready','ready-circle');
  if(loadingOwn)return null;
  if(state.status==='ANSWER_REVEALED')return view('revealed','reveal');
  if(!canAnswer(state,now))return view('closed','round');
  if(deadline(state)!==null)return view(`countdown:${state.autoCloseStartedAt}`,'countdown');
  return view('question','question');
}

export function createPlayerNavigator({schedule,cancel,move}) {
  let applied=null,pending=null,frame=null;
  return {
    sync(destination){
      if(pending && destination?.key===pending.key)return;
      if(frame!==null)cancel(frame);
      frame=null;pending=null;
      if(!destination || destination.key===applied)return;
      pending=destination;
      frame=schedule(()=>{frame=null;const next=pending;pending=null;if(next && move(next.target)!==false)applied=next.key;});
    },
    reset(){if(frame!==null)cancel(frame);frame=null;pending=null;applied=null;}
  };
}
