// Owner-selected existing MP3. Playback only; no synthesis or changes to the score.
export const SOLO_BATTLE_TRACK = new URL('../assets/audio/battle-mindgame-heavy-bass.mp3', import.meta.url).href;
export function createSoloBattleTrack({factory=src=>new Audio(src),volume=()=>.55}={}){
 let player=null,pending=null,active=false,epoch=0;
 function syncVolume(){
  if(!player)return;
  try{const value=Number(volume());player.volume=Number.isFinite(value)?Math.max(0,Math.min(1,value)):.55;}catch{}
 }
 function start(){
  active=true;
  try{
   if(!player){player=factory(SOLO_BATTLE_TRACK);player.preload='auto';player.loop=true;}
   syncVolume();
   if(pending||!player.paused)return;
   const token=++epoch;
   // play() remains synchronous with the initiating user gesture on iOS.
   const attempt=player.play();
   if(attempt?.then){
    pending=Promise.resolve(attempt).catch(()=>{}).finally(()=>{
     if(token===epoch){pending=null;if(!active)player?.pause();}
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
