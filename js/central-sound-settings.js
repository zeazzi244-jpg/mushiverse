/* Centralized device-local audio preferences; no account, wallet or network access. */
(()=>{
'use strict';
const K={bgm:'mushiverse-global-bgm-enabled-v1',sfx:'mushiverse-global-sfx-enabled-v1',
 gacha:'mushiverse-gacha-bgm-volume',card:'mushiverse-card-bgm-volume'};
const old={bgm:'mushiverse-screen-ambience',sfx:'mushiverse-tap-sounds-enabled'};
const defaults={gacha:.55,card:.52},max={gacha:.6,card:.65};
const read=k=>{try{return localStorage.getItem(k)}catch{return null}};
const write=(k,v)=>{try{localStorage.setItem(k,String(v));return true}catch{return false}};
const on=kind=>(read(K[kind])??read(old[kind]))!=='false';
function level(kind){
 const raw=read(K[kind]);
 const n=raw===null?defaults[kind]:Number(raw);
 return Math.min(max[kind],Math.max(0,Number.isFinite(n)?n:defaults[kind]));
}
const changed=(gesture=false)=>document.dispatchEvent(new CustomEvent('mushiverse:global-sound-settings',{detail:{gesture:gesture===true}}));
function mount(){
 const parent=document.getElementById('mv128Settings');
 if(!parent||document.getElementById('mvSoundSettings'))return;
 const section=document.createElement('section');section.id='mvSoundSettings';
 section.setAttribute('aria-label','サウンド');
 const heading=document.createElement('h3');heading.textContent='🔊 サウンド';section.append(heading);
 const toggles={},sliders={};
 const makeToggle=(kind,title)=>{
  const row=document.createElement('div'),button=document.createElement('button');
  const tag=document.createElement('span');tag.textContent=title;
  button.type='button';button.id=kind==='bgm'?'mvSoundBgm':'mvSoundSfx';
  button.setAttribute('aria-label',title);
  button.addEventListener('click',event=>{
    const enabled=!on(kind);
    // Explicit global choices are independent. Mirror the older device keys
    // for compatibility; enabling intentionally clears an old combined mute.
    if(!write(K[kind],enabled))return;
    write(old[kind],enabled);
    if(enabled){write('mushiverse-gacha-mute',false);write('mushiverse-battle-mute',false);}
    paint();changed(event.isTrusted);
  });
  row.className='mvSoundToggleRow';row.append(tag,button);section.append(row);toggles[kind]=button;
 };
 makeToggle('bgm','BGM');makeToggle('sfx','効果音');
 const slider=(kind,label)=>{
  const row=document.createElement('label'),caption=document.createElement('span'),input=document.createElement('input'),value=document.createElement('output');
  caption.textContent=label;input.id=kind==='gacha'?'mvSoundGachaBgm':'mvSoundCardBgm';
  input.type='range';input.min='0';input.max=String(Math.round(max[kind]*100));input.step='1';
  input.setAttribute('aria-label',label);
  value.setAttribute('for',input.id);row.className='mvSoundSliderRow';row.append(caption,value,input);
  input.addEventListener('input',event=>{
    const next=Math.min(max[kind],Math.max(0,Number(input.value)/100));
    if(!Number.isFinite(next)||!write(K[kind],next))return;
    paint();changed(event.isTrusted);
  });
  section.append(row);sliders[kind]={input,value};
 };
 slider('gacha','ガチャBGM音量');slider('card','カード画面BGM音量');
 const note=document.createElement('p');note.textContent='音割れを防ぐため、音量の上限を設定しています。';section.append(note);
 function paint(){
  for(const [kind,button] of Object.entries(toggles)){const active=on(kind);button.textContent=active?'ON':'OFF';button.setAttribute('aria-pressed',String(active));}
  for(const [kind,{input,value}] of Object.entries(sliders)){const n=Math.round(level(kind)*100);input.value=String(n);value.textContent=n+'%';}
 }
 parent.append(section);paint();
 window.addEventListener('storage',event=>{if(event.key===null||Object.values(K).includes(event.key)||Object.values(old).includes(event.key)){paint();changed();}});
}
const style=document.createElement('style');style.id='mvSoundSettingsStyle';style.textContent=`
#profile:not(.mv86Expanded) #mvSoundSettings{display:none!important}
#mvSoundSettings {margin:14px 0 4px;padding:12px;display:grid;gap:10px;border:1px solid #6a986d;background:#10251b;color:#f3f9ef;border-radius:12px;text-align:left;box-sizing:border-box}
#mvSoundSettings h3,#mvSoundSettings p {color:#f3f9ef;margin:0}
#mvSoundSettings .mvSoundToggleRow {display:flex;align-items:center;justify-content:space-between;gap:8px}
#mvSoundSettings button {min-width:80px;min-height:44px;border-radius:9px;background:#332c24;color:#fff}
#mvSoundSettings button[aria-pressed="true"] {background:#d3eab6;color:#143023}
#mvSoundSettings .mvSoundSliderRow {display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px;margin:0;color:inherit}
#mvSoundSettings .mvSoundSliderRow input {grid-column:1/-1;min-height:44px;width:100%;accent-color:#e4c86c}
#mvSoundSettings .mvSoundSliderRow output {color:#f0d58a}
.mvScreenAmbience,#mv100AudioToggle,.mvWoodAudio label:has(.mvWoodVolume),.mvWoodAudio label:has(.mvWoodMute),#mvGachaAudioSettings label:has(.mvWoodVolume),#mvGachaAudioSettings label:has(.mvWoodMute){display:none!important}
`;document.head.append(style);
document.addEventListener('DOMContentLoaded',mount,{once:true});mount();
document.addEventListener('mushiverse:home-opened',mount);
})();
