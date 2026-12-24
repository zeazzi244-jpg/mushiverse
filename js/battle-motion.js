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

// Use only the cues already defined by the shared sound module. The formal
// solo route previously emitted the unsupported "hit" identifier.
export function officialBattleAudioCues(event,{durationMs=event?.skillUsed?SPECIAL_IMPACT_MS:IMPACT_MS,reduced=false,assisted=false}={}){
 if(!event)return [];
 const impactDelay=reduced?0:Math.max(.06,Math.min(.35,durationMs*.42/1000));
 const cues=[{kind:'rps-reveal',delay:0,level:.85}];
 if(event.automatic)cues.push({kind:'timeout',delay:0,level:.9});
 if(!event.outcome)cues.push({kind:'tie',delay:impactDelay,level:1});
 else{
  cues.push({kind:event.skillUsed?'special':event.outcome===1?'hit-dealt':'hit-received',delay:impactDelay,level:1.5});
  if(assisted&&event.outcome===1)cues.push({kind:'assist',delay:impactDelay+.03,level:.85});
 }
 if(event.knockout)cues.push({kind:'ko',delay:impactDelay+.08,level:1.3});
 if(event.winner)cues.push({kind:event.winner==='player'?'win':'loss',delay:Math.max(impactDelay+.18,durationMs/1000+.05),level:1});
 return cues;
}
