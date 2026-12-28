// MUSHIVERSE: Gemini gacha presentation proposal, adapted to the settled-card
// manual opener. No queue ownership, settlement, wallet, RNG, or card rendering.
import {createSettledCinematicPlayer} from './gacha-cinematic-cues.mjs';
const HIGH_RARITIES = new Set(['SSR', 'UR', 'LR']);
const RARITIES = new Set(['N','R','SR','SSR','UR','LR']);
const labels = {
 ja:['擬似連 ×1 · 鼓動','擬似連 ×2','……（フリーズ）','逆転昇格演出'],
 en:['Chain ×1 · Pulse','Chain ×2','… Freeze','Upgrade reveal'],
 ko:['연속 ×1 · 고동','연속 ×2','… 정지','승격 연출'],
 'zh-Hans':['连击 ×1 · 心跳','连击 ×2','……冻结','升格演出'],
 'zh-Hant':['連擊 ×1 · 心跳','連擊 ×2','……凍結','升格演出'],
 es:['Cadena ×1 · Pulso','Cadena ×2','… Pausa','Revelación especial'],
 fr:['Série ×1 · Pulsation','Série ×2','… Pause','Révélation spéciale'],
 de:['Kette ×1 · Puls','Kette ×2','… Pause','Spezialenthüllung']
};
export function createPachinkoGachaController({
 paint, clear, cue=()=>{}, active=()=>true, reduced=()=>false,
 schedule=setTimeout, unschedule=clearTimeout, locale=()=> 'ja'
}){
 let generation=0, timers=new Set();
 function close(){
  generation++;
  for(const id of timers)unschedule(id);
  timers.clear();
  try{clear();}catch{/* presentation only */}
 }
 function play({rarity,index,count}={}){
  close();
  if(![1,10].includes(count)||!Number.isInteger(index)||index<1||index>count||!RARITIES.has(rarity)||reduced()||!active())return false;
  const mine=generation, high=HIGH_RARITIES.has(rarity), strings=labels[locale()]||labels.en;
  const safe=()=>mine===generation&&active()&&!reduced();
  function step(phase,text,tier='neutral',sound){
   if(!safe())return;
   try{paint({phase,text,tier});if(sound)cue({phase:sound,index,count});}catch{/* never interrupt the card */}
  }
  function later(ms,fn){
   const id=schedule(()=>{timers.delete(id);if(mine!==generation)return;if(!safe()){close();return;}fn();},ms);
   timers.add(id);
  }
  // Both neutral steps are identical for every settled rarity. No future-card
  // tier, fake loss, or RNG-dependent hint. Pause new SE before the real reveal.
  step('pulse',strings[0],'neutral','heartbeat');
  later(550,()=>step('chain',strings[1]));
  later(700,()=>step('freeze',strings[2]));
  later(1100,()=>{
   if(high) step('upgrade',rarity+' · '+strings[3],rarity,rarity==='LR'?'revival':'goldHit');
   else close();
  });
  later(2350,close);
  return true;
 }
 return Object.freeze({play,close});
}
if(typeof window!=='undefined'){
 window.mushiverseCreatePachinkoGachaController=({stage,overlay,allowed,locale})=>{
  const omen=document.createElement('div');
  omen.className='mvPachinkoOmen';omen.hidden=true;omen.setAttribute('aria-hidden','true');
  stage.append(omen);
  const media=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const film=document.createElement('div');
  film.className='mvGachaCinematic';film.hidden=true;film.setAttribute('aria-hidden','true');
  const beam=document.createElement('div');beam.className='mvCineBeam';
  const bolt=document.createElement('div');bolt.className='mvCineBolt';
  const smoke=document.createElement('div');smoke.className='mvCineSmoke';
  const banner=document.createElement('div');banner.className='mvCineBanner';
  const particles=document.createElement('div');particles.className='mvCineParticles';
  const reserve=document.createElement('div');reserve.className='mvV5Reserve';
  for(const color of ['white','blue','green','red','gold','rainbow']){const jewel=document.createElement('i');jewel.dataset.color=color;reserve.append(jewel);}
  const role=document.createElement('img');role.className='mvV5Role';role.alt='';role.decoding='async';role.hidden=true;
  const wave=document.createElement('div');wave.className='mvV5Wave';
  for(let i=0;i<6;i++){const spark=document.createElement('i');spark.style.setProperty('--i',String(i));particles.append(spark);}
  film.append(beam,bolt,smoke,wave,particles,role,reserve,banner);stage.append(film);
  const active=()=>allowed()&&overlay.isConnected&&!document.hidden&&document.body.dataset.screen==='gacha';
  const reduced=()=>media?.matches===true||document.body.classList.contains('forceReduce')||document.body.classList.contains('mvGachaEco')||overlay.dataset.motion==='still';
  let current={isNew:false,name:''},position=null;
  const cinematic=createSettledCinematicPlayer({
   active,reduced,
   paint:plan=>{
    film.dataset.effect=plan.effect;film.dataset.high=String(plan.blackout);
    film.dataset.lightning=String(plan.lightning);film.dataset.new=String(plan.isNew);
    film.dataset.exclusive=String(plan.exclusiveCutIn);
    film.dataset.role=plan.role;film.dataset.reserve=plan.reserve;film.dataset.shift=plan.shift;
    role.hidden=plan.role==='none';
    if(role.hidden)role.removeAttribute('src');
    else role.src='assets/gacha/v5/mech_'+plan.role+'.svg';
    if(position&&plan.role!=='none')document.dispatchEvent(new CustomEvent('mushiverse:gacha-pachinko-cue',{detail:{...position,phase:'v5Role'}}));
    film.style.setProperty('--cine-duration',plan.duration+'ms');
    banner.textContent=plan.banner;film.hidden=false;
   },
   clear:()=>{film.hidden=true;for(const key of ['effect','high','lightning','new','exclusive','role','reserve','shift'])delete film.dataset[key];role.hidden=true;role.removeAttribute('src');banner.textContent='';}
  });
  const controller=createPachinkoGachaController({
   paint:({phase,text,tier})=>{omen.textContent=text;omen.dataset.phase=phase;omen.dataset.tier=tier;omen.hidden=false;},
   clear:()=>{omen.hidden=true;omen.textContent='';delete omen.dataset.phase;delete omen.dataset.tier;},
   cue:detail=>document.dispatchEvent(new CustomEvent('mushiverse:gacha-pachinko-cue',{detail})),
   active,reduced,
   locale
  });
  const cancel=()=>{position=null;controller.close();cinematic.close();};
  const visibility=()=>{if(document.hidden)cancel();};
  const motion=()=>{if(media?.matches)cancel();};
  const watcher=new MutationObserver(()=>{if(document.body.dataset.screen!=='gacha'||document.body.classList.contains('forceReduce')||document.body.classList.contains('mvGachaEco'))cancel();});
  watcher.observe(document.body,{attributes:true,attributeFilter:['data-screen','class']});
  document.addEventListener('visibilitychange',visibility);
  document.addEventListener('mushiverse:profile-account',cancel);
  document.addEventListener('mushiverse:battle-audio-open',cancel);
  media?.addEventListener?.('change',motion);
  return {
   setCurrent:({isNew=false,name=''}={})=>{current={isNew:isNew===true,name:typeof name==='string'?name:''};},
   play:detail=>{position=detail?{index:detail.index,count:detail.count}:null;const result=controller.play(detail);if(result)cinematic.play({rarity:detail.rarity,...current});else cinematic.close();current={isNew:false,name:''};return result;},
   close:cancel,
   dispose(){cancel();watcher.disconnect();document.removeEventListener('visibilitychange',visibility);document.removeEventListener('mushiverse:profile-account',cancel);document.removeEventListener('mushiverse:battle-audio-open',cancel);media?.removeEventListener?.('change',motion);omen.remove();film.remove();}
  };
 };
}
