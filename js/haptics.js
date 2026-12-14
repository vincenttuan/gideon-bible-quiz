// Shared tap feedback. Never changes navigation, authentication or game actions.
(() => {
  const installed=Symbol.for('gideon.buttonHaptics');
  if(document[installed])return;
  document[installed]=true;
  document.addEventListener('click',event=>{
    // Click fires after a completed tap, so scrolling past a button does not buzz.
    if(!event.isTrusted || document.hidden || (event.button!==undefined && event.button!==0))return;
    const control=event.target?.closest?.('button, [role="button"], a[href], input[type="button"], input[type="submit"], input[type="reset"], input[type="checkbox"], input[type="radio"], summary');
    if(!control || control.matches(':disabled') || control.closest('[aria-disabled="true"], [inert]'))return;
    try{
      if(typeof navigator.vibrate==='function')navigator.vibrate(30);
    }catch{/* Unsupported or blocked vibration must never interrupt the action. */}
  },{capture:true});
})();
