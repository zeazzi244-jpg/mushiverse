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
export function animateStrike(attacker,defender,direction,special) {
  if(quietMotion()||!attacker?.animate||!defender?.animate)return;
  const frames=strikeFrames(direction,special);
  // Finish before the UI advances to the next active insect.
  const duration=special?SPECIAL_IMPACT_MS:IMPACT_MS;
  try{
    attacker.animate(frames.attacker,{duration:Math.round(duration*.8),easing:'ease-in-out'});
    defender.animate(frames.defender,{duration:Math.round(duration*.55),delay:Math.round(duration*.2),easing:'ease-out'});
  }catch{/* Motion is optional; the battle must remain playable. */}
}
