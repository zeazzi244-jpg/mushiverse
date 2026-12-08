/* App-wide, offline Web Audio ambience. No media requests or game-state access. */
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
  const duration = 12, sampleRate = 16000;
  const tau = 2 * Math.PI;
  const hz = note => 440 * 2 ** ((note - 69) / 12);
  const score = [[0.6,60],[1.7,64],[3.2,67],[4.5,71],[6.5,55],[7.8,62],[9.1,69],[10.5,67]];

  function saved() {
    try { return localStorage.getItem(key) !== 'false'; } catch { return true; }
  }

  function soundtrack() {
    if (buffer) return buffer;
    // Reuse one locally generated loop: soft keys and a low forest breeze.
    const track = context.createBuffer(2, duration * sampleRate, sampleRate);
    const left = track.getChannelData(0), right = track.getChannelData(1);
    const end = left.length;
    let seed = 246813579, wind = 0, rustle = 0;
    for (let i = 0; i < end; i++) {
      const t = i / sampleRate;
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      wind = .95 * wind + .05 * noise;
      rustle = .79 * rustle + .21 * noise;
      const breeze = wind * (.12 + .06 * Math.sin(tau * t / 6));
      const foliage = .024 * (rustle - wind) * (.5 + .5 * Math.sin(tau * t / 4));
      left[i] = breeze + foliage;
      right[i] = breeze - foliage;
    }
    for (const [index, [start,note]] of score.entries()) {
      const pitch = hz(note);
      const pan = [-.24,.13,.31,-.12][index % 4];
      const l = Math.sqrt((1-pan)/2), r = Math.sqrt((1+pan)/2);
      const startFrame = Math.round(start * sampleRate);
      const echo = Math.round(.16 * sampleRate);
      const length = 1.45;
      for (let j = 0; j < length * sampleRate; j++) {
        const t = j / sampleRate;
        const envelope = Math.min(1, t / .041, (length-t)/.12) * Math.exp(-t * 3.7);
        const voice = .24 * envelope * (Math.sin(tau*pitch*t) + .23 * Math.sin(tau*pitch*2*t));
        const frame = startFrame+j;
        if (frame >= end) break;
        left[frame] += voice*l;
        right[frame] += voice*r;
        if (frame+echo < end) {
          left[frame+echo] += voice*r*.17;
          right[frame+echo] += voice*l*.17;
        }
      }
    }
    // Taper the two loop edges without walking a third pass over all samples.
    const taper = Math.floor(.20*sampleRate);
    for (let i=0; i<taper; i++) {
      const edge = i/taper;
      left[i] *= edge; right[i] *= edge;
      left[end-1-i] *= edge; right[end-1-i] *= edge;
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
          if (draw) current.gain.gain.setValueAtTime(0,time);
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
