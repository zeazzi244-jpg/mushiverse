/* A presentation-only event emitted after an existing reward is saved. */
(() => {
  'use strict';
  let burst, removal, context, cue, revision = 0;

  function clearBurst() {
    clearTimeout(removal);
    burst?.remove();
    burst = undefined;
  }

  function reduced() {
    return document.body.classList.contains('forceReduce') ||
      document.body.classList.contains('mvGachaEco') ||
      !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }

  function visual() {
    clearBurst();
    if (reduced()) return;
    const anchor = document.getElementById('mv77Claim')?.getBoundingClientRect();
    const hasOrigin = anchor?.width > 0 && anchor.height > 0;
    const x = hasOrigin ? Math.max(26,Math.min(window.innerWidth - 26,anchor.left + anchor.width / 2)) : window.innerWidth / 2;
    const y = hasOrigin ? Math.max(48,Math.min(window.innerHeight - 26,anchor.top + anchor.height / 2)) : window.innerHeight / 2;
    const layer = document.createElement('span');
    layer.className = 'mvCoinBurst';
    layer.setAttribute('aria-hidden','true');
    layer.style.setProperty('--mvX',x+'px');
    layer.style.setProperty('--mvY',y+'px');
    const coin = document.createElement('span');
    coin.className = 'mvCoinBurstCoin';
    layer.append(coin);
    for (let i = 0; i < 12; i++) {
      const spark = document.createElement('span');
      const angle = i * (2 * Math.PI / 12);
      const distance = 40 + (i % 3) * 12;
      spark.className = 'mvCoinSpark';
      spark.style.setProperty('--mvDX',Math.round(Math.cos(angle)*distance)+'px');
      spark.style.setProperty('--mvDY',Math.round(Math.sin(angle)*distance - 26)+'px');
      spark.style.setProperty('--mvHue',String((i % 6)*52));
      layer.append(spark);
    }
    burst = layer;
    document.body.append(layer);
    removal = setTimeout(clearBurst,850);
  }

  function soundLevel() {
    try {
      if (localStorage.getItem('mushiverse-tap-sounds-enabled') === 'false' ||
          localStorage.getItem('mushiverse-gacha-mute') === 'true') return 0;
      const stored = localStorage.getItem('mushiverse-gacha-volume');
      const level = stored === null ? .35 : Number(stored);
      return Math.max(0,Math.min(.6,Number.isFinite(level) ? level : .35));
    } catch { return 0; }
  }

  function stopSound() {
    revision++;
    if (!cue) return;
    for (const node of cue) {
      try { node.stop?.(); } catch {}
      try { node.disconnect(); } catch {}
    }
    cue = undefined;
  }

  function sound() {
    stopSound();
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context || !soundLevel()) return;
    try {
      if (!context || context.state === 'closed') context = new Context();
      const id = revision;
      const play = () => {
        const level = soundLevel();
        if (!level || document.hidden || id !== revision || context.state !== 'running') return;
        const time = context.currentTime + .018;
        const nodes = [];
        cue = nodes;
        try {
          [659.25, 880, 1174.66].forEach((frequency,index) => {
            const note = context.createOscillator();
            const gain = context.createGain();
            nodes.push(note,gain);
            const start = time + index * .059, end = start + .17;
            note.type = 'sine';
            note.frequency.setValueAtTime(frequency,start);
            gain.gain.setValueAtTime(.0001,start);
            gain.gain.exponentialRampToValueAtTime(.1 * level,start + .013);
            gain.gain.exponentialRampToValueAtTime(.0001,end);
            note.connect(gain);
            gain.connect(context.destination);
            note.onended = () => {
              try { note.disconnect(); gain.disconnect(); } catch {}
              if (index === 2 && cue === nodes) cue = undefined;
            };
            note.start(start);
            note.stop(end);
          });
        } catch { stopSound(); }
      };
      if (context.state === 'running') play();
      else void Promise.resolve(context.resume()).then(play).catch(() => {});
    } catch { stopSound(); }
  }

  function clear() { clearBurst(); stopSound(); }
  document.addEventListener('mushiverse:coin-reward', () => {
    if (document.hidden) return;
    try { visual(); } catch { clearBurst(); }
    sound();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
  window.addEventListener('pagehide',clear);
  window.addEventListener('storage',() => { if (!soundLevel()) stopSound(); });
})();
