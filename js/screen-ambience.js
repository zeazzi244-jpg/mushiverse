/* Offline original music: shared synth ambience plus the bundled gacha-only Bubble Pop track. No remote media or game-state access. */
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
  let enabled = saved(), context, current, buffer, draw = false, battle = false, pageHidden = false, unlock;
  const gachaTrack = 'assets/audio/gacha-bubble-pop.mp3';
  let gachaBuffer, gachaLoading, gachaUnavailable = false;
  const beat = 60 / 140, bars = 8, sampleRate = 12000;
  const tau = 2 * Math.PI;
  const hz = note => 440 * 2 ** ((note - 69) / 12);
  // Dark Metal x EDM: original eight-bar minor-key home/launch loop.
  // Heavy palm-muted guitar-like harmonics, sub bass and four-on-floor kick.
  // The gacha-only bundled track is deliberately unchanged.
  const score = [
    [40,[52,55,59],[[0,64,.26],[.75,67,.16],[1.5,64,.22],[2.5,62,.24],[3.25,59,.20]]],
    [40,[52,55,59],[[0,64,.22],[1,67,.18],[1.75,69,.28],[2.75,67,.23],[3.5,64,.17]]],
    [43,[55,59,62],[[0,67,.26],[.75,69,.18],[1.5,71,.26],[2.5,69,.22],[3.25,67,.20]]],
    [38,[50,53,57],[[0,62,.28],[1,65,.17],[1.75,69,.26],[2.75,65,.22],[3.5,62,.19]]],
    [36,[48,52,55],[[0,60,.25],[.75,64,.17],[1.5,67,.23],[2.5,72,.25],[3.25,67,.19]]],
    [38,[50,53,57],[[0,62,.25],[1,65,.18],[1.75,69,.25],[2.75,74,.20],[3.5,69,.16]]],
    [43,[55,59,62],[[0,67,.25],[.75,71,.18],[1.5,74,.27],[2.5,71,.21],[3.25,67,.19]]],
    [40,[52,55,59],[[0,76,.29],[1,74,.18],[1.75,71,.23],[2.75,67,.24],[3.5,64,.19]]]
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
    const lead = [[1,1],[2,.72],[3,.43],[4,.23],[5,.12]], bass = [[1,1],[2,.42],[3,.14]];
    const keys = [[1,1],[2,.62],[3,.30],[4,.14]], rim = [[1,1],[1.61,.24]];
    const taps = [[1,1],[1.5,.28],[2.2,.12]], drum = [[1,1],[2,.28],[3,.09]];
    const fadeIn = Math.round(.015 * sampleRate);
    const fadeOut = Math.round(.032 * sampleRate);
    function mix(at, freq, length, volume, pan, partials, decay, pitchDrop = 0) {
      const start = Math.round(at * beat * sampleRate);
      const count = Math.round(length * sampleRate);
      const angle = tau * freq / sampleRate;
      const l = Math.sqrt((1-pan)/2), r = Math.sqrt((1+pan)/2);
      const falloff = Math.exp(-decay / sampleRate);
      for (let i = 0, amp = volume; i < count; i++, amp *= falloff) {
        const edge = Math.min(1, i / fadeIn, (count - 1 - i) / fadeOut);
        const phase = angle * i + (pitchDrop ? pitchDrop * (1 - Math.exp(-i / 175)) : 0);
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
        mix(start + offset, hz(note), hold, .145, -.28, lead, 11);
        mix(start + offset, hz(note) * 1.008, hold * .84, .072, .34, lead, 12);
      }
      for (const [offset, note, hold, level] of [[0,root,.32,.29],[.5,root,.15,.20],[1,root,.26,.26],[1.5,root+7,.16,.19],[2,root,.32,.29],[2.5,root,.14,.20],[3,root+7,.27,.24],[3.5,root,.16,.21]]) {
        mix(start + offset, hz(note), hold, level, 0, bass, 6.7);
      }
      for (const [offset, length] of [[0,.15],[.5,.12],[1,.13],[1.5,.12],[2,.16],[2.5,.12],[3,.14],[3.5,.12]]) {
        for (const [index, note] of chord.entries()) {
          mix(start + offset + index / 110, hz(note), length, .065, index % 2 ? -.48 : .48, keys, 15);
        }
      }
      for (const offset of [0,1,2,3]) mix(start + offset, 52, .19, .22, 0, drum, 18, 4.2);
      for (const offset of [1,3]) mix(start + offset, 208, .105, .089, -.14, rim, 25, 3.3);
      for (const offset of [.5,1.5,2.5,3.5]) mix(start + offset, 1400, .045, .041, .32, taps, 43);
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

  // Fetch only this bundled media when the gacha is opened. Reuse the same
  // AudioContext and output graph, with the synth as a failure-safe fallback.
  function loadGachaTrack() {
    if (gachaBuffer || gachaLoading || gachaUnavailable || draw ||
        typeof window.fetch !== 'function' || typeof context?.decodeAudioData !== 'function') return;
    const owner = context;
    let request;
    try { request = window.fetch(gachaTrack, {cache:'force-cache'}); }
    catch { gachaUnavailable = true; return; }
    const loading = Promise.resolve(request)
      .then(response => { if (!response.ok) throw new Error('Gacha soundtrack unavailable'); return response.arrayBuffer(); })
      .then(bytes => owner.decodeAudioData(bytes))
      .then(decoded => {
        if (owner !== context) return;
        if (!(decoded?.duration > 0)) throw new Error('Invalid gacha audio');
        gachaBuffer = decoded;
        sync();
      }).catch(() => { if (owner === context) gachaUnavailable = true; })
      .finally(() => { if (gachaLoading === loading) gachaLoading = undefined; });
    gachaLoading = loading;
  }

  function sync() {
    if (!wanted()) { silence(); return; }
    if (context?.state !== 'running' || ((draw || battle) && !current)) return;
    const inGacha = document.body.dataset.screen === 'gacha';
    if (inGacha) loadGachaTrack();
    const useGacha = inGacha && !!gachaBuffer;
    const trackName = useGacha ? 'bubble-pop' : 'shared';
    if (current && current.trackName !== trackName) silence();
    if ((draw || battle) && !current) return;
    const time = context.currentTime;
    // Original MP3 is already conservatively mastered (-10.9 dB peak).
    // Keep current synthesized music level unchanged and duck on draw.
    const level = draw || battle ? 0 : useGacha ? .92 : .28;
    try {
      if (current) {
        if (current.level !== level) {
          current.gain.gain.cancelScheduledValues(time);
          if (draw || battle) current.gain.gain.setTargetAtTime(0,time,.012);
          else current.gain.gain.setTargetAtTime(level,time,.07);
          current.level = level;
        }
        return;
      }
      const source = context.createBufferSource();
      const gain = context.createGain();
      const channel = current = {source, gain, level, trackName};
      source.onended = () => release(channel);
      source.buffer = useGacha ? gachaBuffer : soundtrack();
      source.loop = true;
      gain.gain.setValueAtTime(0,time);
      gain.gain.linearRampToValueAtTime(level,time + .26);
      source.connect(gain);
      gain.connect(context.destination);
      source.start();
    } catch { silence(); /* Optional audio must not affect navigation. */ }
  }

  function prepareContext() {
    if (context?.state === 'closed') { context = undefined; buffer = undefined; gachaBuffer = undefined; gachaLoading = undefined; gachaUnavailable = false; }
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
    if (!event.isTrusted || !wanted() || draw || battle ||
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
        if (enabled && event.isTrusted && wanted() && !draw && !battle) unlockFromGesture();
        else if (!enabled) silence();
      });
      const intro = section.querySelector(':scope > .mvSectionIntro');
      const settings = id === 'gacha' ? section.querySelector('#mv101Machine .mvWoodAudio') : null;
      if(settings) settings.append(button); else if (intro) intro.after(button); else section.prepend(button);
      buttons.push(button);
    }
    paint();
    new MutationObserver(() => {
      if (document.body.dataset.screen !== 'gacha') draw = false;
      sync();
    }).observe(document.body,{attributes:true,attributeFilter:['data-screen','class']});
    document.addEventListener('click',startFromGesture,{capture:true});
    document.addEventListener('mushiverse:language-changed',paint);
    document.addEventListener('mushiverse:battle-audio-open',() => { battle = true; sync(); });
    document.addEventListener('mushiverse:battle-audio-close',() => { battle = false; sync(); });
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
