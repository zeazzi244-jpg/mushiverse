(() => {
  'use strict';
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;

  // WebView navigation can inject this script again without unloading the page.
  // Duplicate listeners would play overlapping fanfares and leak AudioContexts.
  if (window.__mvForestGachaAudioInitialized) return;
  window.__mvForestGachaAudioInitialized = true;

  let audio;
  let output;
  let grain;
  const confirmTrack='assets/audio/mushiverse-gold-confirm.mp3';
  let confirmBuffer,confirmLoading,confirmUnavailable=false;
  let confirmSource,confirmGain,confirmRequest=false,confirmGeneration=0;
  const inGacha=()=>document.body?.dataset?.screen==='gacha';
  // Prevent delayed phase events from restarting audio after reveal or close.
  let drawOpen = false, cinemaSilent=false;
  const active = new Set();
  const cleanupBySource = new WeakMap();

  function volume() {
    if(cinemaSilent)return 0;
    try {
      const explicit=localStorage.getItem('mushiverse-global-sfx-enabled-v1');
      if ((explicit??localStorage.getItem('mushiverse-tap-sounds-enabled')) === 'false') return 0;
      // Preserve older device preferences until the new masters are used.
      // The explicit BGM master must never mute independent effects.
      if (explicit==null&&localStorage.getItem('mushiverse-global-bgm-enabled-v1')==null&&localStorage.getItem('mushiverse-screen-ambience') === 'false') return 0;
      if (explicit==null&&localStorage.getItem('mushiverse-gacha-mute') === 'true') return 0;
      const stored = localStorage.getItem('mushiverse-gacha-volume');
      const level = stored === null ? 0.35 : Number(stored);
      return Math.min(0.6, Math.max(0, Number.isFinite(level) ? level : 0.35));
    } catch {
      return 0.35;
    }
  }

  function stop() {
    // Mute the shared output first: stopping individual scheduled sources can
    // throw in some WebViews, but a failed stop must never leave a fanfare audible.
    if (output && audio?.state === 'running') {
      try { output.gain.setValueAtTime(0, audio.currentTime); }
      catch (error) { console.warn('MUSHIVERSE audio mute failed:', error); }
    }
    // A source may already have a scheduled stop but still be awaiting onended.
    // Repeated close/reveal events must never abort the rest of the audio handler.
    for (const source of active) {
      try { source.stop(); } catch (error) {
        if (error?.name !== 'InvalidStateError') console.warn('MUSHIVERSE audio stop failed:', error);
      }
      // stop() can leave scheduled notes connected until onended fires.
      // Disconnect immediately so closing the gacha reliably silences them.
      release(source);
    }
    active.clear();
  }

  // This approved confirmation sting owns a separate one-shot gain so the
  // ordinary fanfare stop at final reveal does not truncate an earned sting.
  function cancelConfirmation(){
    confirmGeneration++;
    const source=confirmSource,gain=confirmGain;
    confirmSource=undefined;confirmGain=undefined;
    try{source?.stop();}catch{}
    try{source?.disconnect();gain?.disconnect();}catch{}
  }

  function loadConfirmation(){
    if(confirmBuffer)return Promise.resolve(confirmBuffer);
    if(confirmLoading)return confirmLoading;
    if(confirmUnavailable||!inGacha()||!audio||typeof window.fetch!=='function'||typeof audio.decodeAudioData!=='function')return Promise.resolve(null);
    const owner=audio;
    let fetchResult;
    try{fetchResult=window.fetch(confirmTrack,{cache:'force-cache'});}catch{confirmUnavailable=true;return Promise.resolve(null);}
    const loading=Promise.resolve(fetchResult).then(response=>{
      if(!response.ok)throw new Error('Confirmation sound unavailable');return response.arrayBuffer();
    }).then(bytes=>{
      if(bytes.byteLength!==43301)throw new Error('Confirmation sound size mismatch');return owner.decodeAudioData(bytes);
    }).then(decoded=>{
      if(owner!==audio)return null;
      if(!(decoded?.duration>=1.6&&decoded.duration<=2))throw new Error('Invalid confirmation sound');
      confirmBuffer=decoded;return decoded;
    }).catch(()=>{if(owner===audio)confirmUnavailable=true;return null;})
      .finally(()=>{if(confirmLoading===loading)confirmLoading=undefined;});
    confirmLoading=loading;return loading;
  }

  function playConfirmed(detail){
    if(!drawOpen||confirmRequest||!inGacha()||document.hidden||!['SSR','LR'].includes(detail?.rarity)||
      !Number.isInteger(detail?.count)||detail.count<1||detail.count>10)return;
    // Only the settled result presentation may emit the confirmed event.
    // Block duplicate callbacks and prevent a delayed decode/resume replay.
    confirmRequest=true;turn++;stop();
    if(!volume()||!audio)return;
    const current=confirmGeneration,owner=audio;
    const valid=()=>current===confirmGeneration&&owner===audio&&inGacha()&&!document.hidden&&volume()>0;
    void loadConfirmation().then(async decoded=>{
      if(!decoded||!valid())return;
      if(owner.state!=='running'){try{await owner.resume();}catch{return;}}
      if(!valid()||owner.state!=='running')return;
      let source,gain;
      try{
        source=owner.createBufferSource();gain=owner.createGain();source.buffer=decoded;source.loop=false;
        gain.gain.setValueAtTime(volume()*1.25,owner.currentTime);
        source.connect(gain);gain.connect(owner.destination);
        confirmSource=source;confirmGain=gain;
        source.onended=()=>{if(confirmSource===source){confirmSource=undefined;confirmGain=undefined;}try{source.disconnect();gain.disconnect();}catch{}};
        source.start();
      }catch{
        if(confirmSource===source){confirmSource=undefined;confirmGain=undefined;}
        try{source?.stop();source?.disconnect();gain?.disconnect();}catch{}
      }
    }).catch(()=>{});
  }

  document.addEventListener('mushiverse:gacha-confirmed-high-rarity',({detail})=>playConfirmed(detail));

  function release(source) {
    const nodes = cleanupBySource.get(source) || [];
    cleanupBySource.delete(source);
    try { source.disconnect(); } catch { /* Already disconnected. */ }
    for (const node of nodes) {
      try { node.disconnect(); } catch { /* Already disconnected. */ }
    }
  }

  function start(source, node, time, length, extraNodes = []) {
    cleanupBySource.set(source, [node, ...extraNodes]);
    source.onended = () => {
      active.delete(source);
      // Repeated draws create many short-lived nodes. Release their graph
      // connections as soon as playback finishes (including scheduled notes).
      release(source);
    };
    try {
      source.connect(node);
      source.start(time);
      active.add(source);
      source.stop(time + length);
    } catch (error) {
      active.delete(source);
      // source.start() may have succeeded before scheduling source.stop()
      // failed. Explicitly stop it before disconnecting the graph, otherwise
      // a live oscillator can survive the failed cue in iOS WebViews.
      try { source.stop(); } catch { /* Never started or already stopped. */ }
      release(source);
      throw error;
    }
  }

  function envelope(time, length, level) {
    const amp = audio.createGain();
    amp.gain.setValueAtTime(0, time);
    amp.gain.linearRampToValueAtTime(level, time + 0.007);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + length);
    amp.connect(output);
    return amp;
  }

  function tone(time, hz, length, level, type = 'sine', endHz = hz) {
    const oscillator = audio.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(hz, time);
    oscillator.frequency.exponentialRampToValueAtTime(endHz, time + length);
    const amp = envelope(time, length, level);
    // Disconnect the envelope after playback: disconnecting only the oscillator
    // leaves one gain node attached to the shared output for every tone.
    start(oscillator, amp, time, length, [amp]);
  }

  function noise(time, hz, length, level) {
    const source = audio.createBufferSource();
    source.buffer = grain;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = hz;
    filter.Q.value = 0.85;
    const amp = envelope(time, length, level);
    filter.connect(amp);
    start(source, filter, time, length, [amp]);
  }

  function bell(time, hz, length, level) {
    tone(time, hz, length, level);
    tone(time, hz * 2.01, length * 0.46, level * 0.29);
    tone(time, hz * 3.98, length * 0.24, level * 0.12);
  }

  const v5Buffers=new WeakMap();
  function warmV5(ctx){
    if(v5Buffers.has(ctx)||typeof window.fetch!=='function'||!ctx.decodeAudioData)return;
    const buffers=new Map();
    v5Buffers.set(ctx,buffers);
    for(const name of ['metal','capsule_open','mech_drop','thunder','ssr_fanfare','lr_fanfare']){
      const url='assets/audio/gacha-v5/'+name+'.wav';
      Promise.resolve().then(()=>window.fetch(url,{cache:'force-cache'}))
        .then(response=>{if(!response.ok)throw Error();return response.arrayBuffer();})
        .then(bytes=>{
          const header=new DataView(bytes);
          if(header.byteLength<44||header.getUint32(0)!==0x52494646||
             header.getUint32(8)!==0x57415645||header.getUint32(4,true)+8!==bytes.byteLength)throw Error();
          return ctx.decodeAudioData(bytes);
        })
        .then(buffer=>{if(ctx===audio&&buffer.duration>0&&buffer.duration<3)buffers.set(name,buffer);})
        .catch(()=>{}); // The existing synthesized cue is available immediately.
    }
  }
  document.addEventListener('mushiverse:gacha-v5-stage',()=>{
    if(drawOpen&&inGacha()&&!document.hidden&&volume()&&audio)warmV5(audio);
  });
  function v5Cue(name,time,level){
    const buffer=v5Buffers.get(audio)?.get(name);
    if(!buffer)return false;
    const source=audio.createBufferSource(),gain=audio.createGain();
    source.buffer=buffer;gain.gain.value=level;gain.connect(output);
    start(source,gain,time,buffer.duration);
    return true;
  }
  function crank(time) {
    const buffers=v5Buffers.get(audio);
    if(buffers?.has('metal')&&buffers.has('mech_drop')){
      v5Cue('metal',time,.54);v5Cue('mech_drop',time+.59,.48);return;
    }
    for (const [index, offset] of [0, 0.07, 0.15, 0.25, 0.35].entries()) {
      noise(time + offset, 920 + index * 110, 0.072, 0.19);
      tone(time + offset, 240 + index * 24, 0.065, 0.15, 'triangle', 125 + index * 14);
    }
    // The visual capsule begins to fall 450 ms into the prelude.
    noise(time + 0.59, 560, 0.15, 0.25);
    tone(time + 0.59, 195, 0.16, 0.30, 'triangle', 69);
    tone(time + 0.76, 315, 0.09, 0.11, 'triangle', 130);
    tone(time + 0.88, 360, 0.07, 0.06, 'triangle', 180);
  }

  const fanfares = {
    N: [[440, 0], [587.33, 0.11]],
    R: [[523.25, 0], [659.25, 0.08], [783.99, 0.18]],
    SR: [[392, 0], [587.33, 0.08], [739.99, 0.17], [880, 0.27]],
    SSR: [[329.63, 0], [523.25, 0.07], [659.25, 0.15], [783.99, 0.23], [1046.50, 0.35], [1318.51, 0.46]],
    LR: [[261.63, 0], [523.25, 0.12], [783.99, 0.23], [1046.50, 0.34], [1318.51, 0.47], [1567.98, 0.62], [2093, 0.76]]
  };

  function cue(effect) {
    const gain = volume();
    if (!gain || document.hidden || audio?.state !== 'running' || !output) return;
    try {
      output.gain.setValueAtTime(gain, audio.currentTime);
      effect(audio.currentTime + 0.016);
    } catch (error) {
      // Audio failures must not interrupt the gacha draw or card reveal.
      stop();
      console.warn('MUSHIVERSE gacha audio cue failed:', error);
    }
  }

  const newCardCues=new Set(),openedCues=new Set(),cardCues=new Set(),pachinkoPulse=new Set(),pachinkoUpgrade=new Set(),pachinkoRole=new Set();
  document.addEventListener('mushiverse:gacha-audio-start', () => {
    newCardCues.clear();openedCues.clear();cardCues.clear();pachinkoPulse.clear();pachinkoUpgrade.clear();pachinkoRole.clear();
    // Invalidate any pending resume callback from the previous draw, even if muted.
    turn++;
    drawOpen = true;cinemaSilent=false;
    confirmRequest=false;cancelConfirmation();
    if(!confirmBuffer&&!confirmLoading)confirmUnavailable=false;
    stop();
    if (!volume() || document.hidden) return;
    try {
      if (audio && audio.state === 'closed') {
        stop();
        audio = undefined;
        output = undefined;
        grain = undefined;
        confirmBuffer=undefined;confirmLoading=undefined;confirmUnavailable=false;
      }
      if (!audio) {
        try{if(window.navigator?.audioSession&&window.Capacitor?.isNativePlatform?.())window.navigator.audioSession.type='playback';}catch{}
        audio = new Context();
        output = audio.createGain();
        output.connect(audio.destination);
        grain = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.23), audio.sampleRate);
        const samples = grain.getChannelData(0);
        // A separate deterministic noise source leaves the gacha RNG untouched.
        let seed = 1234567;
        for (let i = 0; i < samples.length; i++) {
          seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
          samples[i] = seed / 2147483648 - 1;
        }
      }
      // Warm the small approved sting during the draw; it is not played until the
      // actual SSR/LR confirmation label appears.
      void loadConfirmation();
      if (audio.state !== 'running') {
        // Some WebViews throw synchronously rather than returning a rejected promise.
        try { void Promise.resolve(audio.resume()).catch(() => {}); } catch { /* Retry on the next gesture. */ }
      }
    } catch (error) {
      // A partially initialized AudioContext otherwise leaks across repeated draws.
      const failedContext = audio;
      audio = undefined;
      output = undefined;
      grain = undefined;
      confirmBuffer=undefined;confirmLoading=undefined;confirmUnavailable=false;
      cancelConfirmation();
      try { if (failedContext) void Promise.resolve(failedContext.close()).catch(() => {}); } catch { /* Already closed. */ }
      console.warn('MUSHIVERSE gacha audio initialization failed:', error);
    }
  });

  let turn = 0;
  document.addEventListener('mushiverse:gacha-audio-prelude', () => {
    if (!drawOpen || confirmRequest) return;
    const current = ++turn;
    if (audio?.state === 'running') cue(crank);
    else if (audio && volume()) {
      try {
        void Promise.resolve(audio.resume()).then(() => {
          if (drawOpen && current === turn) cue(crank);
        }).catch(() => {});
      } catch { /* Audio is optional; never interrupt the draw. */ }
    }
  });

  document.addEventListener('mushiverse:gacha-audio-phase', ({detail}) => {
    if (!drawOpen || confirmRequest || ![0, 1, 2].includes(detail)) return;
    // iOS may suspend Web Audio between the prelude and the capsule animation.
    // Resume on this gesture when possible, but never play a stale phase after
    // a newer draw, reveal, close, or visibility change.
    // Each phase supersedes pending resume callbacks from the prelude or
    // previous phase. Otherwise iOS can play old cues out of order after resume.
    const current = ++turn;
    const play = () => {
      if (!drawOpen || current !== turn) return;
      cue(time => {
        noise(time, 1200 + detail * 750, 0.12, 0.06);
        bell(time, [330, 493.88, 659.25][detail], 0.20, 0.10);
      });
    };
    if (audio?.state === 'running') play();
    else if (audio && volume() && !document.hidden) {
      try {
        void Promise.resolve(audio.resume()).then(play).catch(() => {});
      } catch { /* Sound must never interrupt the capsule animation. */ }
    }
  });

  // Manual capsule opening: short original, non-melodic shell crack and
  // metal impact, once per tap/receipt position. Keep approved BGM untouched.
  function manualCue(detail,seen,effect){
    if(!drawOpen||!inGacha()||document.hidden||![1,10].includes(detail?.count)||
       !Number.isInteger(detail.index)||detail.index<1||detail.index>detail.count||seen.has(detail.index))return;
    seen.add(detail.index);
    const current=++turn;
    const play=()=>{if(drawOpen&&current===turn&&inGacha())cue(effect);};
    if(audio?.state==='running')play();
    else if(audio&&volume())try{void Promise.resolve(audio.resume()).then(play).catch(()=>{});}catch{}
  }
  document.addEventListener('mushiverse:gacha-capsule-open',({detail})=>manualCue(detail,openedCues,time=>{
    if(v5Cue('capsule_open',time,.56))return;
    noise(time,880,.19,.26);tone(time,190,.12,.20,'triangle',68);
    noise(time+.19,2400,.10,.19);tone(time+.2,390,.14,.13,'triangle',160);
    noise(time+.39,1250,.13,.14);
  }));
  document.addEventListener('mushiverse:gacha-cinema-mix',({detail})=>{if(!drawOpen)return;cinemaSilent=detail?.phase==='freeze';if(cinemaSilent){turn++;stop();cancelConfirmation();}});
  document.addEventListener('mushiverse:gacha-pachinko-cue',({detail})=>{
    if(!openedCues.has(detail?.index)||cardCues.has(detail?.index))return;
    // Short original synth effects composed from the supplied Gemini proposal.
    // Single shared graph: existing settings, mute, visibility and draw lifetime.
    if(detail.phase==='heartbeat')manualCue(detail,pachinkoPulse,time=>{
      tone(time,68,.18,.18,'sine');tone(time+.14,54,.22,.15,'sine');
    });
    else if(detail.phase==='v5Role')manualCue(detail,pachinkoRole,time=>{
      // Original non-melodic mechanical impact, from the existing sound graph.
      // Once per opened capsule; mute, draw close, SKIP and visibility share the original guards.
      tone(time,72,.16,.12,'triangle',42);
      noise(time+.04,980,.17,.15);
      noise(time+.12,2950,.12,.11);
    });
    else if(detail.phase==='goldHit'||detail.phase==='revival')manualCue(detail,pachinkoUpgrade,time=>{
      if(v5Cue('thunder',time,.48))return;
      if(detail.phase==='goldHit'){tone(time,587.33,.14,.11,'triangle');tone(time+.07,880,.28,.11,'sine');}
      else{tone(time,440,.1,.09,'sawtooth');tone(time+.08,659.25,.12,.10,'sawtooth');tone(time+.16,1046.5,.45,.12,'triangle');}
    });
  });
  document.addEventListener('mushiverse:gacha-capsule-card',({detail})=>{
    const levels={N:1,R:2,SR:3,SSR:4,LR:5};
    const rise=levels[detail?.rarity];if(!rise)return;
    manualCue(detail,cardCues,time=>{
      // Rarity-weighted short bass impact belongs to the confirmed card only.
      if(rise>=4&&v5Cue(rise===5?'lr_fanfare':'ssr_fanfare',time,.50))return;
      const bass=[0,145,112,88,62,44][rise];
      tone(time,bass,.16+rise*.025,.045+rise*.014,'sine',bass*.76);
      noise(time,1600+rise*370,.16,.15+rise*.02);
      bell(time,620+rise*117,.29+rise*.05,.10+rise*.012);
      if(rise>=3){noise(time+.10,2700,.16,.11);bell(time+.11,1110+rise*95,.36,.11);}
    });
  });
  document.addEventListener('mushiverse:gacha-new-card',({detail})=>{
    if(!drawOpen||!inGacha()||document.hidden||detail?.count!==10||!Number.isInteger(detail.index)||detail.index<1||detail.index>10||newCardCues.has(detail.index))return;
    newCardCues.add(detail.index);
    const current=++turn;
    // Original single metallic collection ping (not a musical passage).
    const play=()=>{if(drawOpen&&current===turn&&inGacha())cue(time=>{
      noise(time,2850,.085,.075);bell(time,935,.36,.14);
    })};
    if(audio?.state==='running')play();
    else if(audio&&volume()){try{void Promise.resolve(audio.resume()).then(play).catch(()=>{});}catch{}}
  });

  document.addEventListener('mushiverse:rarity-reveal', ({detail}) => {
    // Ignore delayed or duplicate reveal events after the draw was closed.
    // Otherwise an old animation can restart its fanfare after cancellation.
    if (!drawOpen) return;
    drawOpen = false;
    turn++;
    stop();
    if(detail?.manualComplete===true){cancelConfirmation();return;}
    const high=['SSR','LR'].includes(detail?.rarity);
    if(detail?.skipped===true){turn++;stop();cancelConfirmation();return;}
    if(high&&(confirmRequest||detail?.confirmedEffect===true))return; // no second high fanfare
    cancelConfirmation();
    const notes = fanfares[detail?.rarity];
    if (!notes) return;
    const finish = () => cue(time => {
      noise(time, 2270, 0.14, 0.17);
      for (const [hz, offset] of notes) bell(time + offset, hz, notes.length > 4 ? 0.65 : 0.38, 0.18);
      if (detail?.count === 10) {
        const tail = notes.at(-1)[1] + 0.12;
        bell(time + tail, 783.99, 0.34, 0.11);
        bell(time + tail + 0.08, 1046.50, 0.44, 0.09);
      }
    });
    if (audio?.state === 'running') finish();
    else if (audio && volume()) {
      const current = turn;
      try {
        void Promise.resolve(audio.resume()).then(() => { if (current === turn) finish(); }).catch(() => {});
      } catch { /* Keep the revealed card visible even if audio fails. */ }
    }
  });

  function cancel() {
    cinemaSilent=false;
    drawOpen = false;
    turn++;
    stop();cancelConfirmation();
  }
  document.addEventListener('mushiverse:gacha-audio-close', cancel);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
  // pagehide also fires on iOS navigation/BFCache transitions where
  // visibilitychange is not guaranteed. Do not leave queued notes playing.
  window.addEventListener('pagehide', cancel);
  document.addEventListener('mushiverse:profile-account', cancel);
  // A battle can open a modal before navigation changes the screen attribute.
  // Immediately silence active/pending gacha confirmation, never overlap it.
  document.addEventListener('mushiverse:battle-audio-open', cancel);
  if(typeof MutationObserver==='function'&&document.body)new MutationObserver(()=>{if(!inGacha())cancel();}).observe(document.body,{attributes:true,attributeFilter:['data-screen']});
  // The app can mute gacha sounds mid-animation; silence already queued notes
  // immediately instead of waiting for the next cue to read the new volume.
  function updateVolume(event) {
    // Storage.clear() emits a null key and can reset all audio preferences.
    if (event.type === 'storage' && event.key !== null && !['mushiverse-gacha-mute', 'mushiverse-gacha-volume', 'mushiverse-tap-sounds-enabled','mushiverse-screen-ambience','mushiverse-global-sfx-enabled-v1','mushiverse-global-bgm-enabled-v1'].includes(event.key)) return;
    // A volume change in another tab must affect sounds already playing, not
    // only the next cue. In particular, lowering the volume must not leave a
    // previously queued SSR fanfare playing at its old level.
    const level = volume();
    if (!level) {
      turn++; // Invalidate pending resume callbacks when muted.
      stop();cancelConfirmation();
    }
    if (audio?.state === 'running' && confirmGain) {
      try { confirmGain.gain.setValueAtTime(level*1.25,audio.currentTime); } catch {}
    }
    if (audio?.state === 'running' && output) {
      try { output.gain.setValueAtTime(level, audio.currentTime); }
      catch (error) { console.warn('MUSHIVERSE audio volume update failed:', error); }
    }
  }
  window.addEventListener('storage', updateVolume);
  document.addEventListener('mushiverse:screen-audio-setting',updateVolume);
  document.addEventListener('mushiverse:global-sound-settings',updateVolume);
  // Storage events do not fire in the document that writes localStorage.
  // Listen after the controls' own input/change/click handlers persist values.
  document.addEventListener('input', event => {
    if (event.target?.matches?.('.mvWoodVolume')) updateVolume(event);
  });
  document.addEventListener('change', event => {
    if (event.target?.matches?.('.mvWoodMute, .mvWoodVolume')) updateVolume(event);
  });
  document.addEventListener('click', event => {
    if (event.target?.closest?.('#mv100AudioToggle, .mvScreenAmbience')) updateVolume(event);
  });
})();

// Guitar × EDM Fusion V4 is owned by screen-ambience.js (or its iOS native player); this file only handles one-shot effects.
