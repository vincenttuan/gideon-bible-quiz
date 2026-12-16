// Shared tap feedback. Never changes navigation, authentication or game actions.
(() => {
  const installed=Symbol.for('gideon.buttonHaptics');
  if(document[installed])return;
  document[installed]=true;
  function feedback(event,selector){
    // Click fires after a completed tap, so scrolling past a button does not buzz.
    if(!event.isTrusted || document.hidden || (event.button!==undefined && event.button!==0))return;
    const control=event.target?.closest?.(selector);
    if(!control || control.matches(':disabled') || control.closest('[aria-disabled="true"], [inert]'))return;
    try{
      if(typeof navigator.vibrate==='function')navigator.vibrate(30);
    }catch{/* Unsupported or blocked vibration must never interrupt the action. */}
  }
  // Delegation also covers controls added later (answers, approval and history).
  document.addEventListener('click',event=>feedback(event,
    'button, [role="button"], a[href], input[type="button"], input[type="submit"], input[type="reset"], input[type="file"], input[type="checkbox"], input[type="radio"], summary'),{capture:true});
  // Commit only: no pulses for every slider movement, no duplicate click/change.
  document.addEventListener('change',event=>feedback(event,'select, input[type="range"]'),{capture:true});
})();
