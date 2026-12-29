/* Original offline BGM: home ambience, approved Guitar × EDM Fusion V4, and Shadow Archive. Native iOS playback and web fallback share the same two bundled tracks. */
(() => {
  'use strict';
  let Context;try{Context=window.AudioContext||window.webkitAudioContext;}catch{}
  if (document.getElementById('mvScreenAmbienceStyle')) return;
  const key = 'mushiverse-screen-ambience';
  const bgmKey='mushiverse-global-bgm-enabled-v1',gachaBgmKey='mushiverse-gacha-bgm-volume',cardBgmKey='mushiverse-card-bgm-volume';
  const exclusive=()=>battle||tutorial;
  const copy = {
    ja:'背景音', en:'Background audio', ko:'배경음', 'zh-Hans':'背景音', 'zh-Hant':'背景音',
    es:'Sonido ambiental', fr:'Ambiance sonore', de:'Hintergrundklang'
  };
  const buttons = [];
  let enabled = saved(), context, current, buffer, draw = false, cinemaMix=null, battle = false, tutorial = false, pageHidden = false, unlock, retryUnlock;
  const gachaTrack = 'assets/audio/mushiverse-gacha-guitar-edm-fusion-v4.mp3';
  let gachaBuffer, gachaLoading, gachaFailure = 0;
  const cardTrack = 'assets/audio/mushiverse-shadow-archive.mp3';
  let cardBuffer, cardLoading, cardFailure = 0;
  const retiring=new Set();let availableAt=0,nativeRecord,nativeStopPending,nativeBlocked,nativeFailureMode,desiredRoute,command=0,hadGesture=false;
  const beat = 60 / 108, bars = 8, sampleRate = 12000;
  const tau = 2 * Math.PI;
  const hz = note => 440 * 2 ** ((note - 69) / 12);
  // Lucky Turn: warm, mid-tempo arcade funk, composed for MUSHIVERSE.
  // Each phrase is [offset in beats, MIDI note, length in seconds].
  const score = [
    [40, [55,59,62,66], [[.5,64,.39],[1.5,67,.24],[2.0,69,.43],[3.25,71,.23]]],
    [45, [55,59,61,64], [[.25,69,.36],[1.25,67,.23],[1.75,66,.38],[3,64,.38]]],
    [38, [57,61,64,66], [[.5,66,.38],[1.5,69,.24],[2,73,.48],[3.25,71,.24]]],
    [47, [57,59,62,66], [[.25,69,.38],[1.25,66,.28],[2.25,62,.47]]],
    [43, [54,57,59,62], [[.5,67,.32],[1.25,69,.23],[2,71,.44],[3.25,74,.24]]],
    [42, [54,57,61,64], [[.25,73,.36],[1.25,71,.25],[2,69,.37],[3.25,66,.25]]],
    [40, [55,59,62,66], [[.5,64,.32],[1.25,66,.25],[2,67,.4],[3.25,69,.25]]],
    [45, [55,59,61,64], [[.25,71,.31],[1.25,69,.25],[2,67,.25],[2.75,66,.27],[3.5,64,.24]]]
  ];

  function saved() {
    try { const explicit=localStorage.getItem(bgmKey);return (explicit??localStorage.getItem(key)) !== 'false'; } catch { return true; }
  }

  // Gacha volume/mute controls apply only to the approved gacha soundtrack.
  // Home and the dedicated card soundtrack share the master toggle, not these controls.
  function gachaLevel() {
    try {
      if (localStorage.getItem(bgmKey)==null&&localStorage.getItem('mushiverse-gacha-mute') === 'true') return 0;
      const raw=localStorage.getItem(gachaBgmKey);
      const stored=raw == null ? .55 : Number(raw);
      return Math.min(.6, Math.max(0,Number.isFinite(stored)?stored:.55));
    } catch { return .55; }
  }
  function cardLevel(){
    try{const raw=localStorage.getItem(cardBgmKey),stored=raw==null?.52:Number(raw);return Math.min(.65,Math.max(0,Number.isFinite(stored)?stored:.52));}
    catch{return .52;}
  }

  function soundtrack() {
    if (buffer) return buffer;
    // Mix pitched voices only. No wind, rustle, noise generator, or external audio.
    const track = context.createBuffer(2, Math.round(bars * 4 * beat * sampleRate), sampleRate);
    const left = track.getChannelData(0), right = track.getChannelData(1);
    const frames = left.length;
    const lead = [[1,1],[2,.10],[3,.035]], bass = [[1,1],[2,.35],[3,.075]];
    const keys = [[1,1],[2,.075]], rim = [[1,1],[1.61,.24]];
    const taps = [[1,1],[1.5,.10]], drum = [[1,1],[2,.10]];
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
        mix(start + offset, hz(note), hold, .195, -.12, lead, 4.8);
        mix(start + offset, hz(note) * 1.003, hold * .84, .062, .31, lead, 6);
      }
      for (const [offset, note, hold, level] of [[0,root,.36,.23],[.75,root+12,.16,.16],[1.5,root+7,.20,.17],[2.5,root,.30,.21],[3.5,root+12,.17,.16]]) {
        mix(start + offset, hz(note), hold, level, 0, bass, 6.7);
      }
      for (const [offset, length] of [[.5,.28],[1.75,.23],[2.75,.31],[3.5,.20]]) {
        for (const [index, note] of chord.entries()) {
          mix(start + offset + index / 110, hz(note), length, .056, index % 2 ? -.40 : .42, keys, 8.8);
        }
      }
      for (const offset of [0,2,2.8]) mix(start + offset, 56, .17, offset===2.8?.11:.175, 0, drum, 16, 3.8);
      for (const offset of [1,3]) mix(start + offset, 208, .105, .089, -.14, rim, 25, 3.3);
      for (const offset of [.55,1.55,2.55,3.55]) mix(start + offset, 920, .058, .033, .32, taps, 38);
    }
    buffer = track;
    return buffer;
  }

  // Stop or fade the sole WebAudio loop. A new source starts no earlier
  // than the previous source's scheduled stop; hidden/mute/battle cancel both.
  function release(channel) {
    retiring.delete(channel);
    try { channel.source.disconnect(); } catch {}
    try { channel.gain.disconnect(); } catch {}
    if (current === channel) current = undefined;
  }
  function silence() {
    const channels=[...retiring,...(current?[current]:[])];current=undefined;availableAt=0;
    for(const channel of channels){try{channel.source.stop();}catch{}release(channel);}
  }
  function retireWeb() {
    if(!current)return;
    const channel=current;current=undefined;
    if(context?.state!=='running'){try{channel.source.stop();}catch{}release(channel);return;}
    const now=context.currentTime;
    if(channel.start>now){try{channel.source.stop(now);}catch{}release(channel);return;}
    const end=Math.max(now,availableAt)+.14;
    try{
      if(typeof channel.gain.gain.cancelAndHoldAtTime==='function')channel.gain.gain.cancelAndHoldAtTime(now);
      else{channel.gain.gain.cancelScheduledValues(now);channel.gain.gain.setValueAtTime(Number.isFinite(channel.gain.gain.value)?channel.gain.gain.value:channel.level,now);}
      channel.gain.gain.linearRampToValueAtTime(0,end);
      retiring.add(channel);availableAt=end;channel.source.stop(end);
    }catch{try{channel.source.stop();}catch{}release(channel);}
  }

  function nativePlugin(){
    try{
      const cap=window.Capacitor;
      if(!cap?.isNativePlatform?.()||cap.getPlatform?.()!=='ios')return null;
      if(typeof cap.isPluginAvailable==='function'&&!cap.isPluginAvailable('MushiverseScreenMusic'))return null;
      const plugin=cap.Plugins?.MushiverseScreenMusic;
      return typeof plugin?.play==='function'&&typeof plugin?.stop==='function'?plugin:null;
    }catch{return null;}
  }
  function nextCommand(){command=Math.max(command+1,Date.now()*1000);return command;}
  function nativeStop(immediate=true){
    const plugin=nativeRecord?.plugin??nativeStopPending?.plugin??nativeBlocked;
    if(!plugin)return;
    if(nativeStopPending&&(!immediate||nativeStopPending.immediate))return;
    nativeRecord=undefined;nativeBlocked=undefined;
    const record={plugin,immediate};nativeStopPending=record;
    const failed=()=>{if(nativeStopPending===record){nativeStopPending=undefined;nativeBlocked=plugin;}};
    try{
      void Promise.resolve(plugin.stop({command:nextCommand(),immediate})).then(()=>{
        if(nativeStopPending!==record)return;
        nativeStopPending=undefined;foreground();
      },failed);
    }catch{failed();}
  }
  function nativePlay(plugin,mode,level){
    if(nativeStopPending||nativeBlocked)return;
    if(nativeRecord?.mode===mode&&nativeRecord.level===level)return;
    const record={plugin,mode,level};nativeRecord=record;
    const failed=()=>{
      if(nativeRecord!==record)return;
      nativeFailureMode=mode;nativeStop(true); // confirmed stop precedes WebAudio fallback
    };
    try{
      void Promise.resolve(plugin.play({mode,volume:level,command:nextCommand()})).then(result=>{
        if(nativeRecord!==record)return;
        if(result?.playing!==true&&result?.deferred!==true)failed();
      },failed);
    }catch{failed();}
  }
  function wanted() {
    return enabled && !pageHidden && !document.hidden &&
      (document.body.dataset.screen !== 'gacha' || gachaLevel() > 0) &&
      (document.body.dataset.screen !== 'collection' || cardLevel() > 0) &&
      (!document.body.classList.contains('mv128Kids') || ['gacha','profile','collection','home'].includes(document.body.dataset.screen));
  }

  // Fetch only this bundled media when the gacha is opened. Reuse the same
  // AudioContext and output graph. Never substitute a different soundtrack.
  function loadGachaTrack() {
    if (gachaBuffer || gachaLoading || gachaFailure ||
        typeof window.fetch !== 'function' || typeof context?.decodeAudioData !== 'function') return;
    const owner = context;
    let request;
    try { request = window.fetch(gachaTrack, {cache:'force-cache'}); }
    catch { gachaFailure = Date.now(); return; }
    const loading = Promise.resolve(request)
      .then(response => { if (!response.ok) throw new Error('Gacha soundtrack unavailable'); return response.arrayBuffer(); })
      .then(bytes => { if(bytes.byteLength!==1317932)throw new Error('Gacha soundtrack size mismatch'); return owner.decodeAudioData(bytes); })
      .then(decoded => {
        if (owner !== context) return;
        if (!(decoded?.duration>=82.15 && decoded.duration<=82.5)) throw new Error('Invalid gacha audio');
        gachaBuffer = decoded;
        gachaFailure = 0;
        sync();
      }).catch(() => { if (owner === context) gachaFailure = Date.now(); })
      .finally(() => { if (gachaLoading === loading) gachaLoading = undefined; });
    gachaLoading = loading;
  }

  // The approved card collection loop has its own verified local asset/cache.
  // Late loads may cache the bytes, but sync only starts the currently visible route.
  function loadCardTrack() {
    if (cardBuffer || cardLoading || cardFailure || exclusive() ||
        typeof window.fetch !== 'function' || typeof context?.decodeAudioData !== 'function') return;
    const owner = context;
    let request;
    try { request = window.fetch(cardTrack, {cache:'force-cache'}); }
    catch { cardFailure = Date.now(); return; }
    const loading = Promise.resolve(request)
      .then(response => { if (!response.ok) throw new Error('Card soundtrack unavailable'); return response.arrayBuffer(); })
      .then(bytes => { if(bytes.byteLength!==1383746)throw new Error('Card soundtrack size mismatch'); return owner.decodeAudioData(bytes); })
      .then(decoded => {
        if (owner !== context) return;
        if (!(decoded?.duration>=57.5 && decoded.duration<=57.75)) throw new Error('Invalid card audio');
        cardBuffer = decoded;
        cardFailure = 0;
        sync();
      }).catch(() => { if (owner === context) cardFailure = Date.now(); })
      .finally(() => { if (cardLoading === loading) cardLoading = undefined; });
    cardLoading = loading;
  }

  function sync() {
    const screen=document.body.dataset.screen;
    const useGacha=screen==='gacha',useCard=screen==='collection';
    const mode=useGacha?'gacha':useCard?'card':'shared';
    if(desiredRoute!==mode){desiredRoute=mode;nativeFailureMode=undefined;}
    if(!wanted()){silence();if(nativeRecord||nativeStopPending)nativeStop(true);return;}
    // A modal battle owns its own exclusive soundtrack and effects.
    if(exclusive()&&(useGacha||useCard)){silence();if(nativeRecord||nativeStopPending)nativeStop(true);return;}
    const level=exclusive()||(!useGacha&&draw)?0:(useGacha ? .92*gachaLevel()*(draw ? (cinemaMix??.44) : 1) : useCard ? cardLevel() : .28);
    const plugin=mode!=='shared'&&nativeFailureMode!==mode?nativePlugin():null;
    if(nativeBlocked||nativeStopPending)return;
    if(nativeRecord&&(!plugin||nativeRecord.mode!==mode)){nativeStop(exclusive());return;}
    if(plugin){
      if(current)retireWeb();
      // A scheduled WebAudio fade must finish before the native player starts.
      if(retiring.size)return;
      nativePlay(plugin,mode,level);
      return;
    }
    if(!context&&nativeFailureMode===mode){try{prepareContext();}catch{}}
    if(!context||context.state!=='running'){if(current||retiring.size)silence();return;}
    if(current&&current.trackName!==mode)retireWeb();
    if(exclusive()&&!current)return;
    if(draw&&!useGacha&&!current)return;
    if(useGacha){loadGachaTrack();if(!gachaBuffer)return;}
    else if(useCard){loadCardTrack();if(!cardBuffer)return;}
    const time=context.currentTime,start=Math.max(time,availableAt);
    try {
      if(current){
        if(current.level!==level){
          current.gain.gain.cancelScheduledValues(time);
          if(useGacha&&cinemaMix===0)current.gain.gain.setValueAtTime(0,time);else if(useGacha&&cinemaMix===1)current.gain.gain.setValueAtTime(level,time);else current.gain.gain.setTargetAtTime(level,time,draw ? .025 : .07);
          current.level=level;
        }
        return;
      }
      const source=context.createBufferSource(),gain=context.createGain();
      const channel=current={source,gain,level,trackName:mode,start};
      source.onended=()=>{release(channel);if(nativePlugin()&&desiredRoute!=='shared')sync();};
      source.buffer=useGacha?gachaBuffer:useCard?cardBuffer:soundtrack();
      source.loop=true;
      gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime(level,start+.24);
      source.connect(gain);gain.connect(context.destination);
      source.start(start);
    }catch{silence();}
  }

  function prepareContext() {
    if(!Context)return;
    if(context?.state==='closed'){
      silence();context=undefined;buffer=undefined;gachaBuffer=undefined;gachaLoading=undefined;gachaFailure=0;
      cardBuffer=undefined;cardLoading=undefined;cardFailure=0;unlock=undefined;retryUnlock=undefined;
    }
    if(!context){
      try{if(window.navigator?.audioSession&&window.Capacitor?.isNativePlatform?.())window.navigator.audioSession.type='playback';}catch{}
      context=new Context();
      context.onstatechange=()=>{if(context?.state==='running')sync();else{silence();sync();}};
    }
  }
  function startAtLaunch(){
    if(!wanted())return;
    try{
      if(nativePlugin()&&['gacha','collection'].includes(document.body.dataset.screen)){sync();return;}
      if(!window.Capacitor?.isNativePlatform?.()&&window.navigator?.getAutoplayPolicy?.('audiocontext')!=='allowed')return;
      prepareContext();sync();
    }catch{}
  }
  function startFromGesture(event){
    if(!event.isTrusted||!wanted()||exclusive()||event.target?.closest?.('.mvScreenAmbience'))return;
    unlockFromGesture();
  }
  function unlockFromGesture(){
    hadGesture=true;
    try{
      if(nativeBlocked){nativeStop(true);return;}
      if(gachaFailure&&Date.now()-gachaFailure>=1000)gachaFailure=0;
      if(cardFailure&&Date.now()-cardFailure>=1000)cardFailure=0;
      const mode=document.body.dataset.screen==='gacha'?'gacha':document.body.dataset.screen==='collection'?'card':'shared';
      if(nativePlugin()&&mode!=='shared'&&nativeFailureMode!==mode){sync();return;}
      prepareContext();
      if(!context)return;
      if(context.state==='running'){sync();return;}
      if(!unlock){
        const owner=context;
        unlock=Promise.resolve(owner.resume()).then(()=>{if(owner===context)sync();}).catch(()=>{}).finally(()=>{if(owner===context)unlock=undefined;});
      }else if(!retryUnlock){
        const owner=context;
        retryUnlock=Promise.resolve(owner.resume()).then(()=>{if(owner===context)sync();}).catch(()=>{}).finally(()=>{if(owner===context)retryUnlock=undefined;});
      }
    }catch{}
  }
  function foreground(){
    if(!wanted())return;
    // An interrupted WKWebView may need a new trusted gesture. Try only
    // once on foreground if the user already unlocked audio, never spin.
    const mode=document.body.dataset.screen==='gacha'?'gacha':document.body.dataset.screen==='collection'?'card':'shared';
    if(nativePlugin()&&mode!=='shared'&&nativeFailureMode!==mode){sync();return;}
    if(!context&&hadGesture){try{prepareContext();}catch{}}
    if(context?.state==='running'){sync();return;}
    if(hadGesture&&!unlock&&context){
      try{const owner=context;unlock=Promise.resolve(owner.resume()).then(()=>{if(owner===context)sync();}).catch(()=>{}).finally(()=>{if(owner===context)unlock=undefined;});}catch{}
    }else sync();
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
    for (const id of ['gacha','collection','post','map','mvMembershipStatus']) {
      const section = document.getElementById(id);
      if (!section) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'mvScreenAmbience';
      button.addEventListener('click', event => {
        enabled = !enabled;
        try { localStorage.setItem(key,String(enabled)); } catch {}
        paint();
        if (enabled && event.isTrusted && wanted() && !exclusive()) unlockFromGesture();
        else if (!enabled) {silence();if(nativeRecord||nativeStopPending)nativeStop(true);}
        document.dispatchEvent?.(new Event('mushiverse:screen-audio-setting'));
      });
      const intro = section.querySelector(':scope > .mvSectionIntro');
      const settings = id === 'gacha' ? section.querySelector('#mv101Machine .mvWoodAudio') : null;
      if(settings) settings.append(button); else if (intro) intro.after(button); else section.prepend(button);
      buttons.push(button);
    }
    paint();
    new MutationObserver(() => {
      if (document.body.dataset.screen !== 'gacha') {draw = false;cinemaMix=null;gachaFailure=0;}
      if (document.body.dataset.screen !== 'collection') cardFailure=0;
      sync();
    }).observe(document.body,{attributes:true,attributeFilter:['data-screen','class']});
    document.addEventListener('click',startFromGesture,{capture:true});
    document.addEventListener('touchend',startFromGesture,{capture:true,passive:true});
    document.addEventListener('mushiverse:language-changed',paint);
    document.addEventListener('mushiverse:battle-audio-open',() => { battle = true; sync(); });
    document.addEventListener('mushiverse:battle-audio-close',() => { battle = false; sync(); });
    document.addEventListener('mushiverse:tutorial-audio-open',()=>{tutorial=true;sync();});
    document.addEventListener('mushiverse:tutorial-audio-close',()=>{tutorial=false;sync();});
    document.addEventListener('mushiverse:global-sound-settings',event=>{enabled=saved();paint();if(enabled){if(event?.detail?.gesture&&!exclusive()&&wanted())unlockFromGesture();else foreground();}else{silence();if(nativeRecord||nativeStopPending)nativeStop(true);}});
    document.addEventListener('mushiverse:gacha-audio-start',() => { draw = true; cinemaMix=null; sync(); });
    document.addEventListener('mushiverse:gacha-cinema-mix',event=>{if(!draw||document.body.dataset.screen!=='gacha')return;const phase=event.detail?.phase;cinemaMix=phase==='duck'?.3:phase==='freeze'?0:phase==='impact'?1:null;sync();});
    document.addEventListener('mushiverse:gacha-audio-close',() => { draw = false; cinemaMix=null; sync(); });
    document.addEventListener('visibilitychange',() => { if (document.hidden) {silence();if(nativeRecord||nativeStopPending)nativeStop(true);} else foreground(); });
    window.addEventListener('pagehide',() => { pageHidden = true; silence();if(nativeRecord||nativeStopPending)nativeStop(true); });
    window.addEventListener('pageshow',() => { pageHidden = false; foreground(); });
    function updateGachaVolume(event) {
      if(document.body.dataset.screen!=='gacha')return;
      if(event.isTrusted&&wanted()&&!exclusive()&&context?.state!=='running')unlockFromGesture();
      else sync();
    }
    window.addEventListener('storage',event => {
      if (event.key === key || event.key === bgmKey || event.key === null) { enabled = saved(); paint(); sync(); return; }
      if (event.key === 'mushiverse-gacha-mute' || event.key === 'mushiverse-gacha-volume'||event.key===gachaBgmKey||event.key===cardBgmKey) sync();
    });
    // Same-document controls do not dispatch a storage event.
    document.addEventListener('input',event=>{if(event.target?.matches?.('.mvWoodVolume'))updateGachaVolume(event);});
    document.addEventListener('change',event=>{if(event.target?.matches?.('.mvWoodMute, .mvWoodVolume'))updateGachaVolume(event);});
    document.addEventListener('click',event=>{if(event.target?.closest?.('#mv100AudioToggle'))updateGachaVolume(event);});
    startAtLaunch();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',mount,{once:true}); else mount();
})();
