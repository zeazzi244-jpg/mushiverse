// Owner-selected existing MP3. Playback only; no synthesis or changes to the score.
export const SOLO_BATTLE_TRACK = new URL('../assets/audio/battle-mindgame-heavy-bass.mp3', import.meta.url).href;
export function createSoloBattleTrack({factory=src=>new Audio(src),volume=()=>.55}={}){
 let player=null,pending=null,active=false,epoch=0;
 function syncVolume(){
  let level=.55;
  try{const value=Number(volume());if(Number.isFinite(value))level=Math.max(0,Math.min(1,value));}catch{}
  try{if(player)player.volume=level;}catch{}
  return level;
 }
 function start(){
  active=true;
  try{
   if(!player){player=factory(SOLO_BATTLE_TRACK);player.preload='auto';player.loop=true;}
   // iOS may ignore programmatic media volume; zero must not start playback.
   if(syncVolume()<=0){stop();return;}
   if(pending||!player.paused)return;
   const token=++epoch;
   // play() remains synchronous with the initiating user gesture on iOS.
   const attempt=player.play();
   if(attempt?.then){
    pending=Promise.resolve(attempt).catch(()=>{}).finally(()=>{
     if(token===epoch)pending=null;
     // A delayed play() completion after mute/close must not restart audio.
     if(!active)try{player?.pause();}catch{}
    });
   }
  }catch{pending=null;}
 }
 function stop({reset=false}={}){
  active=false;epoch++;pending=null;
  if(!player)return;
  try{player.pause();if(reset)player.currentTime=0;}catch{}
 }
 return {start,stop};
}
