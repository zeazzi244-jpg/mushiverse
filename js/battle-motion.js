// Original card lunge and recoil from the animated-duel stage. Paint only.
export const quietMotion=()=>document.hidden || document.body.classList.contains('forceReduce') ||
  document.body.classList.contains('mvGachaEco') || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export function animateStrike(attacker,defender,direction,special) {
  if(quietMotion()||!attacker?.animate||!defender?.animate)return;
  const distance=direction*(special?24:16);
  attacker.animate([{transform:'translateX(0)'},{transform:'translateX('+distance+'px) scale(1.06)',offset:.48},{transform:'translateX(0)'}],{duration:340,easing:'ease-in-out'});
  defender.animate([{transform:'translateX(0)'},{transform:'translateX('+direction*7+'px) rotate('+direction*3+'deg)',offset:.4},{transform:'translateX(0)'}],{duration:230,delay:140,easing:'ease-out'});
}
