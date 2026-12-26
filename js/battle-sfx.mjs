// Original, synthesized battle sound effects. No external audio files or network use.
// Sound is opt-in and only starts after the player interacts with the battle UI.
let context=null;
let generation=0;
const voices=new Set(),musicVoices=new Set(),rarityVoices=new Set(),tensionVoices=new Set();
let tensionGeneration=0,lastClockSecond=null,musicBus=null,musicBusContext=null;
const MAX_RARITY_VOICES=6;
let musicTimer=null,musicPending=false,musicGeneration=0,musicMode=null,musicOwnerContext=null;
let bossSource=null,bossGain=null,bossFetchAbort=null,bossFailed=false;
let selectionSource=null,selectionGain=null,selectionFailed=false,selectionRetryPending=false;
const SELECTION_TRACK_LEVEL=.52;
// User-approved original boss theme; packaged locally, never streamed.
const bossTrackUrl=new URL('../assets/audio/mushiverse-dread-arena.mp3',import.meta.url);
const BOSS_TRACK_BYTES=848918,BOSS_TRACK_LEVEL=.32;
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
// The battle switch is independent of the gacha/ambient sound settings.
export function battleAudioEnabled(){return volume()>0;}
export function setBattleAudioEnabled(enabled){
 if(!enabled&&(musicMode==='boss'||musicMode==='selection'))stopBattleMusic();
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
  bus.gain.setValueAtTime(1,ctx.currentTime);bus.connect(ctx.destination);
  return bus;
 }catch{return ctx.destination;}
}
function duckMusicFor(seconds,depth=.4){
 if(!musicBus||!musicBusContext||musicBusContext.state!=='running')return;
 try{
  const t=musicBusContext.currentTime,g=musicBus.gain;
  g.cancelScheduledValues(t);
  g.setTargetAtTime(depth,t,.018);
  g.setTargetAtTime(1,t+seconds,.065);
 }catch{}
}
function restoreMusicMix(){
 if(!musicBus||!musicBusContext)return;
 try{
  const t=musicBusContext.currentTime,g=musicBus.gain;
  g.cancelScheduledValues(t);g.setTargetAtTime(1,t,.025);
 }catch{}
}

function tone(ctx,{frequency=220,end=frequency,duration=.12,type='triangle',volume=.08,delay=0,music=false,pluck=false,rarity=false,tension=false,attack=.012}={}){
  const start=ctx.currentTime+delay,osc=ctx.createOscillator(),gain=ctx.createGain();
  osc.type=type;osc.frequency.setValueAtTime(Math.max(30,frequency),start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30,end),start+duration);
  gain.gain.setValueAtTime(.0001,start);
  gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),start+Math.min(duration*.35,attack));
  if(pluck)gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume*.18),start+Math.min(duration*.62,.12));
  gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
  osc.connect(gain);gain.connect(music?musicOutput(ctx):ctx.destination);
  voices.add(osc);if(music)musicVoices.add(osc);if(rarity)rarityVoices.add(osc);if(tension)tensionVoices.add(osc);
  osc.start(start);osc.stop(start+duration+.02);
  osc.onended=()=>{voices.delete(osc);musicVoices.delete(osc);rarityVoices.delete(osc);tensionVoices.delete(osc);osc.disconnect();gain.disconnect();};
}
export function battleSfx(kind,offset=0,level=1,rarity=null){
  const ctx=getContext();if(!ctx)return;
  const requestedGeneration=generation,requestedTensionGeneration=tensionGeneration;
  const isTension=typeof kind==='string'&&kind.startsWith('tension-');
  const stale=()=>requestedGeneration!==generation||(isTension&&requestedTensionGeneration!==tensionGeneration);
  if(ctx.state!=='running'){
    try{void Promise.resolve(ctx.resume()).then(()=>{
      if(!stale()&&!document.hidden){playSound(ctx,kind,offset,level,rarity);return;}
      // A mute or background event may happen while resume() is pending.
      // Do not leave the audio engine running silently and wasting battery.
      if(stale()&&ctx.state==='running'&&!musicPending&&musicTimer===null&&!bossSource&&!selectionSource&&!voices.size)ctx.suspend().catch(()=>{});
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
 if(!battleAudioEnabled()||document.hidden)return;
 cancelBattleTension();
 duckMusicFor(special?.46:.21,special?.17:.48);
 battleSfx(special?'tension-special-windup':'tension-windup');
}
export function battleContactSfx(kind,rarity){
 const event=kind==='attack'?'hit-dealt':kind;
 const special=typeof event==='string'&&(event==='special'||event.startsWith('special-'));
 if(!['hit-dealt','hit-received','special','special-thunder','special-slash','special-quake','special-cyclone','special-flare','special-starlight'].includes(event))return;
 cancelBattleTension();
 if(!battleAudioEnabled()||document.hidden)return;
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
function playSound(ctx,kind,offset=0,level=1,rarity=null){
  if(ctx.state!=='running'||document.hidden)return;
  const gain=Math.min(2.5,Math.max(0,Number.isFinite(level)?level:1))*volume()*2.1;if(!gain)return;
  const play=options=>tone(ctx,{...options,tension:typeof kind==='string'&&kind.startsWith('tension-'),volume:Math.min(.25,(options.volume??.08)*gain),delay:(options.delay||0)+Math.max(0,offset)});
  try{
    if(kind==='card-appear'){rarityAccent(ctx,kind,rarity,offset,gain);return;}
    if(kind==='select')play({frequency:530,end:690,duration:.085,volume:.035});
    else if(kind==='rps-rock'){play({frequency:310,end:160,duration:.095,type:'square',volume:.065});play({frequency:130,end:75,duration:.12,volume:.045,delay:.035});}
    else if(kind==='rps-scissors'){play({frequency:860,end:490,duration:.07,type:'triangle',volume:.06});play({frequency:990,end:620,duration:.08,type:'triangle',volume:.045,delay:.075});}
    else if(kind==='rps-paper'){play({frequency:430,end:730,duration:.11,type:'sine',volume:.06});play({frequency:710,end:850,duration:.095,type:'triangle',volume:.035,delay:.065});}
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
// Original instrumental loop: short forest-like arpeggio with a soft bass pulse, separate from effects.
const battleMelody=[330,392,440,494,440,392,330,294,330,392,523,494,440,392,349,294,
  262,330,392,440,392,330,294,262,294,349,440,494,440,349,330,294];
const battleBass=[82.41,98,110,73.42,82.41,65.41,73.42,82.41];
// Existing original DARK METAL × EDM loop from c12c87b791d57bf5d9bdf851979efc971a28dbc3.
// Preserve the original eight-bar score, oscillator partials and PCM calculation.
let selectionBuffer=null,selectionBufferContext=null;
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

  function selectionSoundtrack(context) {
    if(selectionBuffer&&selectionBufferContext===context)return selectionBuffer;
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
    selectionBuffer=track;selectionBufferContext=context;
    return selectionBuffer;
  }


function startSelectionLoop(ctx,amplitude){
  let source=null,gain=null;
  try{
    if(typeof ctx.createBuffer!=='function'||typeof ctx.createBufferSource!=='function')throw Error('Selection music unavailable');
    const decoded=selectionSoundtrack(ctx);
    source=ctx.createBufferSource();gain=ctx.createGain();
    source.buffer=decoded;source.loop=true;
    gain.gain.setValueAtTime(SELECTION_TRACK_LEVEL*amplitude,ctx.currentTime);
    source.connect(gain);gain.connect(musicOutput(ctx));
    selectionSource=source;selectionGain=gain;
    source.onended=()=>{if(selectionSource===source){selectionSource=null;selectionGain=null;selectionFailed=true;}try{source.disconnect();gain.disconnect();}catch{}};
    source.start();
  }catch{
    selectionFailed=true;
    if(selectionSource===source){selectionSource=null;selectionGain=null;}
    try{source?.stop();}catch{}
    try{source?.disconnect();gain?.disconnect();}catch{}
  }
}
// Decode the same local, approved MP3 into one Web Audio loop. Starting the
// context in the original Start gesture keeps the iOS autoplay path intact.
async function startBossLoop(ctx,amplitude,token){
  const controller=typeof AbortController==='function'?new AbortController():null;
  bossFetchAbort=controller;
  let source=null,gain=null;
  const current=()=>token===musicGeneration&&musicMode==='boss'&&musicOwnerContext===ctx;
  const canPlay=()=>current()&&!document.hidden&&volume()>0&&ctx.state==='running';
  try{
    if(typeof ctx.decodeAudioData!=='function'||typeof ctx.createBufferSource!=='function'||typeof fetch!=='function')throw Error('Local boss audio unavailable');
    const output=musicOutput(ctx); // the same dynamic ducking bus as ordinary battles
    const response=await fetch(bossTrackUrl,controller?{signal:controller.signal}:{});
    if(!canPlay())return;
    if(!response.ok)throw Error('Local boss asset missing');
    const bytes=await response.arrayBuffer();
    if(!canPlay())return;
    if(bytes.byteLength!==BOSS_TRACK_BYTES)throw Error('Local boss asset size mismatch');
    const decoded=await ctx.decodeAudioData(bytes);
    if(!canPlay())return;
    if(!decoded||decoded.duration<35||decoded.duration>36)throw Error('Local boss asset decode mismatch');
    source=ctx.createBufferSource();gain=ctx.createGain();
    source.buffer=decoded;source.loop=true;
    source.loopStart=0;source.loopEnd=decoded.duration;
    gain.gain.setValueAtTime(BOSS_TRACK_LEVEL*amplitude,ctx.currentTime);
    source.connect(gain);gain.connect(output);
    bossSource=source;bossGain=gain;
    source.onended=()=>{if(bossSource===source){bossSource=null;bossGain=null;bossFailed=true;}try{source.disconnect();gain.disconnect();}catch{}};
    source.start();
  }catch{
    if(current()){
      // On a failed local decode, keep effects playable and silence this
      // soundtrack. Never substitute a different song or repeatedly fetch on
      // each hand press. A fresh battle / explicit unmute can try again.
      bossFailed=true;
      if(bossSource===source){bossSource=null;bossGain=null;}
      try{source?.stop();}catch{}
      try{source?.disconnect();gain?.disconnect();}catch{}
    }
  }finally{if(current()){bossFetchAbort=null;musicPending=false;}}
}
export function startBattleMusic(requestedVolume=volume(),{boss=false,selection=false,retryPending=false}={}){
  if(!(requestedVolume>0)||document.hidden)return;
  const ctx=getContext();if(!ctx)return;
  const mode=selection===true?'selection':boss===true?'boss':'normal';
  if(musicMode!==null&&(musicMode!==mode||musicOwnerContext!==ctx))stopBattleMusic();
  const amplitude=Math.min(1,Math.max(0,requestedVolume));
  if(musicPending){
    // A WebView can leave the first resume pending. A subsequent trusted
    // preparation gesture may issue one additional resume, but both callbacks
    // share the same generation and can create only one selection source.
    if(mode==='selection'&&retryPending&&!selectionSource&&!selectionFailed){
      if(ctx.state==='running'){musicPending=false;startSelectionLoop(ctx,amplitude);return;}
      if(!selectionRetryPending){
        const token=musicGeneration;selectionRetryPending=true;
        try{void Promise.resolve(ctx.resume()).then(()=>{
          if(token!==musicGeneration){if(!musicPending&&musicTimer===null&&!bossSource&&!selectionSource&&!voices.size&&ctx.state==='running')ctx.suspend().catch(()=>{});return;}
          if(musicMode!=='selection'||musicOwnerContext!==ctx||document.hidden||!volume()||ctx.state!=='running'||selectionSource||selectionFailed)return;
          musicPending=false;startSelectionLoop(ctx,amplitude);
        }).catch(()=>{}).finally(()=>{if(token===musicGeneration)selectionRetryPending=false;});}
        catch{selectionRetryPending=false;}
      }
    }
    return;
  }
  if(musicTimer!==null||bossSource||bossFailed||selectionSource||selectionFailed){
    if(ctx.state==='running')return;
    stopBattleMusic(); // iOS can interrupt a context without suspending the page.
  }
  musicMode=mode;musicOwnerContext=ctx;
  const generation=musicGeneration;
  const start=()=>{
    if(generation!==musicGeneration){if(!musicPending&&musicTimer===null&&!bossSource&&!selectionSource&&!voices.size&&ctx.state==='running')ctx.suspend().catch(()=>{});return}
    musicPending=false;if(document.hidden||ctx.state!=='running'||musicTimer!==null||bossSource||selectionSource)return;
    if(mode==='boss'){musicPending=true;void startBossLoop(ctx,amplitude,generation);return;}
    if(mode==='selection'){startSelectionLoop(ctx,amplitude);return;}
    let step=0;
    const beat=()=>{
      if(document.hidden||ctx.state!=='running'){stopBattleMusic();return}
      try{
        const hz=battleMelody[step%battleMelody.length];
        // Plucked-guitar-like lead: quick attack, falling pitch and a short tail.
        tone(ctx,{frequency:hz,end:hz*.992,duration:.205,type:'sawtooth',volume:.026*amplitude,music:true,pluck:true});
        tone(ctx,{frequency:hz*2,end:hz*1.98,duration:.095,type:'triangle',volume:.009*amplitude,music:true});
        if(step%4===0)tone(ctx,{frequency:battleBass[Math.floor(step/4)%battleBass.length],duration:.52,type:'sine',volume:.05*amplitude,music:true});
        if(step%2===0)tone(ctx,{frequency:step%4===0?118:190,end:54,duration:.07,type:'triangle',volume:.022*amplitude,music:true});
        step++;
      }catch{stopBattleMusic()}
    };
    beat();musicTimer=setInterval(beat,270);
  };
  if(ctx.state!=='running'){
    musicPending=true;
    try{void Promise.resolve(ctx.resume()).then(start).catch(()=>{if(generation===musicGeneration)musicPending=false});}
    catch{if(generation===musicGeneration)musicPending=false;}
  }else start();
}
export function stopBattleMusic(){
  restoreMusicMix();musicGeneration++;musicPending=false;musicMode=null;musicOwnerContext=null;bossFailed=false;selectionFailed=false;selectionRetryPending=false;
  if(musicTimer!==null)clearInterval(musicTimer);musicTimer=null;
  const prepSource=selectionSource,prepGain=selectionGain;
  selectionSource=null;selectionGain=null;
  try{prepSource?.stop();}catch{}
  try{prepSource?.disconnect();prepGain?.disconnect();}catch{}
  const abort=bossFetchAbort,source=bossSource,gain=bossGain;
  bossFetchAbort=null;bossSource=null;bossGain=null;
  try{abort?.abort();}catch{}
  try{source?.stop();}catch{}
  try{source?.disconnect();gain?.disconnect();}catch{}
  for(const osc of musicVoices){try{osc.stop()}catch{}voices.delete(osc)}musicVoices.clear();
}
export function stopBattleSfx({suspend=true,keepSelection=false}={}){
  generation++;cancelBattleTension();
  const preserve=keepSelection&&musicMode==='selection';
  if(!preserve)stopBattleMusic();
  // Cancel pending scheduled notes before suspending: muted sounds must not
  // unexpectedly replay when the next battle resumes the AudioContext.
  for(const osc of voices){try{osc.stop();}catch{/* already stopped */}}
  voices.clear();rarityVoices.clear();
  if(suspend&&!preserve&&context&&context.state==='running')context.suspend().catch(()=>{});
}
