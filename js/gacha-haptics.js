(() => {
  'use strict';
  let browserPending = false;
  function cancelFallback() {
    if (!browserPending) return;
    browserPending = false;
    try { navigator.vibrate?.(0); } catch {}
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelFallback(); });
  document.addEventListener('mushiverse:gacha-audio-close', cancelFallback);
  window.addEventListener('pagehide', cancelFallback);
  window.mushiverseGachaHaptic = kind => {
    if (!['light', 'medium', 'heavy'].includes(kind)) return;
    if (document.hidden || document.body.classList.contains('forceReduce') || document.body.classList.contains('mvGachaEco') ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
    try {
      const native = window.Capacitor?.Plugins?.MushiverseHaptics;
      if (native?.impact) void native.impact({kind}).catch(() => {});
      else browserPending = navigator.vibrate?.({light: 12, medium: 28, heavy: [40, 35, 65]}[kind]) === true;
    } catch { /* Optional feedback should never interrupt a result. */ }
  };
})();
