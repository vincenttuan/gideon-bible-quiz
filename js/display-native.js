// Ordinary browsers keep their sound checkbox. The Windows controller owns
// desktop audio so hidden or secondary TVs never produce duplicate notes.
export function createDisplayAudio({bridge, checkbox, fallback}) {
  let enabled = false;
  if (bridge) {
    checkbox.disabled = true;
    checkbox.title = '音效由電腦上的電視控制程式管理';
    bridge.addEventListener('message', event => {
      if (event.data?.type !== 'stage-audio') return;
      enabled = event.data.enabled === true;
      checkbox.checked = enabled;
    });
    bridge.postMessage({type:'display-ready'});
  }
  return kind => {
    if (!bridge) return fallback(kind);
    if (enabled && ['open','reveal','finish'].includes(kind)) bridge.postMessage({type:'display-sound',kind});
  };
}
