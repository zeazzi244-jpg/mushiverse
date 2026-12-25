// Original, synthesized battle sound effects. No external audio files or network use.
// Sound is opt-in and only starts after the player interacts with the battle UI.
let context=null;
let generation=0;
const voices=new Set(),musicVoices=new Set();
let musicTimer=null,musicPending=false,musicGeneration=0;
let musicMode='battle';
export function setBattleMusicMode(mode){
  const next=['prep','battle','crisis'].includes(mode)?mode:'battle';
  if(next===musicMode)return;
  musicMode=next;
  if(musicTimer!==null||musicPending){stopBattleMusic();startBattleMusic();}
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
// The battle switch is independent of the gacha/ambient sound settings.
export function battleAudioEnabled(){return volume()>0;}
export function setBattleAudioEnabled(enabled){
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
function tone(ctx,{frequency=220,end=frequency,duration=.12,type='triangle',volume=.08,delay=0,music=false,pluck=false}={}){
  const start=ctx.currentTime+delay,osc=ctx.createOscillator(),gain=ctx.createGain();
  osc.type=type;osc.frequency.setValueAtTime(Math.max(30,frequency),start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30,end),start+duration);
  gain.gain.setValueAtTime(.0001,start);
  gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),start+.012);
  if(pluck)gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume*.18),start+Math.min(duration*.62,.12));
  gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
  osc.connect(gain);gain.connect(ctx.destination);
  voices.add(osc);if(music)musicVoices.add(osc);
  osc.start(start);osc.stop(start+duration+.02);
  osc.onended=()=>{voices.delete(osc);musicVoices.delete(osc);osc.disconnect();gain.disconnect();};
}
export function battleSfx(kind,offset=0,level=1){
  const ctx=getContext();if(!ctx)return;
  const requestedGeneration=generation;
  if(ctx.state!=='running'){
    ctx.resume().then(()=>{
      if(requestedGeneration===generation&&!document.hidden){playSound(ctx,kind,offset,level);return;}
      // A mute or background event may happen while resume() is pending.
      // Do not leave the audio engine running silently and wasting battery.
      if(requestedGeneration!==generation&&ctx.state==='running'&&!musicPending&&musicTimer===null&&!voices.size)ctx.suspend().catch(()=>{});
    }).catch(()=>{});
    return;
  }
  playSound(ctx,kind,offset,level);
}
function playSound(ctx,kind,offset=0,level=1){
  if(ctx.state!=='running'||document.hidden)return;
  const gain=Math.min(2.5,Math.max(0,Number.isFinite(level)?level:1))*volume()*2.7;if(!gain)return;
  const play=options=>tone(ctx,{...options,volume:Math.min(.25,(options.volume??.08)*gain),delay:(options.delay||0)+Math.max(0,offset)});
  try{
    if(kind==='select')play({frequency:530,end:690,duration:.085,volume:.035});
    else if(kind==='rps-rock'){play({frequency:310,end:160,duration:.095,type:'square',volume:.065});play({frequency:130,end:75,duration:.12,volume:.045,delay:.035});}
    else if(kind==='rps-scissors'){play({frequency:860,end:490,duration:.07,type:'triangle',volume:.06});play({frequency:990,end:620,duration:.08,type:'triangle',volume:.045,delay:.075});}
    else if(kind==='rps-paper'){play({frequency:430,end:730,duration:.11,type:'sine',volume:.06});play({frequency:710,end:850,duration:.095,type:'triangle',volume:.035,delay:.065});}
    else if(kind==='battle-start'){play({frequency:260,end:390,duration:.18,volume:.05});play({frequency:520,end:780,duration:.21,volume:.055,delay:.14});}
    else if(kind==='countdown'){play({frequency:145,end:62,duration:.17,type:'triangle',volume:.09});play({frequency:85,end:42,duration:.12,type:'sawtooth',volume:.042,delay:.025});}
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
  }catch{/* Audio is optional: never interrupt a battle. */}
}
// Original heavy-metal battle loop: palm-muted power chords, double-kick pulse and snare.
// All sounds are synthesized locally; no downloads, autoplay or copyrighted samples.
const metalRiff=[82.41,82.41,98,82.41,110,82.41,73.42,82.41,
  82.41,123.47,110,98,82.41,73.42,98,82.41];
const metalBass=[41.2,41.2,49,41.2,55,41.2,36.71,41.2];
function metalNote(ctx,frequency,duration,level,delay=0){
  // Slightly detuned sawtooths mimic a thick distorted guitar's harmonic body.
  tone(ctx,{frequency,end:frequency*.997,duration,type:'sawtooth',volume:level,music:true,pluck:true,delay});
  tone(ctx,{frequency:frequency*1.006,end:frequency*1.002,duration:duration*.88,type:'square',volume:level*.38,music:true,pluck:true,delay});
}
export function startBattleMusic(requestedVolume=volume()){
  if(musicPending||!(requestedVolume>0)||document.hidden)return;
  const ctx=getContext();if(!ctx)return;
  if(musicTimer!==null){
    if(ctx.state==='running')return;
    stopBattleMusic(); // iOS can interrupt a context without suspending the page.
  }
  const amplitude=Math.min(1,Math.max(0,requestedVolume)),generation=musicGeneration;
  const start=()=>{
    if(generation!==musicGeneration){if(!musicPending&&musicTimer===null&&!voices.size&&ctx.state==='running')ctx.suspend().catch(()=>{});return}
    musicPending=false;if(document.hidden||ctx.state!=='running'||musicTimer!==null)return;
    let step=0;
    const beat=()=>{
      if(document.hidden||ctx.state!=='running'){stopBattleMusic();return}
      try{
        const position=step%metalRiff.length;
        const crisis=musicMode==='crisis',prep=musicMode==='prep';
        const hz=metalRiff[(position+(crisis?7:prep?3:0))%metalRiff.length]*(crisis?1.12246:1);
        // Tight, palm-muted sixteenth-note riff; power-chord accents on each beat.
        metalNote(ctx,hz,crisis?.17:.125,(crisis?.052:prep?.031:.038)*amplitude);
        if(step%4===0){
          metalNote(ctx,hz*1.5,.235,.019*amplitude);
          metalNote(ctx,hz*2,.21,.014*amplitude);
        }
        // Bass doubles the guitar an octave below, with a controlled low-end tail.
        tone(ctx,{frequency:metalBass[position%metalBass.length],end:metalBass[position%metalBass.length]*.98,
          duration:.17,type:'sawtooth',volume:.027*amplitude,music:true,pluck:true});
        // Double-kick on eighth notes; snare backbeat and short metallic hi-hat.
        tone(ctx,{frequency:145,end:45,duration:.095,type:'sine',volume:(crisis?.12:prep?.073:.095)*amplitude,music:true});
        if(step%4===2)tone(ctx,{frequency:220,end:110,duration:.105,type:'triangle',volume:.052*amplitude,music:true});
        tone(ctx,{frequency:4800,end:2400,duration:.038,type:'square',volume:.006*amplitude,music:true});
        if(crisis&&step%4===0){
          tone(ctx,{frequency:55,end:39,duration:.32,type:'sine',volume:.085*amplitude,music:true});
          tone(ctx,{frequency:311,end:294,duration:.36,type:'sawtooth',volume:.012*amplitude,music:true});
        }
        step++;
      }catch{stopBattleMusic()}
    };
    beat();musicTimer=setInterval(beat,125);
  };
  if(ctx.state!=='running'){musicPending=true;ctx.resume().then(start).catch(()=>{if(generation===musicGeneration)musicPending=false});}else start();
}
export function stopBattleMusic(){
  musicGeneration++;musicPending=false;if(musicTimer!==null)clearInterval(musicTimer);musicTimer=null;
  for(const osc of musicVoices){try{osc.stop()}catch{}voices.delete(osc)}musicVoices.clear();
}
export function stopBattleSfx({suspend=true}={}){
  generation++;stopBattleMusic();
  // Cancel pending scheduled notes before suspending: muted sounds must not
  // unexpectedly replay when the next battle resumes the AudioContext.
  for(const osc of voices){try{osc.stop();}catch{/* already stopped */}}
  voices.clear();
  if(suspend&&context&&context.state==='running')context.suspend().catch(()=>{});
}
