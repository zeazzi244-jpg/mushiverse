/* Screen-specific, offline Web Audio ambience. No media requests or game-state access. */
(() => {
  'use strict';
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context || document.getElementById('mvScreenAmbienceStyle')) return;
  const key = 'mushiverse-screen-ambience';
  const copy = {
    ja:'背景音', en:'Background audio', ko:'배경음', 'zh-Hans':'背景音', 'zh-Hant':'背景音',
    es:'Sonido ambiental', fr:'Ambiance sonore', de:'Hintergrundklang'
  };
  const scenes = new Map([['gacha','gacha'],['post','record'],['map','map']]);
  const buttons = [];
  const buffers = new Map();
  let enabled = saved(), context, current, fading, draw = false, pageHidden = false, unlock;
  const duration = 12, sampleRate = 22050;
  const tau = 2 * Math.PI;
  const hz = note => 440 * 2 ** ((note - 69) / 12);
  const scores = {
    gacha: [[0.7,45],[2.1,57],[3.4,64],[4.6,69],[6.6,48],[8.1,60],[9.3,67],[10.2,72]],
    record: [[0.6,60],[1.7,64],[3.2,67],[4.5,71],[6.5,55],[7.8,62],[9.1,69],[10.5,67]],
    map: [[1.4,79],[1.62,82],[5.1,77],[5.3,79],[8.2,81],[8.43,84],[10.4,76]]
  };

  function saved() {
    try { return localStorage.getItem(key) === 'true'; } catch { return false; }
  }

  function soundFor(scene) {
    if (buffers.has(scene)) return buffers.get(scene);
    const buffer = context.createBuffer(1, duration * sampleRate, sampleRate);
    const samples = buffer.getChannelData(0);
    const notes = scores[scene].map(([start,note]) => [start,hz(note)]);
    let seed = 246813579, wind = 0;
    for (let i = 0; i < samples.length; i++) {
      const time = i / sampleRate;
      const edge = Math.min(1, time / .24, (duration - time) / .24);
      let value = 0;
      if (scene === 'gacha') {
        value = .12 * (Math.sin(tau * 55 * time) + .34 * Math.sin(tau * 82.5 * time))
          * (.7 + .3 * Math.sin(tau * time / 6));
      } else if (scene === 'map') {
        seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
        wind = .94 * wind + .06 * (seed / 2147483648 - 1);
        value = wind * (.38 + .12 * Math.sin(tau * time / 6));
      }
      for (const [start, frequency] of notes) {
        const t = time - start;
        if (t < 0 || t > (scene === 'map' ? .23 : 1.45)) continue;
        if (scene === 'map') {
          const envelope = Math.sin(Math.PI * t / .23) ** 2;
          value += .11 * envelope * Math.sin(tau * (frequency * t + 440 * t * t + .09 * Math.sin(tau * 18 * t)));
        } else {
          const envelope = Math.min(1, t / .045, (1.45 - t) / .12) * Math.exp(-t * (scene === 'record' ? 3.7 : 2.5));
          const overtone = scene === 'gacha' ? 2.76 : 2;
          value += .22 * envelope * (Math.sin(tau * frequency * t) + .23 * Math.sin(tau * frequency * overtone * t));
        }
      }
      samples[i] = value * edge;
    }
    buffers.set(scene, buffer);
    return buffer;
  }

  function release(channel) {
    try { channel.source.disconnect(); } catch {}
    try { channel.gain.disconnect(); } catch {}
    if (fading === channel) fading = undefined;
    if (current === channel) current = undefined;
  }

  function silence() {
    for (const channel of [fading,current]) {
      if (!channel) continue;
      try { channel.source.stop(); } catch {}
      release(channel);
    }
  }

  function wanted() {
    const screen = document.body.dataset.screen;
    if (!enabled || draw || pageHidden || document.hidden ||
        (screen !== 'gacha' && document.body.classList.contains('mv128Kids'))) return undefined;
    return scenes.get(screen);
  }

  function sync() {
    if (!wanted()) { silence(); return; }
    if (context?.state !== 'running' || current?.scene === wanted()) return;
    const scene = wanted(), time = context.currentTime;
    try {
      if (fading) {
        try { fading.source.stop(); } catch {}
        release(fading);
      }
      if (current) {
        const previous = current;
        current = undefined;
        fading = previous;
        previous.gain.gain.cancelScheduledValues(time);
        previous.gain.gain.setTargetAtTime(0,time,.045);
        previous.source.stop(time + .22);
      }
      const source = context.createBufferSource();
      const gain = context.createGain();
      current = {scene, source, gain};
      const channel = current;
      source.onended = () => release(channel);
      source.buffer = soundFor(scene);
      source.loop = true;
      gain.gain.setValueAtTime(0,time);
      gain.gain.linearRampToValueAtTime(scene === 'gacha' ? .26 : .30,time + .26);
      source.connect(gain);
      gain.connect(context.destination);
      source.start();
    } catch { silence(); /* Optional audio must not affect navigation. */ }
  }

  function startFromGesture(event) {
    if (!event.isTrusted || !wanted()) return;
    try {
      if (context?.state === 'closed') { context = undefined; buffers.clear(); }
      if (!context) {
        context = new Context();
        context.onstatechange = () => { if (context?.state === 'running') sync(); else silence(); };
      }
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
        if (enabled) startFromGesture(event); else silence();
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
    document.addEventListener('click',startFromGesture);
    document.addEventListener('mushiverse:language-changed',paint);
    document.addEventListener('mushiverse:gacha-audio-start',() => { draw = true; silence(); });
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
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',mount,{once:true}); else mount();
})();
