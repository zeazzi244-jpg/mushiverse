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
  const beat = 60 / 112, bars = 8, sampleRate = 12000;
  const tau = 2 * Math.PI;
  const hz = note => 440 * 2 ** ((note - 69) / 12);
  // Forest Parade: an original, relaxed eight-bar game loop.
  // Each phrase is [offset in beats, MIDI note, length in seconds].
  const score = [
    [50, [57,61,64,66], [[0,69,.39],[1,66,.21],[1.5,69,.22],[2.25,73,.41],[3.25,76,.30]]],
    [49, [57,61,64,71], [[0,76,.35],[.75,73,.22],[1.5,71,.29],[2.5,69,.53]]],
    [47, [57,59,62,66], [[0,66,.36],[.75,69,.24],[1.5,71,.27],[2.25,74,.39],[3.5,73,.20]]],
    [43, [55,59,62,66], [[0,71,.54],[1.5,69,.24],[2.25,67,.37],[3.25,66,.22]]],
    [40, [55,59,62,66], [[.5,64,.26],[1,67,.29],[1.75,71,.37],[2.75,74,.38],[3.5,72,.24]]],
    [43, [57,59,62,67], [[0,71,.37],[.75,74,.28],[1.5,79,.42],[2.75,78,.44]]],
    [45, [55,59,61,64], [[0,76,.37],[.75,73,.29],[1.5,69,.29],[2.25,71,.33],[3.25,73,.30]]],
    [50, [57,61,64,66], [[0,74,.58],[1.5,69,.29],[2.25,66,.31],[3.5,64,.23]]]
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
    const lead = [[1,1],[2,.17],[3,.035]], bass = [[1,1],[2,.19]];
    const keys = [[1,1],[2,.085]], bell = [[1,1],[2.5,.09]];
    const taps = [[1,1],[1.5,.22]], drum = [[1,1],[2,.15]];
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
      for (const [offset, note, hold] of melody) {
        mix(start + offset, hz(note), hold, .23, -.09, lead, 5.7);
        mix(start + offset + .5, hz(note), .27, .035, .39, lead, 10);
      }
      for (const [offset, note, hold] of [[0,root,.44],[1.5,root+12,.24],[2.5,root,.32],[3.5,root+12,.23]]) {
        mix(start + offset, hz(note), hold, .15, 0, bass, 7);
      }
      for (const offset of [.5,2.25]) {
        for (const [index, note] of chord.entries()) {
          mix(start + offset + index / 21, hz(note), .46, .052, index % 2 ? -.33 : .35, keys, 5.4);
        }
      }
      if (bar % 2 === 1) mix(start + 3.25, hz(chord[1] + 12), .46, .055, .31, bell, 8);
      for (const offset of [0,2.5]) mix(start + offset, 66, .14, .12, 0, drum, 19);
      for (const offset of [1,3]) mix(start + offset, 640, .065, .039, .22, taps, 28);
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
