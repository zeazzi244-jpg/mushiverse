(() => {
  'use strict';
  window.mushiverseGachaHaptic = kind => {
    if (!['light', 'medium', 'heavy'].includes(kind)) return;
    if (document.hidden || document.body.classList.contains('forceReduce') ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    try {
      const native = window.Capacitor?.Plugins?.MushiverseHaptics;
      if (native?.impact) void native.impact({kind}).catch(() => {});
      else navigator.vibrate?.({light: 12, medium: 28, heavy: [40, 35, 65]}[kind]);
    } catch { /* Optional feedback should never interrupt a result. */ }
  };
})();
