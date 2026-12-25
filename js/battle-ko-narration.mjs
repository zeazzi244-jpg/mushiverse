// Original MUSHIVERSE KO voice playback. A missing asset never blocks combat.
// Approved assets: high-rise V2, normal and boss versions.
const files={normal:'../assets/audio/mushiverse_ko_narrator_high_rise_v2.wav',boss:'../assets/audio/mushiverse_boss_ko_narrator_high_rise_v2.wav'};
let active=null,token=0;
export function stopKoNarration(){
 token++;
 if(active){active.pause();active.currentTime=0;active=null;}
 try{globalThis.speechSynthesis?.cancel();}catch{}
}
export function playKoNarration({boss=false,enabled=true}={}){
 if(!enabled)return;
 stopKoNarration();
 if(typeof Audio==='undefined')return;
 const id=token;
 const audio=new Audio(new URL(boss?files.boss:files.normal,import.meta.url).href);
 audio.preload='auto';audio.volume=.9;active=audio;
 audio.addEventListener('ended',()=>{if(token===id)active=null;},{once:true});
 // A deployment without the approved WAV can still announce KO; no network TTS.
 const fallback=()=>{
  if(token!==id||active!==audio)return;
  active=null;
  try{
   const synth=globalThis.speechSynthesis;
   if(!synth||typeof SpeechSynthesisUtterance==='undefined')return;
   const utterance=new SpeechSynthesisUtterance('K. O.!');
   utterance.lang='en-US';utterance.rate=.8;utterance.pitch=boss?.7:1;utterance.volume=.9;
   synth.speak(utterance);
  }catch{}
 };
 audio.addEventListener('error',fallback,{once:true});
 audio.play().catch(fallback);
}
