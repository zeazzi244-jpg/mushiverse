/* Original MUSHIVERSE cinematic RPG cues. No third-party audio or network requests. */
(()=>{'use strict';
const KEY='mushiverse-cinematic-bgm-v1';
const defaults={volume:.28,muted:false};
let settings={...defaults};try{settings={...settings,...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch{}
settings.volume=Math.min(1,Math.max(0,Number(settings.volume)||0));
let ctx,master,timer,mode='none',tick=0,started=false,requested='none';
const themes={
 gacha:{tempo:92,notes:[57,60,64,69,64,60,55,59,62,67,62,59],bass:[45,43,41,43],wave:'sine'},
 battle:{tempo:138,notes:[52,55,59,64,62,59,55,57,60,64,67,64],bass:[40,43,45,38],wave:'triangle'}
};
function persist(){try{localStorage.setItem(KEY,JSON.stringify(settings))}catch{}}
function detect(){
 const g=document.getElementById('gacha');
 if(g&&!g.classList.contains('hide')&&getComputedStyle(g).display!=='none')return 'gacha';
 const duel=document.getElementById('mvDuelOpen');
 const collection=document.getElementById('collection');
 if(requested==='battle'&&collection&&!collection.classList.contains('hide'))return 'battle';
 if(duel&&duel.getAttribute('aria-expanded')==='true')return 'battle';
 return 'none';
}
function note(pitch,when,duration,wave,level){
 if(!ctx||!master)return;
 const osc=ctx.createOscillator(),env=ctx.createGain();
 osc.type=wave;osc.frequency.value=440*Math.pow(2,(pitch-69)/12);
 env.gain.setValueAtTime(.0001,when);
 env.gain.exponentialRampToValueAtTime(level,when+.018);
 env.gain.exponentialRampToValueAtTime(.0001,when+duration);
 osc.connect(env).connect(master);osc.start(when);osc.stop(when+duration+.02);
}
function beat(){
 if(!ctx||ctx.state!=='running'||mode==='none'||document.hidden||settings.muted)return;
 const t=themes[mode],step=60/t.tempo/2,now=ctx.currentTime+.025;
 const n=t.notes[tick%t.notes.length],bass=t.bass[Math.floor(tick/4)%t.bass.length];
 note(n,now,step*.9,t.wave,.12);
 if(tick%4===0)note(bass,now,step*3.6,'sine',.17);
 if(mode==='battle'&&tick%2===0)note(36,now,step*.35,'triangle',.07);
 tick++;
}
function switchTo(next){
 if(next===mode)return;
 mode=next;tick=0;
 if(timer){clearInterval(timer);timer=null}
 if(ctx&&master){master.gain.setTargetAtTime(0,ctx.currentTime,.04)}
 if(next==='none'||!started)return;
 if(ctx){try{master.disconnect()}catch{}master=ctx.createGain();master.gain.value=settings.muted?0:settings.volume;master.connect(ctx.destination)}
 beat();timer=setInterval(beat,60000/themes[next].tempo/2);
}
function sync(){const next=detect();const controls=document.getElementById('mvCinematicMusicControls');if(controls)controls.hidden=next==='none';switchTo(next);if(ctx&&master)master.gain.setTargetAtTime(settings.muted||document.hidden?0:settings.volume,ctx.currentTime,.06)}
// iOS WKWebView suspends Web Audio when another app takes focus. The existing
// timer keeps running but beat() silently returns until the context is resumed.
let resumePending=false;
function resumeOnForeground(){
 if(document.hidden||!started||!ctx||ctx.state==='closed'||resumePending)return;
 if(ctx.state==='running'){sync();return}
 resumePending=true;
 try{
  Promise.resolve(ctx.resume()).then(()=>{
   if(!document.hidden&&ctx.state==='running')sync();
  }).catch(()=>{/* iOS may require a fresh user gesture; retry on interaction. */})
   .finally(()=>{resumePending=false});
 }catch{resumePending=false}
}
function unlock(){
 if(started)return;
 const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
 try{ctx=new C();master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);started=true;ctx.resume().then(sync).catch(()=>{});sync()}catch{}
}
function init(){
 const host=document.createElement('div');host.id='mvCinematicMusicControls';host.innerHTML='<label for="mvCinematicVolume">🎼 BGM音量</label><input id="mvCinematicVolume" type="range" min="0" max="100" step="1" aria-label="BGM音量"><button id="mvCinematicMute" type="button" aria-pressed="false"></button>';
 const css=document.createElement('style');css.textContent='#mvCinematicMusicControls[hidden]{display:none!important}#mvCinematicMusicControls{position:fixed;right:8px;bottom:74px;z-index:999;max-width:320px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:12px 0;padding:10px;border:1px solid #56765c;border-radius:12px;background:#10281d;color:#f3e9cb;font-size:13px}#mvCinematicMusicControls input{width:105px;accent-color:#d9bb75}#mvCinematicMusicControls button{border:1px solid #bba66b;border-radius:8px;background:#274633;color:white;padding:7px 10px}';document.head.append(css);
 document.body.append(host);
 const volume=host.querySelector('input'),mute=host.querySelector('button');
 function paint(){volume.value=String(Math.round(settings.volume*100));mute.textContent=settings.muted?'🔇 BGM OFF':'🔊 BGM ON';mute.setAttribute('aria-pressed',String(!settings.muted))}
 volume.addEventListener('input',()=>{settings.volume=Number(volume.value)/100;persist();sync()});
 mute.addEventListener('click',()=>{settings.muted=!settings.muted;persist();unlock();paint();sync()});paint();
 document.addEventListener('pointerdown',e=>{if(e.target.closest('button,a,input,[role="button"]'))unlock()},{capture:true});
 document.addEventListener('click',e=>{const nav=e.target.closest('nav.nav button');if(nav){requested=nav.id==='mvBattleNav'?'battle':nav.dataset.tab==='gacha'?'gacha':'none';queueMicrotask(sync)}},{capture:true});
 document.addEventListener('visibilitychange',()=>{sync();if(!document.hidden)resumeOnForeground()});
 window.addEventListener('pageshow',resumeOnForeground);
 window.addEventListener('focus',resumeOnForeground);
 document.addEventListener('pointerdown',resumeOnForeground,{capture:true});
 const observer=new MutationObserver(()=>{if(!document.hidden)sync()});
 observer.observe(document.querySelector('main')||document.body,{subtree:true,attributes:true,attributeFilter:['class','aria-expanded']});
 setInterval(sync,1500);sync();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
