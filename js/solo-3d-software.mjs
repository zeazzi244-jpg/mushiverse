// WebGL-independent recovery for the official battle. Rasterizes the actual
// same procedural 3D mesh in model-space rather than substituting card art.
// Only pose sprites are cached, not 400 meshes or images. The CPU path is
// intentionally lower-detail/8fps motion; prefer hardware where available.
import {stageVertexData,solo3dPose,groundedPilotPose,createPilotSupportCache,resolveSoloModelCard,STAGE_IDLE_PULSE_MS,STAGE_CAMERA_Z,STAGE_CAMERA_Y,STAGE_GROUND_OFFSET,STAGE_VIEW_SCALE,STAGE_CANVAS_WIDTH,STAGE_CANVAS_HEIGHT} from './solo-3d-stage.mjs';
import {insectSpecies} from './battle-insect-mesh.mjs';
export const SOFTWARE_SPRITE_LIMIT=8,SOFTWARE_FRAME_INTERVAL=125,SOFTWARE_ROTATION_STEP=.04;
export function quantizedSoftwarePilotPose(pose){
 const snap=(value,step)=>Math.round((value??0)/step)*step;
 return {...pose,tilt:snap(pose.tilt,.06),yaw:snap(pose.yaw,SOFTWARE_ROTATION_STEP),roll:snap(pose.roll,SOFTWARE_ROTATION_STEP)};
}
const SW=320,SH=224,OX=SW/2,OY=SH*.70,PPU=100;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const light=[-.30,-.65,.92],ln=Math.hypot(...light);
// Exactly the side-on orthographic projection of the GPU renderer, expressed
// in pixels. The depth-sort draws the far triangles before near triangles.
export function projectSoftwareMesh(data,facing=1,yaw=0,pilot=0,tilt=0,roll=0){
 const triangles=[],co=Math.cos(yaw),si=Math.sin(yaw),ct=Math.cos(tilt),st=Math.sin(tilt),cr=Math.cos(roll),sr=Math.sin(roll);
 for(let i=0;i<data.length;i+=30){
  const xy=[],depths=[];
  for(let j=0;j<3;j++){
   const p=i+j*10,xx=facing*data[p+1],yy=-facing*data[p],rx=co*xx-si*yy,ry=si*xx+co*yy,y=cr*ry-sr*data[p+2],rz=sr*ry+cr*data[p+2],x=ct*rx+st*rz,z=-st*rx+ct*rz;
   xy.push(OX+x*PPU,OY-(z*STAGE_CAMERA_Z+y*STAGE_CAMERA_Y)*PPU);depths.push(y*STAGE_CAMERA_Z-z*STAGE_CAMERA_Y);
  }
  const x0=facing*(data[i+4]+data[i+14]+data[i+24]),y0=-facing*(data[i+3]+data[i+13]+data[i+23]),rx=co*x0-si*y0,ry=si*x0+co*y0,z0=data[i+5]+data[i+15]+data[i+25],ny=cr*ry-sr*z0,rz=sr*ry+cr*z0,nx=ct*rx+st*rz,nz=-st*rx+ct*rz;
  const diffuse=Math.max(0,(nx*light[0]+ny*light[1]+nz*light[2])/(Math.hypot(nx,ny,nz)*ln||1));
  const brightness=.76+.84*diffuse,metal=data[i+9],shine=metal*(pilot?.018:metal>.9?.11:.035)*diffuse;
  const pigment=[6,7,8].map(k=>(data[i+k]+data[i+10+k]+data[i+20+k])/3);
  if(pilot){
   // Approximate the same layered material at triangle centres; no texture,
   // extra canvas, pixel loop or resolution increase in recovery mode.
   const y=(data[i+1]+data[i+11]+data[i+21])/3,z=(data[i+2]+data[i+12]+data[i+22])/3,x=(data[i]+data[i+10]+data[i+20])/3;
   const golden=pilot===1&&pigment[0]>1.65*pigment[2]&&pigment[0]>.23;
   const amber=pilot===1&&y<-.06&&z>.23&&metal>.9;
   const lightness=.79+.47*clamp((.299*pigment[0]+.587*pigment[1]+.114*pigment[2])*1.7,0,1);
   const band=clamp((Math.abs(x)-.07)/.21,0,1)*.69;
   const base=golden?[.45,.255,.082]:amber?[.70-.28*band,.43-.23*band,.11-.048*band]:pilot===1?[.076,.059,.045]:[.119,.090,.063];
   const underside=1-clamp((z-.035)/.195,0,1);
   const mottle=.5+.5*Math.sin(x*9+y*7+z*5);
   // Deliberately omit subpixel punctures on coarse CPU triangles: retain
   // softly varying pigment and broad angle-dependent reflected light.
   const hard=clamp((metal-.53)/.37,0,1);
   const norm=Math.hypot(nx,ny,nz)||1,nv=clamp((-ny*STAGE_CAMERA_Z+nz*STAGE_CAMERA_Y)/norm,0,1);
   const edge=(1-nv)**5,reflect=Math.max(0,(-nx*.16-ny*.79+nz*.59)/norm);
   const thorax=clamp((y-.04)/.11,0,1)*(1-clamp((y-.31)/.12,0,1))*hard;
   const reflected=(.020+.044*reflect**(3-.30*thorax)+.055*edge)*hard*(.92+.08*mottle)*(1-.105*thorax);
   const grazing=clamp((1-nv-.15)/.63,0,1);
   const film=[1-.035*grazing,.94+.035*grazing,.79+.060*grazing];
   // Screen-facing light is reflected, never an emissive overlay.
   pigment.splice(0,3,...base.map((v,k)=>(v*lightness*(1-underside*[.15,.21,.25][k])*(.91+.19*mottle)+reflected*film[k])));
  }
  const color=pigment.map(v=>Math.round(clamp(v*brightness+shine,0,1)*255));
  triangles.push({xy,depth:(depths[0]+depths[1]+depths[2])/3,fill:`rgb(${color.join(',')})`});
 }
 triangles.sort((a,b)=>b.depth-a.depth);return triangles;
}
function sprite(card,pose,facing,yaw=0,tilt=0,roll=0){
 const c=document.createElement('canvas');c.width=SW;c.height=SH;
 const ctx=c.getContext('2d',{alpha:true});if(!ctx)throw Error('model canvas unavailable');
 const id=String(card.catalogueId??card.id??card.name),pilot=['AI-093','神威クワガタ'].includes(id)?1:['mv-classic-094','嵐峰角ヴォルネ'].includes(id)?2:0;
 const triangles=projectSoftwareMesh(stageVertexData(card,pose),facing,yaw,pilot,tilt,roll);
 if(!triangles.length)throw Error('empty model');
 for(const {xy,fill} of triangles){ctx.fillStyle=fill;ctx.beginPath();ctx.moveTo(xy[0],xy[1]);ctx.lineTo(xy[2],xy[3]);ctx.lineTo(xy[4],xy[5]);ctx.closePath();ctx.fill();}
 return c;
}
export function createSoloSoftwareStage({player,cpu,assist=null,reducedMotion=false,onFallback=()=>{}}){
 player=resolveSoloModelCard(player);cpu=resolveSoloModelCard(cpu);if(assist)assist=resolveSoloModelCard(assist);
 let canvas,ctx;
 try{canvas=document.createElement('canvas');canvas.width=STAGE_CANVAS_WIDTH;canvas.height=STAGE_CANVAS_HEIGHT;canvas.className='solo3dCanvas';canvas.setAttribute('role','img');canvas.setAttribute('aria-label','昆虫3D対戦（軽量描画）');ctx=canvas.getContext('2d',{alpha:true});if(!ctx)return null;}
 catch{return null;}
 const cache=new Map(),support=createPilotSupportCache(),ppu=canvas.width*STAGE_VIEW_SCALE/2;let frame=0,closed=false,suspended=false,last=null,started=0,duration=1,held=null,drawnAt=-Infinity,serial=0,drawFrames=0,peakSprites=0;
 function cancel(){serial++;if(frame)cancelAnimationFrame(frame);frame=0;}
 function dispose(){if(closed)return;closed=true;cancel();for(const c of cache.values()){c.width=0;c.height=0;}cache.clear();support.clear();canvas.width=0;canvas.height=0;last=null;}
 function fail(){if(!closed){dispose();onFallback();}return false;}
 function getSprite(card,pose){
  const key=JSON.stringify([card.catalogueId??card.id??card.name,card.rarity,insectSpecies(card),pose.pose,pose.facing,pose.yaw??0,pose.meshTilt??0,pose.roll??0]);
  if(cache.has(key)){const s=cache.get(key);cache.delete(key);cache.set(key,s);return s;}
  // Evict backing stores before allocating the next sprite, not afterward.
  // On iOS this avoids bouncing over the intended canvas memory ceiling.
  while(cache.size>=SOFTWARE_SPRITE_LIMIT){const oldest=cache.keys().next().value,c=cache.get(oldest);cache.delete(oldest);c.width=0;c.height=0;}
  const s=sprite(card,pose.pose,pose.facing,pose.yaw??0,pose.meshTilt??0,pose.roll??0);
  cache.set(key,s);peakSprites=Math.max(peakSprites,cache.size);return s;
 }
 function xy(p){return [canvas.width/2+p.x*ppu,canvas.height/2-(p.z*STAGE_CAMERA_Z+p.y*STAGE_CAMERA_Y-STAGE_GROUND_OFFSET)*ppu];}
 function shadow(p){const [x,y]=xy({...p,z:0});ctx.fillStyle='rgba(12,8,4,.50)';ctx.beginPath();ctx.ellipse(x,y,ppu*.80*p.scale,ppu*.19*p.scale,0,0,Math.PI*2);ctx.fill();}
 function model(card,p){const s=getSprite(card,p),[x,y]=xy(p),scale=ppu/PPU*p.scale;ctx.save();try{ctx.translate(x,y);ctx.rotate(p.meshTilt==null?p.tilt:0);ctx.scale(scale,scale);ctx.drawImage(s,-OX,-OY);}finally{ctx.restore();}}
 // Art pilots use quantised true model-space angles (8fps fallback).
 // A continuous yaw/roll previously changed every sprite cache key. Snap
 // both to 2.3 degree steps, and ground the identical model-space rotation.
 function poseFor(card,side,t){const pose=solo3dPose(side,last.phase,last.event,t,card,side==='player'?cpu:player);
  const candidate=quantizedSoftwarePilotPose(pose),grounded=groundedPilotPose(card,candidate,false,support);
  return grounded!==candidate?{...grounded,meshTilt:candidate.tilt}:pose;
 }
 function draw(t){
  if(closed||!last)return false;if(suspended||document.hidden)return true;
  try{ctx.clearRect(0,0,canvas.width,canvas.height);const left=poseFor(player,'player',t),right=poseFor(cpu,'cpu',t);
   shadow(left);shadow(right);if(assist)model(assist,solo3dPose('assist',last.phase,last.event,t,assist));model(player,left);model(cpu,right);drawFrames++;drawnAt=performance.now();return true;
  }catch{return fail();}
 }
 const animating=()=>!reducedMotion&&(last?.phase==='play'||last?.phase==='impact'&&!!last.event?.outcome);
 const progress=(now=performance.now())=>animating()?held??clamp((now-started)/duration,0,1):1;
 function schedule(){if(closed||suspended||document.hidden||frame||!animating()||progress()>=1)return;const token=serial;
  frame=requestAnimationFrame(function tick(now){frame=0;if(closed||token!==serial)return;if(suspended||document.hidden){pause();return;}
   const t=progress(now);if(t<1&&now-drawnAt<SOFTWARE_FRAME_INTERVAL-1){frame=requestAnimationFrame(tick);return;}
   if(draw(t)&&t<1)frame=requestAnimationFrame(tick);
  });
 }
 function present(phase,event=null,ms=900,deferUntilRefresh=false){if(closed)return false;
  if(last?.phase===phase&&last.event===event){
   if(suspended||document.hidden)return true;
   if(held!==null){if(!deferUntilRefresh)return resume();started=performance.now()-held*duration;held=null;}
   if(deferUntilRefresh)return true;
   const ok=draw(progress());if(ok)schedule();return ok;
  }
  cancel();last={phase,event};started=performance.now();duration=phase==='play'?STAGE_IDLE_PULSE_MS:Math.max(1,Math.min(1800,ms));held=null;
  if(suspended||document.hidden){held=animating()?0:1;return true;}
  if(deferUntilRefresh)return true;
  const ok=draw(progress());if(ok)schedule();return ok;
 }
 function pause(){if(closed||suspended)return;held=progress();suspended=true;cancel();}
 function resume(){if(closed)return false;if(document.hidden)return true;suspended=false;if(held!==null){started=performance.now()-held*duration;held=null;}const ok=draw(progress());if(ok)schedule();return ok;}
 function refresh(){const ok=draw(progress());if(ok)schedule();return ok;}
 const metrics=()=>Object.freeze({spriteCount:cache.size,peakSprites,estimatedRgbaBytes:cache.size*SW*SH*4,drawFrames,frameScheduled:!!frame,pilotSupport:support.metrics()});
 if(!present('ready')){dispose();return null;}
 return {canvas,engine:'software',present,refresh,pause,resume,dispose,metrics};
}
