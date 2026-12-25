// Original short compositor animations; no continuous animation loop.
export const quietMotion=()=>document.hidden || document.body.classList.contains('forceReduce') ||
  document.body.classList.contains('mvGachaEco') || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export const IMPACT_MS=480;
export const SPECIAL_IMPACT_MS=720;
export function battleCueTiming(event){
  const duration=(event?.skillUsed?SPECIAL_IMPACT_MS:IMPACT_MS)/1000;
  return Object.freeze({
    knockout:Math.max(.12,duration-.34),
    verdict:duration+.05
  });
}
export function strikeFrames(direction=1,special=false){
  const sign=direction<0?-1:1;
  const distance=sign*(special?24:16);
  return {
    attacker:[
      {transform:'translateX(0) scale(1)'},
      {transform:'translateX('+distance+'px) scale('+(special?1.12:1.06)+')',offset:.48},
      {transform:'translateX(0) scale(1)'}
    ],
    defender:[
      {transform:'translateX(0) rotate(0deg)'},
      {transform:'translateX('+(sign*7)+'px) rotate('+(sign*3)+'deg)',offset:.4},
      {transform:'translateX(0) rotate(0deg)'}
    ]
  };
}
// Different anatomical families attack with different silhouettes and trajectories.
export function speciesStrikeFrames(direction=1,special=false,species='charge'){
 const base=strikeFrames(direction,special),sign=direction<0?-1:1;
 const d=sign*(special?28:19);
 const attacks={
  stag:['translateX('+d+'px) rotate('+sign*8+'deg) scale(1.10)','translateX('+sign*7+'px) rotate('+(-sign*5)+'deg)'],
  rhino:['translate('+d+'px,-7px) rotate('+(-sign*13)+'deg) scale(1.13)','translateX('+sign*8+'px) rotate('+sign*5+'deg)'],
  mantis:['translate('+d+'px,-11px) rotate('+sign*15+'deg) scale(1.07)','translateX('+sign*6+'px) rotate('+(-sign*8)+'deg)'],
  wing:['translate('+d+'px,-20px) scale(1.13)','translate('+sign*8+'px,-8px) scale(1.03)']
 };
 const pair=attacks[species];if(!pair)return base;
 return {attacker:[{transform:'translate(0,0)'},{transform:pair[0],offset:.45},{transform:pair[1],offset:.70},{transform:'translate(0,0)'}],defender:base.defender};
}
export function animateStrike(attacker,defender,direction,special,species='charge') {
  if(quietMotion()||!attacker?.animate||!defender?.animate)return;
  const frames=speciesStrikeFrames(direction,special,species);
  // Finish before the UI advances to the next active insect.
  const duration=special?SPECIAL_IMPACT_MS:IMPACT_MS;
  try{
    attacker.animate(frames.attacker,{duration:Math.round(duration*.8),easing:'ease-in-out'});
    defender.animate(frames.defender,{duration:Math.round(duration*.55),delay:Math.round(duration*.2),easing:'ease-out'});
  }catch{/* Motion is optional; the battle must remain playable. */}
}

/* Presentation timing is independent of the already-settled game result. The
   reduced-motion path preserves a short, readable reveal and static contact. */
export function arcadeBeatTiming(event,quiet=false){
 if(quiet)return Object.freeze({reveal:280,lunge:0,contact:270});
 if(!event?.outcome)return Object.freeze({reveal:380,lunge:0,contact:300});
 return Object.freeze({reveal:420,lunge:event.skillUsed?480:240,contact:event.skillUsed?720:480});
}
export function arcadeBeatFrames(direction=1,event={},species='charge',step='lunge'){
 const sign=direction<0?-1:1,special=event.skillUsed===true;
 const tilt={stag:4,rhino:-5,mantis:6,wing:2,charge:2}[species]??2;
 const home='translate(0,0) rotate(0deg) scale(1)';
 const peak='translate('+sign*(special?32:24)+'%,'+(species==='wing'?-5:0)+'%) rotate('+(sign*tilt)+'deg) scale('+(special?1.09:1.045)+')';
 const recoil='translate('+sign*(special?12:8)+'%,2%) rotate('+sign*(special?7:4)+'deg) scale(.965)';
 if(step==='lunge')return {
  attacker:[{transform:home,offset:0},{transform:'translateX('+(-sign*(special?9:5))+'%) scale(.97)',offset:.34},{transform:peak,offset:1}],
  defender:null
 };
 return {
  attacker:[{transform:peak,offset:0},{transform:peak,offset:.12},{transform:home,offset:.82},{transform:home,offset:1}],
  defender:event.knockout?[{transform:home,opacity:1,offset:0},{transform:recoil,opacity:1,offset:.18},{transform:'translateY(6%) rotate('+sign*5+'deg)',opacity:.48,offset:1}]:
   [{transform:home,offset:0},{transform:recoil,offset:.19},{transform:'translateX('+(-sign*1)+'%) rotate('+(-sign*1)+'deg)',offset:.58},{transform:home,offset:1}]
 };
}
export function animateArcadeBeat(attacker,defender,direction,event,species,step,duration,elapsed=0){
 if(quietMotion()||!attacker?.animate||!defender?.animate)return;
 const frames=arcadeBeatFrames(direction,event,species,step);
 try{
  const options={duration,easing:step==='lunge'?'cubic-bezier(.44,.02,.38,1)':'ease-out',fill:'both'};
  const a=attacker.animate(frames.attacker,options);
  if(a)a.currentTime=Math.max(0,Math.min(duration,elapsed));
  if(frames.defender){
   const d=defender.animate(frames.defender,options);if(d)d.currentTime=Math.max(0,Math.min(duration,elapsed));
  }
 }catch{/* Paint/static presentation must never prevent a round. */}
}
