import test from 'node:test';
import assert from 'node:assert/strict';
import {solo3dPose,groundedPilotPose,CONTACT_POINT,STAGE_CAMERA_Z,STAGE_CAMERA_Y,STAGE_GROUND_OFFSET,STAGE_VIEW_SCALE,STAGE_CANVAS_WIDTH,STAGE_CANVAS_HEIGHT} from '../js/solo-3d-stage.mjs';
import {authoredPilotIndexedData} from '../js/solo-sculpt-pilots.mjs';
import {pilotMotionIdentity,pilotImpactDuration,pilotDustPlan,pilotGroundPixel,PILOT_IMPACT_MS,PILOT_SPECIAL_IMPACT_MS} from '../js/solo-3d-motion.mjs';
const kamui={id:'神威クワガタ',catalogueId:'AI-093',rarity:'SSR'},volne={id:'嵐峰角ヴォルネ',catalogueId:'mv-classic-094',rarity:'SSR'};
const hit=(skillUsed=false,knockout=false,outcome=1)=>Object.freeze({outcome,skillUsed,knockout});
const near=(a,b,eps=1e-6)=>Math.abs(a-b)<eps;
test('two authored pilots have distinct physically readable jaw attack paths',()=>{
 assert.equal(pilotMotionIdentity(kamui),'kamui');assert.equal(pilotMotionIdentity(volne),'volne');
 const pose=(card,opponent,t,power=false)=>solo3dPose('player','impact',hit(power),t,card,opponent);
 const k0=pose(kamui,volne,0),v0=pose(volne,kamui,0);
 assert.ok(pose(kamui,volne,.17).x<k0.x,'Kamui winds back');
 assert.ok(pose(volne,kamui,.20).x<v0.x,'Volne lowers and braces');
 assert.ok(pose(kamui,volne,CONTACT_POINT).x>k0.x+.3,'crescent jaws meet at measured contact');
 assert.ok(pose(volne,kamui,CONTACT_POINT).x>v0.x+.3);
 assert.ok(pose(volne,kamui,.54).tilt<pose(kamui,volne,.54).tilt-.10,'Volne levers distinctly upward');
 assert.ok(pose(volne,kamui,.54,true).tilt<pose(volne,kamui,.54).tilt-.08);
 for(const [card,other] of [[kamui,volne],[volne,kamui]]){
  assert.equal(pose(card,other,.45).pose,'strike');assert.equal(pose(card,other,.45,true).pose,'special');
  assert.equal(pose(card,other,.79).pose,'landing');
  assert.deepEqual(pose(card,other,1,true),solo3dPose('player','ready',null,1,card,other));
  const idle=authoredPilotIndexedData(card,'idle'),wind=authoredPilotIndexedData(card,'windup'),special=authoredPilotIndexedData(card,'special');
  assert.notDeepEqual(idle.data,wind.data);assert.notDeepEqual(wind.data,special.data);
  assert.equal(idle.data.length,special.data.length,'same authored mesh, not a card overlay');
 }
});
test('receiver remains on soil until contact, low jaw clamp differs from lift, KO stays down',()=>{
 const take=(attacker,card,t,power=false,ko=false)=>solo3dPose('cpu','impact',hit(power,ko),t,card,attacker);
 const before=take(kamui,volne,CONTACT_POINT);
 assert.deepEqual(before,solo3dPose('cpu','ready',null,1,volne,kamui));
 assert.equal(take(volne,kamui,CONTACT_POINT).z,0);
 assert.ok(take(volne,kamui,.60).z>take(kamui,volne,.60).z+.12,'long jaw lift');
 assert.ok(take(volne,kamui,.60,true).z>take(volne,kamui,.60,false).z);
 for(const [card,other] of [[kamui,volne],[volne,kamui]]){
  assert.equal(take(other,card,.84,true,true).pose,'knockout');assert.ok(take(other,card,1,true,true).roll>1.3,'KO rolls onto its side');assert.equal(take(other,card,1,true,true).yaw,0);assert.equal(take(other,card,1,true,true).tilt,0);
  assert.equal(take(other,card,.84,false,false).pose,'landing');
  assert.deepEqual(take(other,card,1,true,true),solo3dPose('cpu','result','player',1,card,other));
  assert.deepEqual(take(other,card,1,false,false),solo3dPose('cpu','ready',null,1,card,other));
 }
});
test('both directions, both LODs, every phase maintain actual mesh clearance and bounded movement',()=>{
 const cache=new Map();
 function minZ(card,p,high){
  const key=JSON.stringify([card.id,p.pose,high]);
  if(!cache.has(key))cache.set(key,authoredPilotIndexedData(card,p.pose,high));
  const {data,stride}=cache.get(key),co=Math.cos(p.yaw),si=Math.sin(p.yaw),ct=Math.cos(p.tilt),st=Math.sin(p.tilt),cr=Math.cos(p.roll??0),sr=Math.sin(p.roll??0);
  let min=Infinity,maxX=0,maxY=0;
  for(let i=0;i<data.length;i+=stride){
   const rx=co*p.facing*data[i+1]+si*p.facing*data[i];
   const rz=sr*(si*p.facing*data[i+1]-co*p.facing*data[i])+cr*data[i+2];
   min=Math.min(min,p.z+p.scale*(-st*rx+ct*rz));
   maxX=Math.max(maxX,Math.abs(p.x+p.scale*(ct*rx+st*rz)));
   const wy=p.y+p.scale*(cr*(si*p.facing*data[i+1]-co*p.facing*data[i])-sr*data[i+2]);
   const wz=p.z+p.scale*(-st*rx+ct*rz);
   maxY=Math.max(maxY,Math.abs((wz*STAGE_CAMERA_Z+wy*STAGE_CAMERA_Y-STAGE_GROUND_OFFSET)*STAGE_VIEW_SCALE*STAGE_CANVAS_WIDTH/STAGE_CANVAS_HEIGHT));
  }
  assert.ok(maxX<=.94/STAGE_VIEW_SCALE+1e-6,"full posed mesh is inside horizontal safe area");
  assert.ok(maxY<=.96,"full posed mesh is inside vertical safe area: "+maxY);
  return min;
 }
 for(const [card,other] of [[kamui,volne],[volne,kamui]])for(const side of ['player','cpu'])for(const powerful of [false,true])for(const ko of [false,true])for(const defend of [false,true]){
  const outcome=ko||defend?(side==='player'?-1:1):side==='player'?1:-1;
  let previous;
  for(let tick=0;tick<=100;tick++){
   const p=solo3dPose(side,'impact',hit(powerful,ko,outcome),tick/100,card,other);
   assert.ok([p.x,p.y,p.z,p.scale,p.tilt,p.yaw].every(Number.isFinite));
   assert.ok(Math.abs(p.x)<1.9&&Math.abs(p.tilt)<.75&&p.z>=0&&p.z<=.5);
   if(previous){assert.ok(Math.abs(previous.x-p.x)<.3);assert.ok(Math.abs(previous.tilt-p.tilt)<.3);assert.ok(Math.abs(p.yaw-previous.yaw)<.07,'KO yaw changes in four bounded cached steps');if(!ko)assert.equal(p.yaw,previous.yaw,'ordinary support hull yaw does not churn');}
   previous=p;
   for(const high of [false,true]){
    const grounded=groundedPilotPose(card,p,high);
    assert.ok(near(minZ(card,grounded,high),p.z+.006,0.00001),'actual mesh lowest vertex is above terrain');
   }
  }
 }
});
test('only physical pilot attacks receive bounded visual time and exactly two ground puffs',()=>{
 assert.equal(pilotImpactDuration(kamui,volne,hit()),PILOT_IMPACT_MS);
 assert.equal(pilotImpactDuration(kamui,volne,hit(true)),PILOT_SPECIAL_IMPACT_MS);
 assert.equal(pilotImpactDuration({}, {},hit(true)),null);
 assert.equal(pilotImpactDuration(kamui,volne,{outcome:0}),null);
 assert.deepEqual(pilotDustPlan(kamui,volne,{outcome:0}),[]);
 for(const outcome of [-1,1]){
  const plan=pilotDustPlan(kamui,volne,hit(true,true,outcome));assert.equal(plan.length,2);
  assert.deepEqual(plan.map(p=>p.side),outcome===1?['player','cpu']:['cpu','player']);
  assert.ok(plan[0].t<CONTACT_POINT&&plan[1].t>CONTACT_POINT);
  for(const [w,h] of [[720,360],[640,320],[428,214],[320,160]]){
   const [x,y]=pilotGroundPixel(0,0,w,h,STAGE_CAMERA_Y,STAGE_GROUND_OFFSET,STAGE_VIEW_SCALE);
   assert.equal(x,w/2);assert.ok(y>h/2&&y<h*.75);
  }
 }
});

test('close idle combatants retain a visible jaw gap without sacrificing large silhouettes',()=>{
 function span(card,side,other,high,phase='ready',event=null,t=1){
  const pose=groundedPilotPose(card,solo3dPose(side,phase,event,t,card,other),high);
  const {data,stride}=authoredPilotIndexedData(card,pose.pose,high);
  const co=Math.cos(pose.yaw),si=Math.sin(pose.yaw),ct=Math.cos(pose.tilt),st=Math.sin(pose.tilt);
  let lo=Infinity,hi=-Infinity;
  for(let i=0;i<data.length;i+=stride){
   const x=co*pose.facing*data[i+1]+si*pose.facing*data[i];
   const y=(pose.x+pose.scale*(ct*x+st*data[i+2]))*STAGE_VIEW_SCALE;
   lo=Math.min(lo,y);hi=Math.max(hi,y);
  }
  return [lo,hi];
 }
 for(const [a,b] of [[kamui,volne],[volne,kamui]])for(const high of [false,true]){
  const left=span(a,'player',b,high),right=span(b,'cpu',a,high);
  const gap=right[0]-left[1],width=right[1]-left[0];
  assert.ok(gap>=.018&&gap<=.048,'visible jaw gap at rest: '+gap);
  assert.ok(width>=1.80&&width<=1.88+1e-6,'both insects fill at least 90% of view: '+width);
  const attack=span(a,'player',b,high,'impact',hit(),CONTACT_POINT);
  assert.ok(attack[1]>=right[0],'jaw contact still reaches opposing silhouette');
 }
});
