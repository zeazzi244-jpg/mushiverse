/* App-wide, offline original music. No media requests or game-state access. */
(() => {
  'use strict';
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context || document.getElementById('mvScreenAmbienceStyle')) return;
  const key = 'mushiverse-screen-ambience';
  const copy = {
    ja:'背景音', en:'Background audio', ko:'배경음', 'zh-Hans':'背景音', 'zh-Hant':'背景音',
    es:'Sonido ambiental', fr:'Ambiance sonore', de:'Hintergrundklang'
  };
  const buttons = [];
  let enabled = saved(), context, current, buffer, draw = false, pageHidden = false, unlock;
  const beat = 60 / 160, bars = 8, sampleRate = 16000;
  const tau = 2 * Math.PI;
  const hz = note => 440 * 2 ** ((note - 69) / 12);
  // Beetle Hop: an original, eight-bar loop. Times are in quarter-note beats.
  const score = [
    [48, [60,64,67], [[0,76],[.5,79],[1.25,84],[2,81],[3,79],[3.5,76]]],
    [55, [62,67,71], [[.25,74],[.75,79],[1.5,83],[2.5,86],[3.25,83]]],
    [57, [60,64,69], [[0,81],[.75,84],[1.5,88],[2.25,84],[3,81],[3.5,79]]],
    [53, [60,65,69], [[0,77],[.5,81],[1.25,84],[2,81],[3,77]]],
    [52, [60,64,67], [[0,79],[.5,76],[1.25,79],[2,84],[2.75,86],[3.5,84]]],
    [50, [60,65,69], [[0,81],[.75,77],[1.5,74],[2.25,77],[3,81]]],
    [53, [60,65,69], [[0,84],[.5,81],[1.25,77],[2,79],[3,81],[3.5,84]]],
    [55, [62,67,71], [[0,83],[.5,86],[1.25,83],[2,79],[2.75,74],[3.5,76]]]
  ];

  function saved() {
    try { return localStorage.getItem(key) !== 'false'; } catch { return true; }
  }

  function soundtrack() {
    if (buffer) return buffer;
    // Mix pitched voices only. No wind, rustle, noise generator, or external audio.
    const track = context.createBuffer(2, bars * 4 * beat * sampleRate, sampleRate);
    const left = track.getChannelData(0), right = track.getChannelData(1);
    const frames = left.length;
    const mallet = [[1,1],[2,.12],[3,.035]], bass = [[1,1],[2,.23]];
    const keys = [[1,1],[2,.18]], tick = [[1,1],[1.5,.25]], drum = [[1,1],[2,.16]];
    function mix(at, freq, length, volume, pan, partials, decay) {
      const start = Math.round(at * beat * sampleRate);
      const count = Math.round(length * sampleRate);
      const angle = tau * freq / sampleRate;
      const l = Math.sqrt((1-pan)/2), r = Math.sqrt((1+pan)/2);
      const attack = Math.round(.008 * sampleRate);
      const tail = Math.round(.018 * sampleRate);
      for (let i = 0; i < count; i++) {
        const edge = Math.min(1, i / attack, (count - 1 - i) / tail);
        const phase = angle * i;
        let voice = 0;
        for (const [multiple, gain] of partials) voice += gain * Math.sin(phase * multiple);
        const value = voice * volume * edge * Math.exp(-decay * i / sampleRate);
        const frame = (start + i) % frames;
        left[frame] += value * l;
        right[frame] += value * r;
      }
    }
    for (const [bar, [root, chord, melody]] of score.entries()) {
      const start = bar * 4;
      for (const [offset, note] of melody) {
        mix(start + offset, hz(note), .24, .23, -.16, mallet, 12);
        mix(start + offset + .375, hz(note), .17, .038, .37, mallet, 18);
      }
      for (const [offset, note] of [[0,root],[1.5,root+12],[2,root],[3.25,root+7]]) {
        mix(start + offset, hz(note), .23, .15, 0, bass, 10);
      }
      for (const offset of [.5,1.75,2.5,3.75]) {
        for (const [index, note] of chord.entries()) {
          mix(start + offset + index / 28, hz(note), .16, .045, .23, keys, 19);
        }
      }
      for (const offset of [0,2]) mix(start + offset, 72, .105, .102, 0, drum, 24);
      for (const offset of [1,3]) mix(start + offset, 790, .045, .041, .22, tick, 45);
    }
    buffer = track;
    return buffer;
  }

  function release(channel) {
    try { channel.source.disconnect(); } catch {}
    try { channel.gain.disconnect(); } catch {}
    if (current === channel) current = undefined;
  }

  function silence() {
    if (!current) return;
    const channel = current;
    try { channel.source.stop(); } catch {}
    release(channel);
  }

  function wanted() {
    return enabled && !pageHidden && !document.hidden &&
      (!document.body.classList.contains('mv128Kids') || document.body.dataset.screen === 'gacha');
  }

  function sync() {
    if (!wanted()) { silence(); return; }
    if (context?.state !== 'running' || (draw && !current)) return;
    const time = context.currentTime;
    const level = draw ? 0 : .28;
    try {
      if (current) {
        if (current.level !== level) {
          current.gain.gain.cancelScheduledValues(time);
          if (draw) current.gain.gain.setTargetAtTime(0,time,.012);
          else current.gain.gain.setTargetAtTime(level,time,.07);
          current.level = level;
        }
        return;
      }
      const source = context.createBufferSource();
      const gain = context.createGain();
      const channel = current = {source, gain, level};
      source.onended = () => release(channel);
      source.buffer = soundtrack();
      source.loop = true;
      gain.gain.setValueAtTime(0,time);
      gain.gain.linearRampToValueAtTime(level,time + .26);
      source.connect(gain);
      gain.connect(context.destination);
      source.start();
    } catch { silence(); /* Optional audio must not affect navigation. */ }
  }

  function prepareContext() {
    if (context?.state === 'closed') { context = undefined; buffer = undefined; }
    if (!context) {
      context = new Context();
      context.onstatechange = () => { if (context?.state === 'running') sync(); else silence(); };
    }
  }

  function startAtLaunch() {
    if (!wanted()) return;
    try {
      // Native WebViews may permit audio at launch; standard browsers may not.
      if (!window.Capacitor?.isNativePlatform?.() &&
          window.navigator?.getAutoplayPolicy?.('audiocontext') !== 'allowed') return;
      prepareContext();
      sync();
      // Don't request a gesture-free resume: it can remain pending on iOS.
    } catch { /* Optional audio must not block launch. */ }
  }

  function startFromGesture(event) {
    if (!event.isTrusted || !wanted() || draw ||
        event.target?.closest?.('.mvScreenAmbience')) return;
    unlockFromGesture();
  }

  function unlockFromGesture() {
    try {
      prepareContext();
      if (context.state === 'running') { sync(); return; }
      if (!unlock) unlock = Promise.resolve(context.resume()).then(sync).catch(() => {}).finally(() => { unlock = undefined; });
    } catch { /* Some iOS gestures cannot unlock audio. The next tap can retry. */ }
  }

  function paint() {
    const locale = typeof globalPreferredLanguage === 'function' ? globalPreferredLanguage() : document.documentElement.lang;
    for (const button of buttons) {
      button.lang = Object.hasOwn(copy,locale) ? locale : 'en';
      button.textContent = copy[button.lang];
      button.setAttribute('aria-pressed',String(enabled));
    }
  }

  const css = document.createElement('style');
  css.id = 'mvScreenAmbienceStyle';
  css.textContent = `
.mvScreenAmbience {display:block; min-height:44px; max-width:100%; margin:.55rem 0; padding:.45rem .75rem; border:1px solid #9dc3ac; border-radius:.7rem; color:#effcf3; background:#16382e; cursor:pointer}
.mvScreenAmbience[aria-pressed="true"] {color:#122a21; background:#d0efb9}
.mvScreenAmbience::before {content:"♫";margin-inline-end:.5em}
.mvScreenAmbience:focus-visible {outline:3px solid #f0cc79;outline-offset:3px}`;
  document.head.append(css);

  function mount() {
    for (const id of ['gacha','post','map','mvMembershipStatus']) {
      const section = document.getElementById(id);
      if (!section) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'mvScreenAmbience';
      button.addEventListener('click', event => {
        enabled = !enabled;
        try { localStorage.setItem(key,String(enabled)); } catch {}
        paint();
        if (enabled && event.isTrusted && wanted() && !draw) unlockFromGesture();
        else if (!enabled) silence();
      });
      const intro = section.querySelector(':scope > .mvSectionIntro');
      if (intro) intro.after(button); else section.prepend(button);
      buttons.push(button);
    }
    paint();
    new MutationObserver(() => {
      if (document.body.dataset.screen !== 'gacha') draw = false;
      sync();
    }).observe(document.body,{attributes:true,attributeFilter:['data-screen','class']});
    document.addEventListener('click',startFromGesture,{capture:true});
    document.addEventListener('mushiverse:language-changed',paint);
    document.addEventListener('mushiverse:gacha-audio-start',() => { draw = true; sync(); });
    document.addEventListener('mushiverse:gacha-audio-close',() => { draw = false; sync(); });
    document.addEventListener('visibilitychange',() => { if (document.hidden) silence(); else sync(); });
    window.addEventListener('pagehide',() => { pageHidden = true; silence(); });
    window.addEventListener('pageshow',() => { pageHidden = false; sync(); });
    window.addEventListener('storage',event => {
      if (event.key !== key && event.key !== null) return;
      enabled = saved();
      paint();
      sync();
    });
    startAtLaunch();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',mount,{once:true}); else mount();
})();
