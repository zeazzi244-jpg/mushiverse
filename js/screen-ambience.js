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
  const beat = 60 / 108, bars = 8, sampleRate = 12000;
  const tau = 2 * Math.PI;
  const hz = note => 440 * 2 ** ((note - 69) / 12);
  // Capsule Carousel: an original, lightly swung toy-machine tune.
  // Each phrase is [offset in beats, MIDI note, length in seconds].
  const score = [
    [48, [60,64,67], [[0,72,.24],[.6,76,.23],[1.22,79,.23],[2,76,.28],[2.62,72,.24],[3.23,69,.22]]],
    [43, [59,62,67], [[0,71,.28],[.62,74,.21],[1.25,77,.24],[2,79,.45],[3.38,74,.26]]],
    [45, [60,64,69], [[0,72,.23],[.6,76,.23],[1.22,81,.25],[2,79,.32],[2.68,76,.26],[3.38,72,.25]]],
    [40, [62,64,68], [[0,71,.28],[.57,68,.22],[1.25,64,.23],[2,68,.29],[2.65,71,.24],[3.35,76,.24]]],
    [41, [60,65,69], [[0,77,.23],[.56,81,.22],[1.18,84,.24],[2,81,.29],[2.65,77,.24],[3.26,76,.22]]],
    [42, [60,63,69], [[0,75,.23],[.61,72,.21],[1.21,69,.23],[2,72,.33],[2.65,75,.24],[3.33,78,.27]]],
    [43, [59,62,67], [[0,79,.24],[.6,74,.22],[1.25,71,.22],[2,74,.25],[2.65,77,.27],[3.33,74,.26]]],
    [48, [60,64,67], [[0,72,.44],[1.25,67,.25],[2,64,.24],[2.67,67,.24],[3.33,71,.24]]]
  ];

  function saved() {
    try { return localStorage.getItem(key) !== 'false'; } catch { return true; }
  }

  function soundtrack() {
    if (buffer) return buffer;
    // Mix pitched voices only. No wind, rustle, noise generator, or external audio.
    const track = context.createBuffer(2, Math.round(bars * 4 * beat * sampleRate), sampleRate);
    const left = track.getChannelData(0), right = track.getChannelData(1);
    const frames = left.length;
    const lead = [[1,1],[2,.22],[3,.055]], bass = [[1,1],[2,.23]];
    const keys = [[1,1],[2,.11]], bell = [[1,1],[2.5,.10]];
    const taps = [[1,1],[1.5,.15]], drum = [[1,1],[2,.15]];
    const fadeIn = Math.round(.015 * sampleRate);
    const fadeOut = Math.round(.032 * sampleRate);
    function mix(at, freq, length, volume, pan, partials, decay) {
      const start = Math.round(at * beat * sampleRate);
      const count = Math.round(length * sampleRate);
      const angle = tau * freq / sampleRate;
      const l = Math.sqrt((1-pan)/2), r = Math.sqrt((1+pan)/2);
      const falloff = Math.exp(-decay / sampleRate);
      for (let i = 0, amp = volume; i < count; i++, amp *= falloff) {
        const edge = Math.min(1, i / fadeIn, (count - 1 - i) / fadeOut);
        const phase = angle * i;
        let voice = 0;
        for (const [multiple, gain] of partials) voice += gain * Math.sin(phase * multiple);
        const value = voice * amp * edge;
        const frame = (start + i) % frames;
        left[frame] += value * l;
        right[frame] += value * r;
      }
    }
    for (const [bar, [root, chord, melody]] of score.entries()) {
      const start = bar * 4;
      for (const [index, [offset, note, hold]] of melody.entries()) {
        mix(start + offset, hz(note), hold, index === 0 ? .25 : .20, -.10, lead, 8.2);
        mix(start + offset + .27, hz(note), .145, .031, .38, lead, 15);
      }
      for (const [offset, note, hold] of [[0,root,.29],[1.35,root+12,.18],[2,root+7,.26],[3.35,root+12,.17]]) {
        mix(start + offset, hz(note), hold, .18, 0, bass, 9);
      }
      for (const offset of [.64,1.88,2.64,3.77]) {
        for (const [index, note] of chord.entries()) {
          mix(start + offset + index / 38, hz(note), .17, .062, index % 2 ? -.33 : .35, keys, 14);
        }
      }
      // A small high-to-low glass motif evokes a rolling capsule without noise.
      if (bar % 2 === 1) {
        for (const [offset, note] of [[2.75,chord[2]+24],[2.92,chord[1]+24],[3.08,chord[0]+24]]) {
          mix(start + offset, hz(note), .15, .054, .34, bell, 15);
        }
      }
      for (const offset of [0,2]) mix(start + offset, 68, .13, .13, 0, drum, 20);
      for (const offset of [1,1.64,3,3.64]) mix(start + offset, 510, .067, .053, .20, taps, 33);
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
