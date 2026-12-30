/* User-approved natural D voice. One independent, optional voice channel.
 * Kokoro-82M v1.0 / jf_alpha, Apache-2.0 model and voice.
 * Locally synthesized speech only. All six clips bundled; no runtime service. */
(()=>{
'use strict';
const FILES=Object.freeze({"battle_start":"kuromu-battle_start.mp3","special":"kuromu-special.mp3","victory":"kuromu-victory.mp3","gacha":"kuromu-gacha.mp3","ssr":"kuromu-ssr.mp3","lr":"kuromu-lr.mp3"});
const SCOPES=new Set(['home','battle','online','gacha']);
const pref='mushiverse-kuromu-voice-enabled-v1';
const get=(key)=>{try{return localStorage.getItem(key)}catch{return null}};
const number=(key,fallback,max)=>{const v=get(key);const x=v===null?fallback:Number(v);return Math.max(0,Math.min(max,Number.isFinite(x)?x:fallback));};
const enabled=()=>get(pref)!=='false';
let record=null,epoch=0,command=0,drawOpen=false;
const spoken=new Set();
// Warm a silent WebAudio fallback only from a real battle input. This avoids
// relying on delayed HTMLAudio.play in iOS WebKit after READY/impact timers.
let fallbackContext=null;
const decoded=new Map();
function primeBattle(){
 if(!volume('battle')||!validScope('battle')&&!validScope('online'))return;
 try{
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
  if(window.navigator?.audioSession&&window.Capacitor?.isNativePlatform?.())window.navigator.audioSession.type='playback';
  if(!fallbackContext||fallbackContext.state==='closed'){fallbackContext=new C();decoded.clear();}
  const ctx=fallbackContext;
  if(ctx.state!=='running')void Promise.resolve(ctx.resume()).catch(()=>{});
  for(const cue of ['battle_start','special','victory']){
   if(decoded.has(cue))continue;
   const pending=fetch('assets/audio/kuromu/'+FILES[cue]).then(r=>{if(!r.ok)throw Error('voice asset');return r.arrayBuffer()}).then(bytes=>ctx.decodeAudioData(bytes));
   decoded.set(cue,pending);void pending.catch(()=>{if(decoded.get(cue)===pending)decoded.delete(cue)});
  }
 }catch{}
}
const nextCommand=()=>command=Math.max(command+1,Date.now()*1000);
function native(){
 try{
  const cap=window.Capacitor;
  if(!cap?.isNativePlatform?.()||cap.getPlatform?.()!=='ios')return null;
  if(typeof cap.isPluginAvailable==='function'&&!cap.isPluginAvailable('MushiverseKuromuVoice'))return null;
  const p=cap.Plugins?.MushiverseKuromuVoice;return typeof p?.play==='function'&&typeof p?.stop==='function'?p:null;
 }catch{return null;}
}
function call(p,method,payload){try{return Promise.resolve(p[method](payload))}catch{return Promise.reject(new Error('voice unavailable'))}}
function volume(scope){
 if(!enabled()||document.hidden||get('mushiverse-global-sfx-enabled-v1')==='false')return 0;
 if(scope==='battle'||scope==='online'){
  if(get('mushiverse-battle-mute')==='true')return 0;
  return Math.min(1,number('mushiverse-battle-volume',.75,1)*1.25);
 }
 const explicit=get('mushiverse-global-sfx-enabled-v1');
 if((explicit??get('mushiverse-tap-sounds-enabled'))==='false')return 0;
 if(scope==='gacha'&&explicit===null&&get('mushiverse-global-bgm-enabled-v1')===null&&get('mushiverse-screen-ambience')==='false')return 0;
 if(scope==='gacha'&&explicit===null&&get('mushiverse-gacha-mute')==='true')return 0;
 return scope==='gacha'?Math.min(1,number('mushiverse-gacha-volume',.35,.6)*1.8):.75;
}
function validScope(scope){
 if(scope==='gacha')return drawOpen&&document.body?.dataset.screen==='gacha';
 if(scope==='home')return document.body?.dataset.screen==='profile'&&document.getElementById('mvKuromuGuide')?.open===true;
 if(scope==='battle')return !!document.querySelector('.mvBattleV1Dialog[open]');
 if(scope==='online')return !!document.querySelector('#mvOnlineRoomDialog[open]');
 return false;
}
function release(r){if(record===r){record=null;clearTimeout(r.timer);if(r.mix)document.dispatchEvent(new CustomEvent('mushiverse:kuromu-battle-mix',{detail:{active:false}}));}}
function stop(scope){
 if(scope&&record?.scope!==scope)return;
 epoch++;
 const r=record;record=null;if(!r)return;
 clearTimeout(r.timer);
 if(r.audio){try{r.audio.pause();r.audio.currentTime=0}catch{}}
 if(r.source){try{r.source.stop();r.source.disconnect();r.gain?.disconnect()}catch{}}
 if(r.mix)document.dispatchEvent(new CustomEvent('mushiverse:kuromu-battle-mix',{detail:{active:false}}));
 if(r.plugin)void call(r.plugin,'stop',{command:nextCommand()}).catch(()=>{});
}
function live(r){
 try{return record===r&&epoch===r.epoch&&volume(r.scope)>0&&validScope(r.scope)&&(!r.guard||r.guard())}catch{return false}
}
function html(r){
 if(!live(r)){release(r);return;}
 try{
  const a=new Audio('assets/audio/kuromu/'+FILES[r.cue]);
  a.preload='auto';a.loop=false;a.volume=volume(r.scope);r.audio=a;
  if((r.scope==='battle'||r.scope==='online')&&typeof CustomEvent==='function'){r.mix=true;document.dispatchEvent(new CustomEvent('mushiverse:kuromu-battle-mix',{detail:{active:true}}));}
  const finished=()=>release(r);
  a.addEventListener('ended',finished,{once:true});a.addEventListener('error',finished,{once:true});
  Promise.resolve(a.play()).catch(finished);
 }catch{release(r)}
}
function web(r){
 if(!live(r)){release(r);return;}
 const ctx=fallbackContext,pending=decoded.get(r.cue);
 if((r.scope==='battle'||r.scope==='online')&&ctx?.state==='running'&&pending){
  void pending.then(buffer=>{
   if(!live(r)){release(r);return;}
   if(ctx.state!=='running'){html(r);return;}
   try{
    const src=ctx.createBufferSource(),gain=ctx.createGain();src.buffer=buffer;gain.gain.value=volume(r.scope);src.connect(gain);gain.connect(ctx.destination);
    r.source=src;r.gain=gain;r.mix=true;
    document.dispatchEvent(new CustomEvent('mushiverse:kuromu-battle-mix',{detail:{active:true}}));
    src.onended=()=>{try{src.disconnect();gain.disconnect()}catch{}release(r)};
    src.start();
   }catch{try{r.source?.disconnect();r.gain?.disconnect()}catch{}r.source=null;r.gain=null;if(r.mix){r.mix=false;document.dispatchEvent(new CustomEvent('mushiverse:kuromu-battle-mix',{detail:{active:false}}));}html(r);}
  },()=>html(r));return;
 }
 html(r);
}
function play(cue,scope,{delay=0,guard}={}){
 if(!Object.hasOwn(FILES,cue)||!SCOPES.has(scope)||!volume(scope)||!validScope(scope))return false;
 stop();const r={cue,scope,guard,epoch,timer:null,plugin:null,audio:null};record=r;
 const start=()=>{
  if(!live(r)){release(r);return;}
  const p=native();
  if(!p){web(r);return;}
  r.plugin=p;
  // A native refusal is not a completed cue. Recover via the already
  // unlocked local player unless the command was stale or app inactive.
  // Never fall back for success, or replay after a new cue/route/mute.
  const fallback=()=>{if(live(r)){r.plugin=null;web(r)}else release(r);};
  void call(p,'play',{cue,scope,volume:volume(scope),command:nextCommand()}).then(v=>{
   if(!live(r)){release(r);return;}
   if(v?.playing!==true){
    if(v?.reason==='stale'||v?.reason==='inactive')release(r);
    else fallback();
    return;
   }
   r.timer=setTimeout(()=>release(r),Math.ceil((Number(v.duration)||4)*1000)+100);
  },fallback);
 };
 if(delay>0)r.timer=setTimeout(start,Math.min(4000,Math.max(0,delay)));else start();return true;
}
function setEnabled(on){try{localStorage.setItem(pref,String(!!on))}catch{}if(!on)stop();document.dispatchEvent(new Event('mushiverse:kuromu-voice-settings'))}
document.addEventListener('mushiverse:gacha-audio-start',()=>{stop();drawOpen=true;spoken.clear();play('gacha','gacha')});
document.addEventListener('mushiverse:gacha-capsule-card',e=>{
 const d=e.detail;
 if(!drawOpen||!['SSR','LR'].includes(d?.rarity)||![1,10].includes(d.count)||!Number.isInteger(d.index)||d.index<1||d.index>d.count||spoken.has(d.index))return;
 spoken.add(d.index);play(d.rarity.toLowerCase(),'gacha');
});
document.addEventListener('mushiverse:rarity-reveal',e=>{
 if(!drawOpen)return;
 const d=e.detail;
 if(d?.skipped===true){stop('gacha');drawOpen=false;return;}
 // A completed manual reveal already spoke at the opened card, never the summary.
 if(d?.manualComplete!==true&&spoken.size===0&&['SSR','LR'].includes(d?.rarity))play(d.rarity.toLowerCase(),'gacha');
});
function closeGacha(){drawOpen=false;spoken.clear();stop('gacha')}
document.addEventListener('mushiverse:gacha-audio-close',closeGacha);
document.addEventListener('mushiverse:gacha-cinema-mix',e=>{if(e.detail?.phase==='freeze')stop('gacha')});
document.addEventListener('mushiverse:battle-audio-open',()=>{closeGacha();stop('home')});
document.addEventListener('mushiverse:battle-audio-close',()=>stop('battle'));
document.addEventListener('mushiverse:profile-account',()=>{closeGacha();stop()});
document.addEventListener('mushiverse:global-sound-settings',()=>stop());
document.addEventListener('mushiverse:screen-audio-setting',()=>stop());
document.addEventListener('visibilitychange',()=>{if(document.hidden){closeGacha();stop()}});
window.addEventListener('pagehide',()=>{closeGacha();stop()});
window.addEventListener('storage',e=>{if(e.key===null||[pref,'mushiverse-global-sfx-enabled-v1','mushiverse-global-bgm-enabled-v1','mushiverse-tap-sounds-enabled','mushiverse-screen-ambience','mushiverse-gacha-mute','mushiverse-gacha-volume','mushiverse-battle-mute','mushiverse-battle-volume'].includes(e.key))stop()});
if(typeof MutationObserver==='function'&&document.body)new MutationObserver(()=>{if(document.body.dataset.screen!=='gacha')closeGacha();if(record&&!validScope(record.scope))stop()}).observe(document.body,{attributes:true,attributeFilter:['data-screen']});
document.addEventListener('pointerdown',e=>{if(e.isTrusted)primeBattle()},{capture:true,passive:true});
window.mushiverseKuromuVoice=Object.freeze({play,stop,enabled,setEnabled,primeBattle});
})();
