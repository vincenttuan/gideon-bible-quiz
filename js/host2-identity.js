// Chooses a verified host session or the existing anonymous approval flow.
// Actual permissions remain enforced by Firebase rules, never by this mode.
export function createHost2Identity({googleAuth,onChecking,onGoogle,onApproval,onError=()=>{}}){
  let context,stop,revision=0,disposed=false;
  async function refresh(user){
    const ticket=++revision,isCurrent=()=>!disposed&&ticket===revision;
    onChecking();
    try{
      const allowed=await googleAuth.isAdmin();
      if(!isCurrent())return;
      if(allowed&&user?.uid===context.auth.currentUser?.uid){
        await onGoogle(context,isCurrent);
      }else await onApproval(isCurrent);
    }catch(error){
      if(!isCurrent())return;
      await onApproval(isCurrent);
      if(isCurrent())onError(error);
    }
  }
  async function start(){
    try{
      context=await googleAuth.prepare();
      if(disposed)return;
      stop=context.authSdk.onIdTokenChanged(context.auth,user=>{
        refresh(user).catch(error=>{if(!disposed)onError(error);});
      });
      return context;
    }catch(error){
      if(disposed)return;
      const ticket=++revision,isCurrent=()=>!disposed&&ticket===revision;
      onChecking();await onApproval(isCurrent);
      if(isCurrent())onError(error);
    }
  }
  // No await before opening the popup: preserve the tap's user activation.
  function login(){return googleAuth.hostLogin();}
  function dispose(){disposed=true;++revision;stop?.();}
  return {start,login,dispose};
}
