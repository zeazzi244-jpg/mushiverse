// Original, synthesized battle sound effects. No external audio files or network use.
// Sound is opt-in and only starts after the player interacts with the battle UI.
let context=null;
function getContext(){
  const Constructor=window.AudioContext||window.webkitAudioContext;
  if(!Constructor||document.hidden)return null;
  try{
    if(!context)context=new Constructor();
    return context;
  }catch{return null;}
}
function tone(ctx,{frequency=220,end=frequency,duration=.12,type='triangle',volume=.08,delay=0}={}){
  const start=ctx.currentTime+delay,osc=ctx.createOscillator(),gain=ctx.createGain();
  osc.type=type;osc.frequency.setValueAtTime(Math.max(30,frequency),start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30,end),start+duration);
  gain.gain.setValueAtTime(.0001,start);
  gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),start+.012);
  gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
  osc.connect(gain);gain.connect(ctx.destination);
  osc.start(start);osc.stop(start+duration+.02);
  osc.onended=()=>{osc.disconnect();gain.disconnect();};
}
export function battleSfx(kind){
  const ctx=getContext();if(!ctx)return;
  if(ctx.state==='suspended'){
    ctx.resume().then(()=>{if(!document.hidden)playSound(ctx,kind);}).catch(()=>{});
    return;
  }
  playSound(ctx,kind);
}
function playSound(ctx,kind){
  if(ctx.state!=='running'||document.hidden)return;
  try{
    if(kind==='select')tone(ctx,{frequency:530,end:690,duration:.085,volume:.035});
    else if(kind==='tie')tone(ctx,{frequency:300,end:290,duration:.14,volume:.035});
    else if(kind==='hit'){tone(ctx,{frequency:155,end:65,duration:.19,type:'sawtooth',volume:.09});tone(ctx,{frequency:470,end:120,duration:.13,volume:.035});}
    else if(kind==='special'){tone(ctx,{frequency:190,end:640,duration:.27,type:'sawtooth',volume:.065});tone(ctx,{frequency:820,end:170,duration:.3,volume:.075,delay:.16});}
    else if(kind==='ko'){tone(ctx,{frequency:350,end:90,duration:.3,volume:.08});tone(ctx,{frequency:180,end:55,duration:.34,type:'sawtooth',volume:.05,delay:.08});}
    else if(kind==='win'){[440,554,659,880].forEach((frequency,i)=>tone(ctx,{frequency,end:frequency*1.02,duration:.18,delay:i*.11,volume:.045}));}
    else if(kind==='loss'){[340,260,180].forEach((frequency,i)=>tone(ctx,{frequency,end:frequency*.7,duration:.2,delay:i*.13,volume:.045}));}
  }catch{/* Audio is optional: never interrupt a battle. */}
}
export function stopBattleSfx(){
  if(context&&context.state==='running')context.suspend().catch(()=>{});
}
