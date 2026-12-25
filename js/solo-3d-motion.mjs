// Art-pilot motion is rendering-only. All times within an impact are normalised
// to 0..1; the existing immutable combat event remains the only result source.
export const PILOT_CONTACT_POINT=.42;
export const PILOT_IMPACT_MS=860,PILOT_SPECIAL_IMPACT_MS=1200;
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const smooth=t=>t*t*(3-2*t);
export function pilotMotionIdentity(card){
 const id=card?.catalogueId??card?.id,name=String(card?.name??card?.id??'');
 return id==='AI-093'||name==='神威クワガタ'?'kamui':id==='mv-classic-094'||name==='嵐峰角ヴォルネ'?'volne':null;
}
export function pilotImpactDuration(player,cpu,event){
 return event?.outcome&&(pilotMotionIdentity(player)||pilotMotionIdentity(cpu))?(event.skillUsed?PILOT_SPECIAL_IMPACT_MS:PILOT_IMPACT_MS):null;
}
// Smooth keyframe interpolation avoids snapping the entire insect into or out
// of its attack. Jaw/leg articulation still uses the authored mesh's named poses.
function curve(keys,t){
 if(t<=keys[0][0])return keys[0][1];
 for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){
  const [lo,a]=keys[i-1],[hi,b]=keys[i];return a+(b-a)*smooth(clamp((t-lo)/(hi-lo),0,1));
 }
 return keys.at(-1)[1];
}
const ATTACKS={
 // Kamui's compact crescent jaws clamp and push along the ground.
 kamui:{
  normal:{
   x:[[0,0],[.16,-.075],[.32,.15],[.42,.36],[.54,.40],[.72,.18],[.91,0],[1,0]],
   pitch:[[0,0],[.16,.055],[.34,.11],[.42,.04],[.55,-.075],[.80,.025],[1,0]],
   lift:[[0,0],[.26,0],[.30,.014],[.38,0],[1,0]]
  },
  special:{
   x:[[0,0],[.18,-.12],[.33,.18],[.42,.43],[.55,.48],[.69,.34],[.89,0],[1,0]],
   pitch:[[0,0],[.18,.085],[.33,.16],[.42,.055],[.57,-.17],[.75,-.04],[.92,.035],[1,0]],
   lift:[[0,0],[.28,0],[.36,.023],[.46,0],[.57,.025],[.78,0],[1,0]]
  }
 },
 // Volne's longer branched mandibles scoop underneath and lever upwards.
 volne:{
  normal:{
   x:[[0,0],[.18,-.10],[.32,.16],[.42,.40],[.53,.47],[.68,.27],[.89,0],[1,0]],
   pitch:[[0,0],[.18,.085],[.33,.19],[.42,.035],[.55,-.25],[.73,-.06],[.91,.035],[1,0]],
   lift:[[0,0],[.35,0],[.51,.024],[.76,0],[1,0]]
  },
  special:{
   x:[[0,0],[.20,-.135],[.33,.14],[.42,.43],[.55,.54],[.66,.39],[.90,0],[1,0]],
   pitch:[[0,0],[.20,.11],[.32,.23],[.42,.08],[.54,-.37],[.65,-.26],[.79,.04],[1,0]],
   lift:[[0,0],[.38,0],[.55,.048],[.75,0],[1,0]]
  }
 }
};
export function pilotMotionPose(base,identity,side,phase,event,t,opponentIdentity=null){
 const sign=base.facing,fallen={...base,x:base.x-sign*.29,z:0,tilt:0,yaw:0,roll:1.44,pose:'knockout'};
 if(phase==='result')return event===side?{...base,pose:'victory'}:fallen;
 if(phase==='play'&&t>0&&t<1)return {...base,tilt:sign*.015*Math.sin(Math.PI*2*t)};
 if(phase!=='impact'||!event?.outcome)return base;
 t=clamp(t,0,1);
 if(t===0)return base;
 const isAttack=event.outcome===1?side==='player':side==='cpu',powerful=!!event.skillUsed;
 if(t===1)return !isAttack&&event.knockout?fallen:base;
 if(isAttack){
  const motion=ATTACKS[identity][powerful?'special':'normal'];
  const pose=t<.09?'idle':t<.34?'windup':t<.70?powerful?'special':'strike':t<.90?'landing':'idle';
  return {...base,x:base.x+sign*curve(motion.x,t),tilt:sign*curve(motion.pitch,t),z:curve(motion.lift,t),
   pose};
 }
 if(t<=PILOT_CONTACT_POINT)return base;
 // The receiver's trajectory is selected from the opponent's actual anatomy;
 // a crescent-jaw push stays low, whereas a long-jaw lever produces a true lift.
 const lift=opponentIdentity!=='kamui',a=(t-PILOT_CONTACT_POINT)/(1-PILOT_CONTACT_POINT);
 const height=lift?(powerful?.43:.28):(powerful?.22:.09);
 const push=lift?(powerful?.44:.31):(powerful?.36:.24);
 const rise=curve([[0,0],[.27,height],[.48,height*.80],[.74,0],[1,0]],a);
 const peakPitch=lift?(powerful?.38:.27):(powerful?.25:.14);
 const knock=!!event.knockout;
 const travel=curve(knock?[[0,0],[.35,push],[.73,.34],[1,.29]]:[[0,0],[.38,push],[.72,push*.62],[.93,0],[1,0]],a);
 const pitch=curve(knock?[[0,0],[.22,-peakPitch],[.48,.08],[.76,.04],[1,0]]:[[0,0],[.24,-peakPitch],[.51,-peakPitch*.40],[.76,.14],[1,0]],a);
 const roll=knock?Math.round(curve([[0,0],[.44,0],[.74,1.32],[1,1.44]],a)/.12)*.12:0;
 // Unwind the oblique yaw as the beetle falls onto its side. Keeping
 // yaw combined with pitch at full roll makes the long mandibles a
 // false support leg, lifting the abdomen. Four cached increments
 // avoid per-frame support-hull construction.
 const yaw=knock?(base.yaw??0)*(1-Math.round(curve([[0,0],[.48,0],[.80,1],[1,1]],a)*4)/4):base.yaw;
 return {...base,x:base.x-sign*travel,z:rise,tilt:sign*pitch,roll,yaw,
  pose:knock&&a>=.65?'knockout':a<.67?'recoil':a<.90?'landing':'idle'};
}
// Exactly two short world-space dust bursts: foot push-off and landing.
// Timing shares the motion's contact/landing boundaries; no per-frame particle loop.
export function pilotDustPlan(player,cpu,event){
 if(!pilotImpactDuration(player,cpu,event))return [];
 const attacker=event.outcome===1?'player':'cpu',target=attacker==='player'?'cpu':'player';
 return [
  {side:attacker,t:.26,sample:.26,scale:event.skillUsed?1.10:.86},
  {side:target,t:.79,sample:.85,scale:event.knockout?1.35:event.skillUsed?1.16:.93}
 ];
}
// Convert the renderer's real world ground coordinates into the displayed
// object-fit canvas rectangle. This remains exact at different mobile ratios.
export function pilotGroundPixel(x,y,canvasWidth,canvasHeight,cameraY,groundOffset,viewScale=.465){
 const aspect=canvasWidth/canvasHeight;
 return [canvasWidth*(.5+x*viewScale/2),canvasHeight*(.5-(y*cameraY-groundOffset)*viewScale/2*aspect)];
}
