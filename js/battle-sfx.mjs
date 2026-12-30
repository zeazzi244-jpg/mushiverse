// Original synthesized effects and exact locally bundled owner-approved battle tracks.
// Sound starts after a player gesture; no remote music requests.
let context=null;
let generation=0;
const voices=new Set(),musicVoices=new Set(),rarityVoices=new Set(),tensionVoices=new Set(),handVoices=new Map();
let tensionGeneration=0,lastClockSecond=null,musicBus=null,musicBusContext=null,voiceMixActive=false,shortDuckUntil=0,shortDuckDepth=1;
const MAX_RARITY_VOICES=6;
let musicPending=false,musicGeneration=0,musicMode=null,musicOwnerContext=null;
let musicSource=null,musicGain=null,musicAbort=null,resumePending=false,loadPending=false,lastFailure=0;
let nativeMusic=null,nativeCommand=0,nativeHandPlugin=null,handCueEpoch=0;
// Every mode points to the exact approved asset, not a procedural substitute.
const TRACKS=Object.freeze({
 intro:{url:new URL('../assets/audio/mushiverse-iron-vault.mp3',import.meta.url),bytes:1281546,duration:53.333333,level:.34},
 selection:{url:new URL('../assets/audio/mushiverse_dark_metal_edm_preview.wav',import.meta.url),bytes:1209644,duration:27.428571,level:.46},
 normal:{url:new URL('../assets/audio/mushiverse_battle_dark_metal_edm_v1.wav',import.meta.url),bytes:1323044,duration:30,level:.46},
 crisis:{url:new URL('../assets/audio/mushiverse_last_stand_metal_edm_preview.wav',import.meta.url),bytes:996184,duration:22.588209,level:.46},
 boss:{url:new URL('../assets/audio/mushiverse-dread-arena.mp3',import.meta.url),bytes:848918,duration:35.343673,level:.32}
});
function mediaSession(){
 try{if(window.navigator?.audioSession&&window.Capacitor?.isNativePlatform?.())window.navigator.audioSession.type='playback';}catch{}
}
// The iOS app can play its bundled music independently of WKWebView's
// autoplay, local-scheme fetch and WebAudio decode restrictions. The exact
// same assets are used by the web path. Hand taps also have a native transient path.
function nativeMusicPlugin(){
 try{
  const cap=window.Capacitor;
  if(!cap?.isNativePlatform?.()||cap.getPlatform?.()!=='ios')return null;
  if(typeof cap.isPluginAvailable==='function'&&!cap.isPluginAvailable('MushiverseBattleMusic'))return null;
  const plugin=cap.Plugins?.MushiverseBattleMusic;
  return typeof plugin?.play==='function'&&typeof plugin?.stop==='function'?plugin:null;
 }catch{return null;}
}
function nextNativeCommand(){nativeCommand=Math.max(nativeCommand+1,Date.now()*1000);return nativeCommand;}
function optionalNativeCall(plugin,method,payload){
 try{const action=plugin?.[method];if(typeof action==='function')void Promise.resolve(action.call(plugin,payload)).catch(()=>{});}catch{}
}
function startNativeMusic(plugin,mode,amplitude,options){
 if(nativeMusic?.mode===mode&&nativeMusic.pending)return;
 // Don't repeatedly displace a functioning web fallback after a native
 // error unless the player explicitly retries from a new gesture.
 if(!nativeMusic&&musicMode===mode&&(musicSource||musicPending)&&!options.retryPending)return;
 if(musicMode!==null&&(!nativeMusic||nativeMusic.mode!==mode))stopBattleMusic();
 const record={plugin,mode,command:nextNativeCommand(),pending:true};
 nativeMusic=record;musicMode=mode;musicOwnerContext=null;
 const failed=()=>{
  if(nativeMusic!==record)return; // A newer route, mute or close wins.
  stopBattleMusic();
  if(!document.hidden&&musicVolume()>0)startWebBattleMusic(amplitude,options);
 };
 try{
  void Promise.resolve(plugin.play({mode,volume:amplitude,command:record.command})).then(result=>{
   if(nativeMusic!==record)return;
   if(result?.playing!==true){failed();return;}
   record.pending=false;
  },failed);
 }catch{failed();}
}
function volume(){
 try{
  const storage=window.localStorage;
  if(!storage)return .75; // Match the battle UI default when storage is unavailable.
  // Battle audio has its own on-screen mute control. Gacha mute and tap-effect preferences must not silence battle BGM.
  if(storage.getItem('mushiverse-battle-mute')==='true')return 0;
  const raw=storage.getItem('mushiverse-battle-volume');
  return raw===null?.75:Math.min(1,Math.max(0,Number(raw)||0));
 }catch{return .75} // Restricted iOS storage should not silently mute WebAudio.
}
// New explicit global preferences independently gate music and effects.
// Legacy gacha/ambient settings remain isolated for old installations.
const masterEnabled=kind=>{try{return window.localStorage?.getItem(kind==='music'?'mushiverse-global-bgm-enabled-v1':'mushiverse-global-sfx-enabled-v1')!=='false'}catch{return true}};
const musicVolume=()=>masterEnabled('music')?volume():0;
const effectsVolume=()=>masterEnabled('effects')?volume():0;
export function battleMusicEnabled(){return musicVolume()>0;}
export function battleEffectsEnabled(){return effectsVolume()>0;}
export function battleAudioEnabled(){return battleMusicEnabled()||battleEffectsEnabled();}
export function setBattleAudioEnabled(enabled){
 if(!enabled){stopBattleMusic();stopBattleEffects();}
 try{
  const storage=window.localStorage;
  if(!storage)return;
  storage.setItem('mushiverse-battle-mute',String(!enabled));
  // Turning the battle sound on explicitly restores a usable volume if it was zero.
  if(enabled&&storage.getItem('mushiverse-battle-volume')!==null&&!volume())storage.setItem('mushiverse-battle-volume','0.75');
 }catch{}
}
function getContext(){
  if(document.hidden||!volume())return null;
  try{
    const Constructor=window.AudioContext||window.webkitAudioContext;
    if(!Constructor)return null;
    mediaSession();
    if(!context||context.state==='closed')context=new Constructor();
    return context;
  }catch{return null;}
}
// Duck only the already-authorized music signal. Its notes, tempo and loop are
// unchanged; each impact has headroom without turning the entire mix up.
function musicOutput(ctx){
 if(musicBusContext===ctx)return musicBus||ctx.destination;
 try{
  const bus=ctx.createGain();
  if(typeof bus.gain.setTargetAtTime!=='function'){musicBus=null;musicBusContext=ctx;return ctx.destination;}
  musicBus?.disconnect?.();
  musicBus=bus;musicBusContext=ctx;
  shortDuckUntil=0;shortDuckDepth=1;
  bus.gain.setValueAtTime(voiceMixActive?.15:1,ctx.currentTime);bus.connect(ctx.destination);
  return bus;
 }catch{return ctx.destination;}
}
// Independent attenuation on the existing music bus. Maintain the remaining
// short SFX duck when voice starts/stops; don't restore BGM during speech.
const voiceDepth=()=>voiceMixActive?.15:1;
globalThis.document?.addEventListener?.('mushiverse:kuromu-battle-mix',e=>{
 voiceMixActive=e.detail?.active===true;
 const p=nativeMusicPlugin();if(p)optionalNativeCall(p,'voiceMix',{active:voiceMixActive,command:nextNativeCommand()});
 try{if(musicBus&&musicBusContext){const t=musicBusContext.currentTime,g=musicBus.gain;
  g.cancelScheduledValues(t);g.setTargetAtTime(Math.min(voiceDepth(),t<shortDuckUntil?shortDuckDepth:1),t,.025);
  if(t<shortDuckUntil)g.setTargetAtTime(voiceDepth(),shortDuckUntil,.065);
 }}catch{}
});
function duckMusicFor(seconds,depth=.4){
 if(nativeMusic&&!nativeMusic.pending){optionalNativeCall(nativeMusic.plugin,'duck',{command:nativeMusic.command,seconds,depth});return;}
 if(!musicBus||!musicBusContext||musicBusContext.state!=='running')return;
 try{
  const t=musicBusContext.currentTime,g=musicBus.gain;
  shortDuckUntil=t+seconds;shortDuckDepth=depth;
  g.cancelScheduledValues(t);
  g.setTargetAtTime(Math.min(depth,voiceDepth()),t,.018);
  g.setTargetAtTime(voiceDepth(),t+seconds,.065);
 }catch{}
}
function restoreMusicMix(){
 if(nativeMusic){optionalNativeCall(nativeMusic.plugin,'restore',{command:nativeMusic.command});}
 if(!musicBus||!musicBusContext)return;
 try{
  const t=musicBusContext.currentTime,g=musicBus.gain;
  shortDuckUntil=0;shortDuckDepth=1;
  g.cancelScheduledValues(t);g.setTargetAtTime(voiceDepth(),t,.025);
 }catch{}
}

function tone(ctx,{frequency=220,end=frequency,duration=.12,type='triangle',volume=.08,delay=0,music=false,pluck=false,rarity=false,tension=false,hand=false,attack=.012}={}){
  const start=ctx.currentTime+delay,osc=ctx.createOscillator(),gain=ctx.createGain();
  osc.type=type;osc.frequency.setValueAtTime(Math.max(30,frequency),start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30,end),start+duration);
  gain.gain.setValueAtTime(.0001,start);
  gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),start+Math.min(duration*.35,attack));
  if(pluck)gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume*.18),start+Math.min(duration*.62,.12));
  gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
  osc.connect(gain);gain.connect(music?musicOutput(ctx):ctx.destination);
  voices.add(osc);if(music)musicVoices.add(osc);if(rarity)rarityVoices.add(osc);if(tension)tensionVoices.add(osc);if(hand)handVoices.set(osc,gain);
  osc.start(start);osc.stop(start+duration+.02);
  osc.onended=()=>{voices.delete(osc);musicVoices.delete(osc);rarityVoices.delete(osc);tensionVoices.delete(osc);handVoices.delete(osc);osc.disconnect();gain.disconnect();};
}
const isHandCue=kind=>kind==='rps-rock'||kind==='rps-scissors'||kind==='rps-paper';
function cancelNativeHandCue(){
 handCueEpoch++;
 const plugin=nativeHandPlugin;nativeHandPlugin=null;
 if(plugin)optionalNativeCall(plugin,'stopHand',{command:nextNativeCommand()});
}
export function battleSfx(kind,offset=0,level=1,rarity=null){
  if(!battleEffectsEnabled()||document.hidden)return;
  const hand=isHandCue(kind),ticket=hand?++handCueEpoch:null;
  const fresh=()=>!document.hidden&&battleEffectsEnabled()&&(!hand||ticket===handCueEpoch);
  if(hand&&offset===0){
   const plugin=nativeMusicPlugin();
   if(typeof plugin?.playHand==='function'){
    nativeHandPlugin=plugin;
    // Use the native playback session on iOS instead of depending on a
    // WKWebView AudioContext that may be suspended by the device.
    const fallback=()=>{if(fresh())playWebSfx(kind,offset,level,rarity,ticket);};
    try{
     void Promise.resolve(plugin.playHand({kind,volume:Math.min(1,effectsVolume()*1.34*Math.max(0,Number.isFinite(level)?level:1)),command:nextNativeCommand()}))
      .then(result=>{if(result?.playing!==true&&result?.superseded!==true)fallback();},fallback);
     return;
    }catch{fallback();return;}
   }
  }
  playWebSfx(kind,offset,level,rarity,ticket);
}
function playWebSfx(kind,offset,level,rarity,handTicket){
  const ctx=getContext();if(!ctx)return;
  const requestedGeneration=generation,requestedTensionGeneration=tensionGeneration;
  const isTension=typeof kind==='string'&&kind.startsWith('tension-');
  const stale=()=>requestedGeneration!==generation||(isTension&&requestedTensionGeneration!==tensionGeneration)||(handTicket!==null&&handTicket!==handCueEpoch);
  if(ctx.state!=='running'){
    try{void Promise.resolve(ctx.resume()).then(()=>{
      if(!stale()&&!document.hidden){playSound(ctx,kind,offset,level,rarity);return;}
      // A mute or background event may happen while resume() is pending.
      // Do not leave the audio engine running silently and wasting battery.
      if(stale()&&ctx.state==='running'&&!musicPending&&!musicSource&&!voices.size)ctx.suspend().catch(()=>{});
    }).catch(()=>{});}catch{/* iOS may throw synchronously. Audio stays optional. */}
    return;
  }
  playSound(ctx,kind,offset,level,rarity);
}
// One compact, original metallic transient palette per rarity. No tune, loop,
// new AudioContext or new volume setting: every cue uses the battle audio engine.
const rarityTimbres=Object.freeze({
 N:[{frequency:520,end:330,duration:.075,type:'triangle',volume:.026,delay:0}],
 R:[{frequency:740,end:610,duration:.095,type:'triangle',volume:.035,delay:0}],
 SR:[{frequency:970,end:780,duration:.12,type:'triangle',volume:.036,delay:0},
     {frequency:1440,end:1190,duration:.16,type:'sine',volume:.024,delay:.055}],
 SSR:[{frequency:710,end:615,duration:.18,type:'triangle',volume:.043,delay:0},
      {frequency:1760,end:1340,duration:.21,type:'sine',volume:.033,delay:.035},
      {frequency:2370,end:1920,duration:.16,type:'triangle',volume:.022,delay:.105}],
 LR:[{frequency:460,end:410,duration:.26,type:'sine',volume:.035,delay:0},
     {frequency:1120,end:940,duration:.27,type:'triangle',volume:.035,delay:.035},
     {frequency:2180,end:1790,duration:.25,type:'sine',volume:.030,delay:.075},
     {frequency:3150,end:2660,duration:.20,type:'sine',volume:.021,delay:.14}]
});
const rarityKey=value=>typeof value==='string'&&Object.prototype.hasOwnProperty.call(rarityTimbres,value.trim().toUpperCase())?value.trim().toUpperCase():'N';

// Invoke once on a card's reveal, or at the resolved turn's impact. The
// attacker rarity styles the impact without revealing the opponent's hand.
export function battleCardSfx(kind,rarity,offset=0,level=1){
 const event=kind==='attack'?'hit-dealt':kind;
 if(!['card-appear','hit-dealt','hit-received','special','special-thunder','special-slash','special-quake','special-cyclone','special-flare','special-starlight'].includes(event))return;
 battleSfx(event,offset,level,rarityKey(rarity));
}
// These entry-point hooks run only at timer crossings and phase transitions.
// No extra timers are used: a duel lock cancels pending drum/windup voices,
// including a suspended iOS context's later resume.
export function cancelBattleTension(){
 tensionGeneration++;lastClockSecond=null;
 for(const osc of tensionVoices){try{osc.stop();}catch{}voices.delete(osc);}
 tensionVoices.clear();
 restoreMusicMix();
}
export function battleCountdownSfx(seconds){
 if(!Number.isInteger(seconds)||seconds<0||seconds>10||(lastClockSecond!==null&&seconds>=lastClockSecond))return;
 lastClockSecond=seconds;
 battleSfx('tension-clock-'+(seconds>3?'normal':seconds));
}
export function battleWindupSfx(special=false){
 if(!battleEffectsEnabled()||document.hidden)return;
 cancelBattleTension();
 duckMusicFor(special?.46:.21,special?.17:.48);
 battleSfx(special?'tension-special-windup':'tension-windup');
}
export function battleContactSfx(kind,rarity){
 const event=kind==='attack'?'hit-dealt':kind;
 const special=typeof event==='string'&&(event==='special'||event.startsWith('special-'));
 if(!['hit-dealt','hit-received','special','special-thunder','special-slash','special-quake','special-cyclone','special-flare','special-starlight'].includes(event))return;
 cancelBattleTension();
 if(!battleEffectsEnabled()||document.hidden)return;
 duckMusicFor(special?.35:.24,special?.32:.48);
 // Layer a short low-mid strike below the existing damage signature.
 // Body adds <=.144 at full volume; rarity sheen remains capped at .062
 // per voice and a normal two-voice impact stays below .50.
 battleSfx(special?'arcade-contact-heavy':'arcade-contact-body',0,special?1.2:1);
 battleCardSfx(event,rarity,0,special?2.15:1.95);
}
function rarityAccent(ctx,kind,rarity,offset,gain){
 if(rarity===null)return;
 const key=rarityKey(rarity),appear=kind==='card-appear',
 received=kind==='hit-received',special=kind==='special'||kind.startsWith('special-');
 if(!appear&&!received&&!special&&kind!=='hit-dealt')return;
 if(key==='N'&&!appear)return; // Normal hits already have a tactile transient.
 // At a normal hit only the first two partials play; stronger rare shimmer
 // is reserved for entry/special. Received hits are lower/softer.
 const source=rarityTimbres[key],notes=appear||special?source:source.slice(0,2);
 const available=MAX_RARITY_VOICES-rarityVoices.size;
 const pitch=received?.8:special?1.08:1;
 const strength=appear?1:received?.62:special?.84:.7;
 const shift=appear?0:special?.16:.065;
 for(const note of notes.slice(0,Math.max(0,available))){
   tone(ctx,{...note,frequency:note.frequency*pitch,end:note.end*pitch,
     volume:Math.min(.062,note.volume*gain*strength),
     delay:Math.max(0,offset)+shift+note.delay,
     rarity:true,pluck:true});
 }
}
// Avoid stacking loud hand transients on rapid mistakes/repeated taps. Stop only
// the previous hand cue, leaving attack, countdown, and narration untouched.
function cancelHandCue(){
 for(const [osc,gain] of handVoices){try{gain.disconnect();}catch{}try{osc.stop();}catch{}voices.delete(osc);}
 handVoices.clear();
}
function playSound(ctx,kind,offset=0,level=1,rarity=null){
  if(ctx.state!=='running'||document.hidden||!battleEffectsEnabled())return;
  const hand=isHandCue(kind);
  const gain=Math.min(2.5,Math.max(0,Number.isFinite(level)?level:1))*volume()*2.1;if(!gain)return;
  const cueGain=hand?gain*(2.5/2.1):gain; // Only the hand transient gets the extra boost.
  if(hand){cancelHandCue();duckMusicFor(.24,.15);}
  const play=options=>tone(ctx,{...options,hand,tension:typeof kind==='string'&&kind.startsWith('tension-'),volume:Math.min(hand ? .40 : .25,(options.volume??.08)*cueGain),delay:(options.delay||0)+Math.max(0,offset)});
  try{
    if(kind==='hp-drain'){
      for(const [i,delay] of [.035,.099,.162,.229,.301,.382].entries()){
        play({frequency:445-i*29,end:142-i*8,duration:.078,type:'triangle',volume:.105-i*.006,attack:.003,delay});
      }
      return;
    }
    if(kind==='card-appear'){rarityAccent(ctx,kind,rarity,offset,gain);return;}
    if(kind==='select')play({frequency:530,end:690,duration:.085,volume:.035});
    else if(kind==='rps-rock'){play({frequency:430,end:105,duration:.12,type:'square',volume:.24,attack:.002,pluck:true});play({frequency:190,end:70,duration:.14,type:'triangle',volume:.20,delay:.028,attack:.003});}
    else if(kind==='rps-scissors'){play({frequency:980,end:235,duration:.095,type:'sawtooth',volume:.24,attack:.002,pluck:true});play({frequency:660,end:185,duration:.115,type:'triangle',volume:.21,delay:.034,attack:.002});}
    else if(kind==='rps-paper'){play({frequency:650,end:135,duration:.10,type:'square',volume:.23,attack:.002,pluck:true});play({frequency:320,end:160,duration:.13,type:'triangle',volume:.20,delay:.036,attack:.002});}
    else if(kind==='battle-start'){play({frequency:260,end:390,duration:.18,volume:.05});play({frequency:520,end:780,duration:.21,volume:.055,delay:.14});}
    else if(kind==='countdown'){play({frequency:145,end:62,duration:.17,type:'triangle',volume:.09});play({frequency:85,end:42,duration:.12,type:'sawtooth',volume:.042,delay:.025});}
    else if(kind==='tension-clock-normal'){play({frequency:145,end:62,duration:.17,type:'triangle',volume:.09});play({frequency:85,end:42,duration:.12,type:'sawtooth',volume:.042,delay:.025});}
    else if(kind==='tension-clock-0'){
      play({frequency:230,end:60,duration:.12,type:'triangle',volume:.095,attack:.004,pluck:true});
    }
    else if(['tension-clock-3','tension-clock-2','tension-clock-1'].includes(kind)){
      const urgency=3-Number(kind.at(-1));
      // Three short, dry heartbeat-like transients. Increasing urgency changes
      // spacing and texture, not a tune; the clock remains a single tick event.
      play({frequency:150+urgency*30,end:57+urgency*7,duration:.12,type:'triangle',volume:.078+urgency*.010,attack:.004,pluck:true});
      play({frequency:370+urgency*80,end:150,duration:.060,type:'square',volume:.031+urgency*.006,attack:.004,pluck:true,delay:.008});
      play({frequency:125+urgency*22,end:58,duration:.096,type:'triangle',volume:.060+urgency*.010,attack:.004,pluck:true,delay:.18-urgency*.035});
    }
    else if(kind==='tension-windup'){
      play({frequency:390,end:140,duration:.14,type:'triangle',volume:.037,attack:.006,pluck:true});
      play({frequency:82,end:145,duration:.18,type:'sawtooth',volume:.022,attack:.025});
    }
    else if(kind==='tension-special-windup'){
      // A low rising pressure sound followed by a short withheld breath.
      play({frequency:65,end:205,duration:.34,type:'triangle',volume:.060,attack:.04});
      play({frequency:150,end:820,duration:.26,type:'sawtooth',volume:.038,delay:.03,attack:.035});
    }
    else if(kind==='arcade-contact-body'){
      play({frequency:135,end:45,duration:.125,type:'triangle',volume:.064,attack:.004,pluck:true});
    }
    else if(kind==='arcade-contact-heavy'){
      play({frequency:116,end:32,duration:.155,type:'triangle',volume:.057,attack:.004,pluck:true});
    }
    else if(kind==='rps-reveal'){play({frequency:490,end:890,duration:.12,type:'triangle',volume:.055});}
    else if(kind==='timeout'){play({frequency:470,end:170,duration:.28,type:'sawtooth',volume:.055});}
    else if(kind==='assist'){play({frequency:560,end:840,duration:.15,type:'sine',volume:.048});play({frequency:780,end:1140,duration:.16,volume:.04,delay:.11});}
    else if(kind==='special-ready'){play({frequency:590,end:780,duration:.15,volume:.04});play({frequency:880,end:1180,duration:.22,volume:.055,delay:.14});}
    else if(kind==='special-thunder'){play({frequency:1050,end:170,duration:.19,type:'sawtooth',volume:.065});play({frequency:110,end:45,duration:.24,type:'triangle',volume:.075,delay:.07});}
    else if(kind==='special-slash'){play({frequency:1300,end:350,duration:.11,type:'triangle',volume:.06});play({frequency:1550,end:310,duration:.12,type:'sawtooth',volume:.045,delay:.14});}
    else if(kind==='special-quake'){play({frequency:125,end:38,duration:.36,type:'triangle',volume:.095});play({frequency:85,end:40,duration:.22,type:'sawtooth',volume:.05,delay:.075});}
    else if(kind==='special-cyclone'){play({frequency:310,end:940,duration:.33,type:'sine',volume:.052});play({frequency:920,end:280,duration:.25,type:'triangle',volume:.055,delay:.13});}
    else if(kind==='special-flare'){play({frequency:230,end:970,duration:.29,type:'sawtooth',volume:.055});play({frequency:980,end:180,duration:.23,type:'triangle',volume:.075,delay:.19});}
    else if(kind==='special-starlight'){play({frequency:760,end:1420,duration:.27,type:'sine',volume:.065});play({frequency:1170,end:390,duration:.32,type:'triangle',volume:.06,delay:.17});}
    else if(kind==='special'){play({frequency:190,end:640,duration:.27,type:'sawtooth',volume:.065});play({frequency:820,end:170,duration:.3,volume:.075,delay:.16});}
    else if(kind==='hit-dealt'){play({frequency:215,end:76,duration:.16,type:'sawtooth',volume:.085});play({frequency:115,end:48,duration:.21,type:'triangle',volume:.065,delay:.035});}
    else if(kind==='hit-received'){play({frequency:165,end:62,duration:.2,type:'square',volume:.067});play({frequency:88,end:40,duration:.25,type:'triangle',volume:.052,delay:.045});}
    else if(kind==='tie'){play({frequency:370,end:355,duration:.1,type:'sine',volume:.04});play({frequency:440,end:420,duration:.11,type:'sine',volume:.035,delay:.11});}
    else if(kind==='ko'){play({frequency:350,end:90,duration:.3,volume:.08});play({frequency:180,end:55,duration:.34,type:'sawtooth',volume:.05,delay:.08});}
    else if(kind==='win'){[440,554,659,880].forEach((frequency,i)=>play({frequency,end:frequency*1.02,duration:.18,delay:i*.11,volume:.045}));}
    else if(kind==='loss'){[340,260,180].forEach((frequency,i)=>play({frequency,end:frequency*.7,duration:.2,delay:i*.13,volume:.045}));}
    rarityAccent(ctx,kind,rarity,offset,gain);
  }catch{/* Audio is optional: never interrupt a battle. */}
}
// A single locally decoded track per duel. No fallback music, no repeated
// retries during rendering, and no stale fetch, decode or resume can replay.
async function startApprovedLoop(ctx,mode,amplitude,token){
 const track=TRACKS[mode];
 const controller=typeof AbortController==='function'?new AbortController():null;
 musicAbort=controller;loadPending=true;
 let source=null,gain=null;
 const current=()=>token===musicGeneration&&musicMode===mode&&musicOwnerContext===ctx;
 const canPlay=()=>current()&&!document.hidden&&musicVolume()>0&&ctx.state==='running';
 try{
  if(typeof ctx.decodeAudioData!=='function'||typeof ctx.createBufferSource!=='function'||typeof fetch!=='function')throw Error('Local audio unsupported');
  const response=await fetch(track.url,controller?{signal:controller.signal,cache:'force-cache'}:{cache:'force-cache'});
  if(!canPlay())return;
  if(!response.ok)throw Error('Approved local track missing');
  const bytes=await response.arrayBuffer();
  if(!canPlay())return;
  if(bytes.byteLength!==track.bytes)throw Error('Approved track size mismatch');
  const decoded=await ctx.decodeAudioData(bytes);
  if(!canPlay())return;
  if(!decoded||Math.abs(decoded.duration-track.duration)>.15)throw Error('Approved track duration mismatch');
  source=ctx.createBufferSource();gain=ctx.createGain();
  source.buffer=decoded;source.loop=true;source.loopStart=0;source.loopEnd=decoded.duration;
  gain.gain.setValueAtTime(track.level*amplitude,ctx.currentTime);
  source.connect(gain);gain.connect(musicOutput(ctx));musicSource=source;musicGain=gain;
  source.onended=()=>{if(musicSource===source){musicSource=null;musicGain=null;}try{source.disconnect();gain.disconnect();}catch{}};
  source.start();lastFailure=0;
 }catch{
  if(current()){
   lastFailure=Date.now();
   if(musicSource===source){musicSource=null;musicGain=null;}
   try{source?.stop();}catch{}
   try{source?.disconnect();gain?.disconnect();}catch{}
  }
 }finally{
  if(current()){musicAbort=null;musicPending=false;loadPending=false;}
 }
}
export function startBattleMusic(requestedVolume=musicVolume(),{boss=false,selection=false,crisis=false,intro=false,retryPending=false}={}){
 if(!(requestedVolume>0)||document.hidden||!musicVolume())return;
 const options={boss,selection,crisis,intro,retryPending};
 const plugin=nativeMusicPlugin();
 const mode=intro===true?'intro':selection===true?'selection':boss===true?'boss':crisis===true?'crisis':'normal';
 const amplitude=Math.min(1,Math.max(0,requestedVolume));
 if(plugin){startNativeMusic(plugin,mode,amplitude,options);return;}
 if(nativeMusic)stopBattleMusic();
 startWebBattleMusic(amplitude,options);
}
function startWebBattleMusic(requestedVolume,{boss=false,selection=false,crisis=false,intro=false,retryPending=false}={}){
 if(!(requestedVolume>0)||document.hidden)return;
 const ctx=getContext();if(!ctx)return;
 // Boss's dedicated theme wins over the ordinary crisis theme.
 const mode=intro===true?'intro':selection===true?'selection':boss===true?'boss':crisis===true?'crisis':'normal';
 if(musicMode!==null&&(musicMode!==mode||musicOwnerContext!==ctx))stopBattleMusic();
 const amplitude=Math.min(1,Math.max(0,requestedVolume));
 if(musicSource){
  if(ctx.state==='running')return;
  stopBattleMusic(); // WebKit may interrupt without a visibility event.
 }
 if(loadPending)return;
 if(lastFailure&&(!retryPending||Date.now()-lastFailure<1000))return;
 musicMode=mode;musicOwnerContext=ctx;
 const token=musicGeneration;
 const start=()=>{
  if(token!==musicGeneration){
   if(!musicPending&&!musicSource&&!voices.size&&ctx.state==='running')ctx.suspend().catch(()=>{});
   return;
  }
  if(document.hidden||!musicVolume()||ctx.state!=='running'||musicSource||loadPending){if(!loadPending)musicPending=false;return;}
  musicPending=true;void startApprovedLoop(ctx,mode,amplitude,token);
 };
 if(ctx.state==='running'){start();return;}
 // At most one additional resume from a later genuine input if WebKit
 // leaves the first promise pending. Both compete through the same token.
 if(musicPending&&(!retryPending||resumePending))return;
 if(musicPending)resumePending=true;
 musicPending=true;
 try{
  void Promise.resolve(ctx.resume()).then(start).catch(()=>{if(token===musicGeneration&&!loadPending)musicPending=false;})
   .finally(()=>{if(token===musicGeneration)resumePending=false;});
 }catch{if(token===musicGeneration){musicPending=false;resumePending=false;}}
}
export function stopBattleMusic(){
 restoreMusicMix();
 const native=nativeMusic;nativeMusic=null;
 if(native)optionalNativeCall(native.plugin,'stop',{command:nextNativeCommand()});
 musicGeneration++;musicPending=false;musicMode=null;musicOwnerContext=null;
 resumePending=false;loadPending=false;lastFailure=0;
 const abort=musicAbort,source=musicSource,gain=musicGain;
 musicAbort=null;musicSource=null;musicGain=null;
 try{abort?.abort();}catch{}
 try{source?.stop();}catch{}
 try{source?.disconnect();gain?.disconnect();}catch{}
 for(const osc of musicVoices){try{osc.stop()}catch{}voices.delete(osc)}musicVoices.clear();
}
export function stopBattleEffects(){
 generation++;cancelBattleTension();cancelHandCue();cancelNativeHandCue();
 for(const osc of [...voices]){if(musicVoices.has(osc))continue;try{osc.stop()}catch{}voices.delete(osc);}
 rarityVoices.clear();
}
export function stopBattleSfx({suspend=true,keepSelection=false}={}){
  generation++;cancelBattleTension();cancelHandCue();cancelNativeHandCue();
  const preserve=keepSelection&&musicMode==='selection';
  if(!preserve)stopBattleMusic();
  // Cancel pending scheduled notes before suspending: muted sounds must not
  // unexpectedly replay when the next battle resumes the AudioContext.
  for(const osc of voices){try{osc.stop();}catch{/* already stopped */}}
  voices.clear();rarityVoices.clear();
  if(suspend&&!preserve&&context&&context.state==='running')context.suspend().catch(()=>{});
}
