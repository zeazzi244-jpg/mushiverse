// Original user-approved KO narration only. The WAV bytes are pinned in the
// offline release bundle; unavailable media never blocks a combat result.
const normal=new URL('../assets/audio/mushiverse_ko_narrator_high_rise_v2.wav',import.meta.url);
const bossVoice=new URL('../assets/audio/mushiverse_boss_ko_narrator_high_rise_v2.wav',import.meta.url);
let active=null,generation=0;
export function isKoNarrationPlaying(){return active!==null;}

export function stopKoNarration(){
 generation++;
 const audio=active;active=null;
 if(!audio)return;
 try{audio.pause();}catch{}
 try{audio.currentTime=0;}catch{}
}

export function playKoNarration({boss=false,enabled=true}={}){
 if(!enabled)return false;
 try{if(globalThis.localStorage?.getItem('mushiverse-global-sfx-enabled-v1')==='false')return false;}catch{}
 stopKoNarration();
 if(typeof globalThis.Audio!=='function')return false;
 const token=generation;
 let audio=null;
 try{
  audio=new globalThis.Audio((boss?bossVoice:normal).href);
  audio.preload='auto';audio.volume=.9;active=audio;
  const release=()=>{
   if(token===generation&&active===audio)stopKoNarration();
  };
  audio.addEventListener('ended',release,{once:true});
  audio.addEventListener('error',release,{once:true});
  Promise.resolve(audio.play()).catch(release);
  return true;
 }catch{
  if(token===generation&&active===audio)stopKoNarration();
  return false;
 }
}
