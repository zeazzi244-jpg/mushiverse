// The formal 1v1 scene. Rendering only; it receives immutable combat snapshots,
// never reads or changes accounts, cards, wallets, rewards or combat outcomes.
import {insectSpecies,insectVisualTier} from './battle-insect-mesh.mjs';
import {soloAnatomy,modelFamily} from './solo-insect-geometry.mjs';
import {modelPalette} from './solo-model-palettes.mjs';
import {pilotCuticleColor,pilotOcclusion,pilotAtlasIdentity,pilotAtlasData,PILOT_ATLAS_SIZE} from './solo-pilot-cuticle.mjs';
import {authoredPilotVertexData,authoredPilotInfo,authoredPilotIndexedData} from './solo-sculpt-pilots.mjs';
import detailKamui from './solo-detail-kamui.mjs';
import detailVolne from './solo-detail-volne.mjs';
import {PILOT_CONTACT_POINT,pilotMotionIdentity,pilotMotionPose} from './solo-3d-motion.mjs';
export const CONTACT_POINT=PILOT_CONTACT_POINT;
export const STAGE_MESH_LIMIT=8;
export const STAGE_GPU_MESH_BYTES=4*1024*1024;
export const STAGE_FRAME_INTERVAL=1000/30;
export const STAGE_IDLE_PULSE_MS=650;
export const STAGE_IDLE_FRAME_INTERVAL=100;
export const STAGE_CAMERA_Z=.94,STAGE_CAMERA_Y=.342,STAGE_GROUND_OFFSET=.20,STAGE_VIEW_SCALE=.465;
// Fixed backing sizes, not DPR-scaling: 338k pixels maximum on each renderer.
export const STAGE_CANVAS_WIDTH=640,STAGE_CANVAS_HEIGHT=528;
// Resolve the project's immutable card ID for presentation only. Legacy saves
// and battle state may carry a display name; aliases resolve to the same model.
// Do not replace the fighter ID used by combat, ownership or rewards.
export function resolveSoloModelCard(card,catalogue=globalThis.window){
 const key=String(card?.catalogueId??card?.name??card?.id??'');
 const row=catalogue?.mushiverseOriginalCardById?.(key)??catalogue?.mushiverseOriginalCard?.(key)??catalogue?.mushiverseClassicCard?.(key)??catalogue?.mushiverseArchivedCard?.(key);
 if(!row?.id||!row.name)return card;
 return Object.freeze({...card,id:row.name,name:row.name,catalogueId:row.id,species:insectSpecies({id:row.name},catalogue)||card?.species});
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function naturalColor(h,metal,mythic,palette=null){
 if(h===-1)return [.027,.028,.038];
 if(mythic)return [.83,.80,.65];
 // High-metal materials are reserved for the two custom sculpt pilots.
 if(metal>=.9){if(h===44)return [.49,.28,.085];if(h===295)return [.28,.115,.39];if(h===286)return [.40,.23,.56];if(h===282)return [.16,.048,.30];if(h===278)return [.083,.031,.16];if(h===271)return [.18,.055,.33];if(h===265)return [.072,.027,.14];}
 const hue=((h%360)+360)%360,s=metal>.65?.28:.24,l=metal>.65?.23:.30;
 const f=n=>{const k=(n+hue/30)%12;return l-s*Math.min(l,1-l)*Math.max(-1,Math.min(k-3,9-k,1))};
 const generic=[f(0),f(8),f(4)];
 if(!palette)return generic;
 const delta=Math.abs(((hue-palette.hue+540)%360)-180);
 // Body pigments follow the original card artwork. Accent hues remain distinct
 // for teeth, spines and wing details rather than painting the whole insect one color.
 if(delta<=21)return palette.base.map((v,i)=>clamp(v*(.88+.14*metal)+generic[i]*.08+Math.min(delta,.9)*.006,.035,.82));
 const accent=palette.accent;
 const dominant=accent.indexOf(Math.max(...accent)),accentHue=dominant===0?((accent[1]-accent[2])/(Math.max(...accent)-Math.min(...accent)||1)*60+360)%360:dominant===1?120+(accent[2]-accent[0])/(Math.max(...accent)-Math.min(...accent)||1)*60:240+(accent[0]-accent[1])/(Math.max(...accent)-Math.min(...accent)||1)*60;
 if(Math.abs(((hue-accentHue+540)%360)-180)<30)return accent.map(v=>v*(metal>.55?.87:.72));
 return generic;
}
// Smooth normals are averaged at coincident vertices of the same material;
// this eliminates faceted toy-like highlights without needing texture downloads.
export function stageVertexData(card,pose='idle'){
 const authored=authoredPilotVertexData(card,pose);if(authored)return authored;
 const mythic=insectVisualTier(card)==='mythic-cinematic',palette=modelPalette(card);
 const faces=soloAnatomy(card,pose),normals=new Map(),faceNormals=new Array(faces.length);
 const key=(p,h,m)=>Math.round(p[0]*100000)+','+Math.round(p[1]*100000)+','+Math.round(p[2]*100000)+'|'+h+'|'+m;
 // Resolve shared vertices once, normalize each unique accumulator once.
 // Avoid rebuilding coordinate strings and short-lived arrays during upload.
 for(let j=0;j<faces.length;j++){
  const [a,b,c,h,m]=faces[j],n=cross(b.map((v,i)=>v-a[i]),c.map((v,i)=>v-a[i]));
  const refs=[];
  for(const p of [a,b,c]){
   const k=key(p,h,m);let sum=normals.get(k);if(!sum){sum=[0,0,0];normals.set(k,sum);}
   sum[0]+=n[0];sum[1]+=n[1];sum[2]+=n[2];refs.push(sum);
  }
  faceNormals[j]=refs;
 }
 for(const n of normals.values()){const length=Math.hypot(n[0],n[1],n[2])||1;n[0]/=length;n[1]/=length;n[2]/=length;}
 const data=new Float32Array(faces.length*30);let i=0;const occlusion=pilotOcclusion(card,faces.length*3);
 for(let j=0;j<faces.length;j++){
  const [a,b,c,h,m]=faces[j],color=naturalColor(h,m,mythic,palette),metal=clamp(m,0,1);
  const points=[a,b,c],refs=faceNormals[j];
  for(let k=0;k<3;k++){const p=points[k],n=refs[k];
   data[i++]=p[0];data[i++]=p[1];data[i++]=p[2];
   data[i++]=n[0];data[i++]=n[1];data[i++]=n[2];
   const pigment=m===.96&&(h===271||h===282)?pilotCuticleColor(card,p,h,m,color):color;const ao=occlusion?occlusion(j*3+k):1;data[i++]=pigment[0]*ao;data[i++]=pigment[1]*ao;data[i++]=pigment[2]*ao;data[i++]=metal;
  }
 }
 return data;
}
// Art-directed in-game body sizes (not biological measurements or combat
// stats). Keep tiny silhouettes readable and large horns inside the arena.
const BODY_SIZE=Object.freeze({stag:[1.00,1.065],rhino:[1.00,1.065],mantis:[.90,1.02],dragonfly:[.89,1.01],butterfly:[.84,.96],moth:[.81,.93],bee:[.73,.85],cicada:[.82,.94],grasshopper:[.83,.96],longhorn:[.86,.98],ladybird:[.60,.72],beetle:[.78,.99],waterstrider:[.70,.82],waterbug:[.80,.93],generic:[.79,.91]});
export function soloModelScale(card){
 const [lo,hi]=BODY_SIZE[modelFamily(card)]??BODY_SIZE.generic;
 const name=String(card?.name??card?.id);if(name==='神威クワガタ')return .99;if(name==='嵐峰角ヴォルネ')return 1.045;
 const identity=String(card?.catalogueId??card?.id??card?.name??'');
 const hash=[...identity].reduce((h,c)=>(Math.imul(h,31)+c.codePointAt(0))>>>0,17);
 return lo+(hi-lo)*(hash/0xffffffff);
}
// The mesh points +Y toward its head. Turn each model toward its opponent,
// with real depth and a fixed oblique camera; a support model stays out of combat.
export function solo3dPose(side,phase,event,t=1,card={},opponentCard=null){
 const sign=side==='player'?1:-1,family=modelFamily(card),scale=soloModelScale(card),base={x:-sign*((['神威クワガタ','嵐峰角ヴォルネ'].includes(String(card?.name??card?.id))?1.23:1.17)-Math.max(0,1-scale)*.22),y:0,z:0,scale,facing:sign,tilt:0,yaw:authoredPilotInfo(card)?-sign*.23:0,pose:'idle'};
 if(side==='assist')return {x:-1.63,y:.64,z:.40,scale:.28,facing:1,tilt:0,yaw:0,pose:'idle'};
 const id=pilotMotionIdentity(card);
 if(id)return pilotMotionPose(base,id,side,phase,event,t,pilotMotionIdentity(opponentCard));
 const fallen={...base,x:base.x-sign*.21,z:.015,pose:'knockout',tilt:sign*.54};
 if(phase==='result')return event===side?{...base,pose:'victory'}:fallen;
 // A brief settling stance at round start: real model-space motion, no
 // perpetual idle RAF or extra geometry buffers. Rest for the rest of the clock.
 if(phase==='play'&&t<1){const pulse=Math.sin(Math.PI*2*clamp(t,0,1));return {...base,tilt:sign*.026*pulse};}
 if(phase!=='impact'||!event?.outcome)return base;
 t=clamp(t,0,1);const attacker=event.outcome===1?'player':'cpu',isAttack=attacker===side;
 const powerful=event.skillUsed,after=clamp((t-CONTACT_POINT)/(1-CONTACT_POINT),0,1);
 const toss=['stag','rhino'].includes(family),leap=['grasshopper','dragonfly','butterfly','moth','bee','cicada','waterstrider'].includes(family);
 if(isAttack){
  const reach=(powerful?.66:.49)+Math.max(0,1-scale)*.17;
  const lunge=t<.18?-Math.sin(t/.18*Math.PI)*.15:t<CONTACT_POINT?clamp((t-.18)/(CONTACT_POINT-.18),0,1)*reach:(1-after)*reach;
  return {...base,x:base.x+sign*lunge,z:(leap?.30:toss?.075:.02)*Math.sin(Math.PI*clamp((t-.16)/.72,0,1)),
   tilt:toss?-sign*lunge*.19:leap?-sign*lunge*.14:0,
   pose:t<.18?'windup':t<.74?powerful?'special':'strike':t<.92?'landing':'idle'};
 }
 if(t<CONTACT_POINT)return base;
 if(t===1)return event.knockout?fallen:base;
 const fly=clamp(after/.70,0,1),arc=4*fly*(1-fly),push=(powerful?.44:.28)*Math.sin(Math.PI*after);
 const height=(toss?(powerful?.48:.30):(powerful?.31:.15))*arc;
 if(event.knockout){
  const settled=clamp((after-.68)/.32,0,1);
  return {...base,x:base.x-sign*(push*(1-settled)+.21*settled),z:height+.015*settled,tilt:sign*(arc*.42+.54*settled),pose:after<.68?'recoil':'knockout'};
 }
 return {...base,x:base.x-sign*push,z:height,tilt:sign*arc*.44,pose:after<.70?'recoil':after<.91?'landing':'idle'};
}
// Cache only packed XYZ positions for each closed authored mesh pose/LOD.
// Facing, yaw, roll and pitch are animated continuously. Keying those angles
// would rebuild and sort the entire high-detail geometry nearly every frame.
// Per-scene cache is explicitly disposed, with a bounded singleton for pure
// stand-alone groundedPilotPose() callers.
export const PILOT_SUPPORT_BYTES=1024*1024,PILOT_SUPPORT_LIMIT=8;
export function createPilotSupportCache(){
 const cache=new Map();let bytes=0,peakBytes=0,builds=0;
 function positions(card,pose,high){
  const info=authoredPilotInfo(card),key=JSON.stringify([info.id,pose,high]);
  if(cache.has(key)){const found=cache.get(key);cache.delete(key);cache.set(key,found);return found;}
  const {data,stride}=authoredPilotIndexedData(card,pose,high);
  const length=data.length/stride*3,needed=length*Float32Array.BYTES_PER_ELEMENT;
  while(cache.size&&(cache.size>=PILOT_SUPPORT_LIMIT||bytes+needed>PILOT_SUPPORT_BYTES)){
   const oldest=cache.keys().next().value,entry=cache.get(oldest);cache.delete(oldest);bytes-=entry.byteLength;
  }
  const xyz=new Float32Array(length);let j=0;
  for(let i=0;i<data.length;i+=stride){xyz[j++]=data[i];xyz[j++]=data[i+1];xyz[j++]=data[i+2];}
  builds++;
  if(needed<=PILOT_SUPPORT_BYTES){cache.set(key,xyz);bytes+=needed;peakBytes=Math.max(peakBytes,bytes);}
  return xyz;
 }
 function clear(){cache.clear();bytes=0;}
 function metrics(){return Object.freeze({count:cache.size,bytes,peakBytes,builds});}
 return {positions,clear,metrics};
}
const standaloneSupportCache=createPilotSupportCache();
// Exact projected support over every position; no approximation or model
// pose change. Compose the WebGL rotation once, then scan using two scalar
// dot products per vertex. No per-frame arrays, sorting or mesh decoding.
export function groundedPilotPose(card,pose,high=true,support=standaloneSupportCache){
 if(!authoredPilotInfo(card)||pose.scale<.4)return pose;
 const xyz=support.positions(card,pose.pose,high);
 const co=Math.cos(pose.yaw??0),si=Math.sin(pose.yaw??0),f=pose.facing;
 const cr=Math.cos(pose.roll??0),sr=Math.sin(pose.roll??0);
 const sn=Math.sin(pose.tilt),cs=Math.cos(pose.tilt);
 const ax=f*(cs*si-sn*sr*co),ay=f*(cs*co+sn*sr*si),az=sn*cr;
 const bx=f*(-sn*si-cs*sr*co),by=f*(-sn*co+cs*sr*si),bz=cs*cr;
 let lowest=Infinity,minX=Infinity,maxX=-Infinity;
 for(let i=0;i<xyz.length;i+=3){
  const x=xyz[i],y=xyz[i+1],z=xyz[i+2];
  lowest=Math.min(lowest,bx*x+by*y+bz*z);
  const projected=pose.scale*(ax*x+ay*y+az*z);
  minX=Math.min(minX,projected);maxX=Math.max(maxX,projected);
 }
 const safeX=(1-.06)/STAGE_VIEW_SCALE;
 return Number.isFinite(lowest)?{...pose,x:clamp(pose.x,-safeX-minX,safeX-maxX),z:pose.z+.006-lowest*pose.scale}:pose;
}
const VERTEX=`attribute vec3 aPosition;attribute vec3 aNormal;attribute vec3 aColor;attribute float aMetal;attribute vec4 aUV;
uniform vec3 uOrigin;uniform float uFacing;uniform float uScale;uniform float uTilt;uniform float uYaw;uniform float uRoll;uniform float uAspect;uniform mediump float uShadow;
varying mediump vec3 vNormal;varying mediump vec3 vColor;varying mediump vec3 vWorld;varying mediump float vMetal;varying mediump vec3 vLocal;varying mediump vec4 vAuthoredUV;
vec3 turn(vec3 p){vec3 q=vec3(uFacing*p.y,-uFacing*p.x,p.z);float a=cos(uYaw),b=sin(uYaw);q=vec3(a*q.x-b*q.y,b*q.x+a*q.y,q.z);float r=cos(uRoll),d=sin(uRoll);q=vec3(q.x,r*q.y-d*q.z,d*q.y+r*q.z);float c=cos(uTilt),s=sin(uTilt);return vec3(c*q.x+s*q.z,q.y,-s*q.x+c*q.z);}
void main(){vec3 world=uOrigin+turn(aPosition)*uScale;vWorld=world;vLocal=aPosition;vNormal=turn(aNormal);vColor=aColor;vMetal=aMetal;vAuthoredUV=aUV;
if(uShadow<0.){vec3 ground=vec3(world.x+.28*world.z,world.y+.39*world.z,0.);gl_Position=vec4(ground.x*${STAGE_VIEW_SCALE},(ground.y*${STAGE_CAMERA_Y}-${STAGE_GROUND_OFFSET})*${STAGE_VIEW_SCALE}*uAspect,.92,1.0);}
else gl_Position=vec4(world.x*${STAGE_VIEW_SCALE},(world.z*${STAGE_CAMERA_Z}+world.y*${STAGE_CAMERA_Y}-${STAGE_GROUND_OFFSET})*${STAGE_VIEW_SCALE}*uAspect,(world.y*${STAGE_CAMERA_Z}-world.z*${STAGE_CAMERA_Y})*.38,1.0);}`;
const FRAGMENT=`precision mediump float;uniform mediump float uShadow;uniform mediump float uPilotKind;uniform sampler2D uPilotAtlas;varying mediump vec3 vNormal;varying mediump vec3 vColor;varying mediump vec3 vWorld;varying mediump float vMetal;varying mediump vec3 vLocal;varying mediump vec4 vAuthoredUV;
void main(){if(uShadow<0.){gl_FragColor=vec4(.022,.015,.009,-uShadow);return;}if(uShadow>0.0){gl_FragColor=vec4(.025,.02,.014,vMetal*uShadow);return;}
vec3 n=normalize(vNormal);if(!gl_FrontFacing)n=-n;
 // Fine sculpted chitin pits and hair-thin growth striae. Rest UV stays
 // fixed as the articulated part moves; highlights follow perturbed normals.
 float pilotDot=0.;
 // Small rounded punctures, staggered by cell rather than a repeating star or stripe.
 // A resting UV field follows each cuticle plate as it articulates.
 if(uPilotKind>2.5&&vMetal>.58){
   vec3 tangent=normalize(cross(n,abs(n.z)>.90?vec3(1.,0.,0.):vec3(0.,0.,1.)));
   vec3 bitangent=cross(n,tangent);
   vec2 d=vAuthoredUV.z>.05?vAuthoredUV.xy*110.:vLocal.xy*65.;
   vec2 cell=floor(d),q=fract(d);
   // Bounded arithmetic is stable even on mediump-only mobile fragments.
   vec2 jitter=fract((cell+vec2(13.7,47.1))*vec2(.19271,.41731)+fract(cell.yx*.3217));
   q-=.5+(jitter-.5)*.34;
   float radial=dot(q,q);
   float point=1.-smoothstep(.011,.046,radial);
   float shoulder=point*smoothstep(.002,.018,radial);
   pilotDot=point*.65;
   n=normalize(n+(tangent*q.x+bitangent*q.y)*shoulder*.055);
 }

vec3 light=normalize(vec3(-.25,-.55,.82));vec3 view=normalize(vec3(0.,-${STAGE_CAMERA_Z},${STAGE_CAMERA_Y}));
float diffuse=max(dot(n,light),0.0);float rim=pow(1.0-max(dot(n,view),0.0),3.0);
// Model-local microtexture stays fixed to the shell while the insect moves.
// A broad low-intensity reflection and tinted rim replace the earlier hot plastic gloss.
float grain=fract(sin(dot(floor(vLocal*110.),vec3(12.9898,33.719,7.233)))*137.58);
float pits=smoothstep(.70,.94,grain);float fine=.91+.14*grain-.07*pits;
float shine=pow(max(dot(n,normalize(light+view)),0.0),mix(12.,34.,vMetal));
float ground=clamp(.68+vWorld.z*1.2,.57,1.0);
vec3 reflection=mix(vec3(.82,.77,.64),normalize(max(vColor,vec3(.035))),.58);
vec3 color=vColor*(.66+.73*diffuse)*ground*fine+reflection*shine*(.035+.17*vMetal)+reflection*rim*.08*vMetal;
if(uPilotKind>2.5){
 // Reference direction: field-photography chitin. The card pigment remains
 // useful as fine intensity variation, but the artwork's baked purple light
 // is not diffuse paint. Kamui has amber-brown wing covers, Volne black-brown.
 vec3 tex=texture2D(uPilotAtlas,vAuthoredUV.xy).rgb;
 float coverage=clamp(vAuthoredUV.z,0.,.68);
 float luminance=dot(mix(vColor,tex,coverage),vec3(.299,.587,.114));
 float golden=step(uPilotKind,3.5)*smoothstep(.03,.15,vColor.r-vColor.b*1.65)*smoothstep(.23,.40,vColor.r);
 float amber=step(uPilotKind,3.5)*smoothstep(.00,.06,-vLocal.y)*smoothstep(.16,.25,vLocal.z)*smoothstep(.90,.96,vMetal);
 float hard=smoothstep(.53,.90,vMetal),ao=clamp(vAuthoredUV.w,.30,1.);
 // Dark brown mandibles, legs and finer dark shell rim; mild warm
 // amber along the wing centre leaves Kamui's head and pronotum distinct.
 float underside=1.-smoothstep(.035,.23,vLocal.z);
 float plate=hard*(1.-underside);
 vec3 neutral=mix(vec3(.076,.059,.045),vec3(.119,.090,.063),step(3.5,uPilotKind));
 neutral=mix(neutral,neutral*vec3(.80,.72,.66),underside*.75);
 float shellBand=smoothstep(.07,.28,abs(vLocal.x));
 vec3 ochre=mix(vec3(.70,.43,.11),vec3(.42,.20,.062),shellBand*.69);
 vec3 pigment=mix(neutral,ochre,amber);
 pigment=mix(pigment,vec3(.45,.255,.082),golden*.86);
 pigment*=mix(.79,1.26,clamp(luminance*1.7,0.,1.));
 vec3 base=pow(max(pigment,vec3(.015)),vec3(2.2));
 // Smooth sclerotized cuticle: broad, very faint pigment variations;
 // finely rounded punctures change roughness but never form bright wrinkles.
 float mottle=.5+.5*sin(vLocal.x*9.+vLocal.y*7.+vLocal.z*5.);
 base*=mix(vec3(.88,.86,.83),vec3(1.13,1.10,1.07),mottle);
 base*=1.-pilotDot*.10*hard;
 // The rounded pronotum is a little rougher than the smooth wing cases.
 // Gradual material boundaries follow the existing anatomical partition.
 float thorax=smoothstep(.04,.15,vLocal.y)*(1.-smoothstep(.31,.43,vLocal.y))*plate;
 float rough=clamp(mix(.51,.245,plate)+.042*thorax+.04*mottle+.075*pilotDot,.24,.58);
 vec3 f0=vec3(.042);
 float nv=max(.025,dot(n,view)),nl=max(0.,dot(n,light));vec3 halfv=normalize(light+view);
 float nh=max(.001,dot(n,halfv)),vh=max(0.,dot(view,halfv));
 float a=rough*rough,a2=a*a,denom=nh*nh*(a2-1.)+1.;
 float d=a2/(3.14159*denom*denom+.0001);
 float k=(rough+1.);k=k*k*.125;
 float gv=nv/(nv*(1.-k)+k),gl=nl/(nl*(1.-k)+k);
 vec3 fresnel=f0+(1.-f0)*pow(1.-vh,5.);
 vec3 brdf=fresnel*d*gv*gl/(4.*nv*max(nl,.02)+.0001);
 vec3 sky=mix(vec3(.22,.17,.11),vec3(.67,.74,.58),clamp(n.z*.5+.5,0.,1.));
 vec3 indirect=base*sky*.86*ao;
 vec3 direct=(base*nl*.98+brdf*nl*1.25)*vec3(1.,.93,.78);
 // Reflected sunlit canopy: broad, nearly neutral softboxes and narrower
 // gaps between leaves. These move with the surface normals, not the card.
 vec3 reflected=reflect(-view,n);
 float upper=clamp(reflected.z,0.,1.);
 float gap=pow(max(dot(reflected,normalize(vec3(-.45,-.3,.83))),0.),8.);
 float fillGap=pow(max(dot(reflected,normalize(vec3(.60,-.15,.78))),0.),11.);
 float leafshade=.78+.22*clamp(reflected.z*.7-reflected.x*.3,0.,1.);
 vec3 canopy=mix(vec3(.045,.039,.030),vec3(.42,.47,.39),upper)*leafshade;
 canopy+=vec3(.98,.95,.85)*(gap*.63+fillGap*.39)*(1.-pilotDot*.13);
 float edge=pow(1.-nv,5.);
 vec3 dielectric=mix(vec3(.034,.037,.035),vec3(.19,.20,.17),edge);
 // Approximate thin-film structural colour in the reflected light only,
 // using a smooth colour transition with view angle, not hue-painted assets.
 // Restrained warm gold on Kamui, olive-brown/neutral silver on Volne.
 float grazing=smoothstep(.15,.78,1.-nv);
 vec3 film=mix(vec3(.99,.84,.55),vec3(.75,.83,.65),grazing);
 film=mix(film,mix(vec3(.87,.75,.53),vec3(.72,.80,.67),grazing),step(3.5,uPilotKind));
 canopy*=mix(vec3(1.),film,.17*plate)*(1.-.105*thorax);
 // AO stays in the existing topology; no fake luminous edge or new shell seam.
 vec3 result=indirect+direct+canopy*dielectric*mix(.29,.94,plate)*ao;
 result+=vec3(.033,.021,.010)*mottle*plate*hard*(1.-edge)*ao*.12;
 result*=mix(.94,1.0,mottle)*(1.-pilotDot*.035*hard);
 // Thin cuticle warms subtly at the amber wing's side rim in sunlight.
 result+=vec3(.16,.072,.015)*amber*shellBand*pow(1.-nv,2.)*.13*ao;
 result=pow(clamp(result*(.81+.19*ao),0.,1.),vec3(.4545));
 gl_FragColor=vec4(result,1.);return;
}
if(vMetal>.9){
 // Iridescent cuticle, fixed to the model; metallic reflections follow
 // curved normals. Gold stays gold instead of becoming rainbow paint.
 float cosV=clamp(dot(n,view),0.,1.);
 float fresnel=pow(1.-cosV,2.6);
 float broad=pow(max(dot(n,normalize(light+view)),0.),10.);
 float sharp=pow(max(dot(n,normalize(light+view)),0.),uPilotKind>2.5?mix(28.,76.,grain):74.);
 float fill=pow(max(dot(n,normalize(vec3(.8,.25,.7))),0.),21.);
 float stria=.5+.5*sin(vLocal.y*27.+vLocal.x*12.+sin(vLocal.y*58.)*.5);
 float grainFine=.81+.19*grain;
 vec3 spectrum=mix(vec3(.08,.24,.61),vec3(.65,.12,.72),smoothstep(.1,.85,cosV+.14*stria));
 vec3 metalTint=vColor.r>vColor.b*1.2?vec3(.87,.57,.20):spectrum;
 float golden=step(vColor.b*1.2,vColor.r);
 vec3 pigment=vColor;
 if(uPilotKind>2.5){pigment=mix(pigment,texture2D(uPilotAtlas,vAuthoredUV.xy).rgb,clamp(vAuthoredUV.z,0.,.85));}
 else if(uPilotKind>.5&&golden<.5){
  float xx=vLocal.x/(uPilotKind<1.5?.94:1.02),yy=vLocal.y/(uPilotKind<1.5?1.:1.04);
  vec2 cell=vec2(0.),uv=vec2(.5);float weight=0.;
  // Individual art-directed surface regions, not a camera-facing card image.
  if(vMetal>.955&&vMetal<.965&&yy<.06){
   float t=clamp((.06-yy)/.93,0.,1.);
   float w=(uPilotKind<1.5?.255:.287)*max(.12,sin(3.14159*(.10+.83*t)));
   uv=vec2(clamp(xx/(w*2.)+.5,0.,1.),t);weight=smoothstep(.28,.40,vLocal.z)*.78;
  }else if(vMetal>.955&&vMetal<.965&&yy<.34){
   cell=vec2(1.,0.);uv=vec2(clamp(xx/.57+.5,0.,1.),clamp((.33-yy)/.38,0.,1.));weight=.82;
  }else if(vMetal>.945&&vMetal<.955&&yy>.28&&yy<.59&&abs(xx)<.22){
   cell=vec2(0.,1.);uv=vec2(clamp(xx/.39+.5,0.,1.),clamp((.57-yy)/.29,0.,1.));weight=.83;
  }else if(vMetal>.965&&yy>.55){
   cell=vec2(1.,1.);uv=vec2(clamp((vLocal.z-.28)*1.5+.2,0.,1.),clamp((yy-.55)/.65,0.,1.));weight=.77;
  }else if(abs(xx)>.25&&vMetal>.9){
   cell=vec2(1.,1.);uv=vec2(clamp(vLocal.z*3.,0.,1.),fract(abs(xx)*2.3+yy*.4));weight=.47;
  }
  vec2 sampleUV=(cell+mix(vec2(.015),vec2(.985),uv))*.5;
  pigment=mix(pigment,texture2D(uPilotAtlas,sampleUV).rgb,weight);
 }
 vec3 diffuseLinear=pow(max(pigment,vec3(.022)),vec3(2.2));
 vec3 studio=mix(vec3(.74,.82,.94),vec3(.94,.78,.42),golden);
 vec3 direct=diffuseLinear*(.45+diffuse*.88)*grainFine*ground;
 vec3 reflec=studio*(.10*broad+.13*fill+.20*sharp)+metalTint*(.065*fresnel+.032*broad);
 color=pow(clamp(direct+reflec,0.,1.),vec3(.4545));
 color+=metalTint*max(0.,pits-.84)*.12;
}
gl_FragColor=vec4(clamp(color,0.,1.),1.);}`;
function compile(gl,type,source){
 const shader=gl.createShader(type);if(!shader)throw Error('shader unavailable');
 gl.shaderSource(shader,source);gl.compileShader(shader);
 if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){gl.deleteShader(shader);throw Error('shader unavailable')}
 return shader;
}
export function createSolo3dStage({player,cpu,assist=null,reducedMotion=false,onFallback=()=>{}}){
 player=resolveSoloModelCard(player);cpu=resolveSoloModelCard(cpu);if(assist)assist=resolveSoloModelCard(assist);
 const canvas=document.createElement('canvas');canvas.width=STAGE_CANVAS_WIDTH;canvas.height=STAGE_CANVAS_HEIGHT;
 canvas.className='solo3dCanvas';canvas.setAttribute('aria-label','昆虫3D対戦プレビュー');canvas.setAttribute('role','img');
 let gl,program,vs,fs,shadowBuffer=null,neutralTexture=null,frame=0,closed=false,suspended=false,last=null,actionStart=0,actionDuration=0,session=0,heldProgress=null,lastFrameAt=-Infinity,meshBytes=0,peakMeshBytes=0,drawFrames=0,attrs,uniform;
 const buffers=new Map(),pilotTextures=new Map(),support=createPilotSupportCache();
 try{
  gl=canvas.getContext('webgl',{alpha:true,antialias:true,powerPreference:'low-power',preserveDrawingBuffer:false})
    ||canvas.getContext('webgl',{alpha:true,antialias:false,preserveDrawingBuffer:false});
  if(!gl)return null;
  vs=compile(gl,gl.VERTEX_SHADER,VERTEX);fs=compile(gl,gl.FRAGMENT_SHADER,FRAGMENT);
  program=gl.createProgram();if(!program)throw Error('program unavailable');gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
  gl.deleteShader(vs);vs=null;gl.deleteShader(fs);fs=null;
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('program unavailable');
  gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
  const shadow=[];for(let i=0;i<32;i++){const v=a=>[.53*Math.cos(a),.97*Math.sin(a),0,0,0,1,0,0,0,0];shadow.push(0,0,0,0,0,1,0,0,0,1,...v(i*Math.PI/16),...v((i+1)*Math.PI/16));}
  shadowBuffer=gl.createBuffer();if(!shadowBuffer)throw Error('shadow unavailable');gl.bindBuffer(gl.ARRAY_BUFFER,shadowBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(shadow),gl.STATIC_DRAW);
  attrs=['aPosition','aNormal','aColor','aMetal','aUV'].map(n=>gl.getAttribLocation(program,n));
  uniform=Object.fromEntries(['uOrigin','uFacing','uScale','uTilt','uYaw','uRoll','uAspect','uShadow','uPilotKind','uPilotAtlas'].map(n=>[n,gl.getUniformLocation(program,n)]));
 }catch{dispose();return null;}

 function cancel(){session++;if(frame)cancelAnimationFrame(frame);frame=0;}
 function release(fn){try{fn()}catch{}}
 function dispose(){if(closed)return;closed=true;cancel();
  if(gl){for(const b of buffers.values()){release(()=>gl.deleteBuffer(b.buffer));if(b.indexBuffer)release(()=>gl.deleteBuffer(b.indexBuffer));}
   for(const tex of pilotTextures.values())release(()=>gl.deleteTexture(tex.texture));pilotTextures.clear();if(neutralTexture)release(()=>gl.deleteTexture(neutralTexture));
   if(shadowBuffer)release(()=>gl.deleteBuffer(shadowBuffer));if(vs)release(()=>gl.deleteShader(vs));if(fs)release(()=>gl.deleteShader(fs));if(program)release(()=>gl.deleteProgram(program));
   release(()=>{if(!gl.isContextLost?.())gl.getExtension?.('WEBGL_lose_context')?.loseContext()});}
  buffers.clear();support.clear();meshBytes=0;last=null;canvas.width=0;canvas.height=0;
 }
 function metrics(){return Object.freeze({meshBytes,peakMeshBytes,meshCount:buffers.size,pilotTextureCount:pilotTextures.size,pilotTextureBytes:[...pilotTextures.values()].reduce((sum,t)=>sum+t.bytes,0),drawFrames,frameScheduled:!!frame,pilotSupport:support.metrics()});}
 function fallback(){if(closed)return;dispose();onFallback();}
 canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();fallback();});
 function mesh(card,pose){
  const id=String(card?.catalogueId??card?.id??card?.name),key=JSON.stringify([id,card?.rarity,insectSpecies(card),pose]);
  if(buffers.has(key)){const b=buffers.get(key);buffers.delete(key);buffers.set(key,b);return b;}
  const authored=authoredPilotIndexedData(card,pose),data=authored?authored.data:stageVertexData(card,pose),index=authored?.indices??null;
  const bytes=data.byteLength+(index?.byteLength??0);if(!data.length||bytes>STAGE_GPU_MESH_BYTES)throw Error('model unavailable');
  // Evict before allocating; cap total actual vertex+index payload.
  while(buffers.size&&(buffers.size>=STAGE_MESH_LIMIT||meshBytes+bytes>STAGE_GPU_MESH_BYTES)){
   const oldest=buffers.keys().next().value,b=buffers.get(oldest);gl.deleteBuffer(b.buffer);if(b.indexBuffer)gl.deleteBuffer(b.indexBuffer);buffers.delete(oldest);meshBytes-=b.bytes;
  }
  const buffer=gl.createBuffer();if(!buffer)throw Error('buffer unavailable');let indexBuffer=null;
  try{gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
   if(index){indexBuffer=gl.createBuffer();if(!indexBuffer)throw Error('index buffer unavailable');gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,index,gl.STATIC_DRAW);}}
  catch(e){release(()=>gl.deleteBuffer(buffer));if(indexBuffer)release(()=>gl.deleteBuffer(indexBuffer));throw e;}
  const result={buffer,indexBuffer,count:index?index.length:data.length/10,stride:authored?14:10,bytes};buffers.set(key,result);meshBytes+=result.bytes;peakMeshBytes=Math.max(peakMeshBytes,meshBytes);return result;
 }
 function attributes(buffer,stride=10){
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  const offsets=[0,12,24,36,40];for(let i=0;i<attrs.length;i++){if(attrs[i]<0)continue;
   if(i===4&&stride===10){gl.disableVertexAttribArray?.(attrs[i]);gl.vertexAttrib4f?.(attrs[i],0,0,0,1);continue;}
   gl.enableVertexAttribArray(attrs[i]);gl.vertexAttribPointer(attrs[i],i===3?1:i===4?4:3,gl.FLOAT,false,stride*4,offsets[i]);}
 }
 function drawMesh(b){if(b.indexBuffer){gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b.indexBuffer);gl.drawElements(gl.TRIANGLES,b.count,gl.UNSIGNED_SHORT,0);}else gl.drawArrays(gl.TRIANGLES,0,b.count);}
 function position(pose){
  gl.uniform3f(uniform.uOrigin,pose.x,pose.y,pose.z);gl.uniform1f(uniform.uFacing,pose.facing);gl.uniform1f(uniform.uScale,pose.scale);gl.uniform1f(uniform.uTilt,pose.tilt);gl.uniform1f(uniform.uYaw,pose.yaw??0);gl.uniform1f(uniform.uRoll,pose.roll??0);
 }
 function drawShadow(pose){
  attributes(shadowBuffer);position({...pose,z:0,tilt:0,roll:0,scale:pose.scale*(1+Math.max(0,pose.z)*.38)});
  gl.uniform1f(uniform.uShadow,clamp(.99-pose.z*.70,.25,.99));gl.drawArrays(gl.TRIANGLES,0,96);
 }
 function castPilotShadow(card,pose){
  const name=String(card?.name??card?.id);if(!['神威クワガタ','嵐峰角ヴォルネ'].includes(name))return;
  const b=mesh(card,pose.pose);attributes(b.buffer,b.stride);position(pose);gl.uniform1f(uniform.uShadow,-clamp(.38-pose.z*.24,.10,.38));drawMesh(b);
 }
 function bindPilotMaterial(card){
  const id=pilotAtlasIdentity(card),authored=!!authoredPilotInfo(card);
  if(!id){
   gl.uniform1f(uniform.uPilotKind,0);
   if(gl.createTexture){
    gl.activeTexture(gl.TEXTURE0);
    if(!neutralTexture){neutralTexture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,neutralTexture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));}
    else gl.bindTexture(gl.TEXTURE_2D,neutralTexture);
    gl.uniform1i(uniform.uPilotAtlas,0);
   }
   return;
  }
  gl.activeTexture(gl.TEXTURE0);let tex=pilotTextures.get(id);
  if(!tex){
   const raw=authored?Uint8Array.from(atob(id==='AI-093'?detailKamui:detailVolne),c=>c.charCodeAt(0)):null;
   const pixels=authored?new Uint16Array(raw.buffer):pilotAtlasData(card),size=authored?256:PILOT_ATLAS_SIZE;
   const texture=gl.createTexture();if(!texture||!pixels)throw Error('pilot material unavailable');
   tex={texture,bytes:pixels.byteLength};pilotTextures.set(id,tex);gl.bindTexture(gl.TEXTURE_2D,texture);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,size,size,0,gl.RGB,authored?gl.UNSIGNED_SHORT_5_6_5:gl.UNSIGNED_BYTE,pixels);
  }
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex.texture);
  gl.uniform1i(uniform.uPilotAtlas,0);gl.uniform1f(uniform.uPilotKind,(authored?2:0)+(id==='AI-093'?1:2));
 }
 function drawModel(card,pose){
  const b=mesh(card,pose.pose);attributes(b.buffer,b.stride);position(pose);bindPilotMaterial(card);gl.uniform1f(uniform.uShadow,0);drawMesh(b);
 }
 function draw(t=1){
  if(closed||!last)return false;
  // Background/suspended means intentionally not drawing, not a failure.
  if(suspended||document.hidden)return true;
  try{
   if(gl.isContextLost?.()){fallback();return false;}
   gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.uniform1f(uniform.uAspect,canvas.width/canvas.height);
   // A single canvas / context draws only both active insects and, if already
   // authorized by the battle rules, the small noncombat LR companion.
   const left=groundedPilotPose(player,solo3dPose('player',last.phase,last.event,t,player,cpu),true,support),right=groundedPilotPose(cpu,solo3dPose('cpu',last.phase,last.event,t,cpu,player),true,support);
   // Projected, following shadows keep feet anchored through takeoff/landing.
   gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
   drawShadow(left);drawShadow(right);gl.depthMask(true);castPilotShadow(player,left);castPilotShadow(cpu,right);gl.disable(gl.BLEND);
   drawModel(player,left);drawModel(cpu,right);
   if(assist)drawModel(assist,solo3dPose('assist',last.phase,last.event,t,assist));
   drawFrames++;lastFrameAt=performance.now();return true;
  }catch{fallback();return false;}
 }
 const idlePulse=()=>last?.phase==='play';
 const animating=()=>!reducedMotion&&(idlePulse()||last?.phase==='impact'&&!!last.event?.outcome);
 function progress(at=performance.now()){return animating()?heldProgress??clamp((at-actionStart)/actionDuration,0,1):1;}
 function schedule(){
  if(closed||suspended||document.hidden||frame||!animating()||progress()>=1)return;
  const token=session;
  const tick=now=>{
   frame=0;if(closed||token!==session)return;
   if(suspended||document.hidden){pause();return;}
   const t=progress(now);
   if(t<1&&now-lastFrameAt<(idlePulse()?STAGE_IDLE_FRAME_INTERVAL:STAGE_FRAME_INTERVAL)-1){frame=requestAnimationFrame(tick);return;}
   if(draw(t)&&t<1)frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
 }
 // The battle dialog rebuilds its DOM before reattaching the same canvas.
 // In that path, stage the pose without rasterizing a detached backing store;
 // refresh() performs the one visible draw and starts the same animation.
 function present(phase,event=null,duration=900,deferUntilRefresh=false){
  if(closed)return false;
  if(deferUntilRefresh&&!suspended&&!document.hidden&&gl.isContextLost?.()){fallback();return false;}
  if(last?.phase===phase&&last?.event===event){
   if(suspended||document.hidden)return true;
   if(heldProgress!==null){
    if(!deferUntilRefresh)return resume();
    actionStart=performance.now()-heldProgress*actionDuration;heldProgress=null;
   }
   if(deferUntilRefresh)return true;
   const ok=draw(progress());if(ok)schedule();return ok;
  }
  cancel();last={phase,event};actionDuration=phase==='play'?STAGE_IDLE_PULSE_MS:Math.max(1,Math.min(1800,duration));actionStart=performance.now();heldProgress=null;
  if(suspended||document.hidden){heldProgress=animating()?0:1;return true;}
  if(deferUntilRefresh)return true;
  const ok=draw(progress());if(ok)schedule();return ok;
 }
 function refresh(){if(closed)return false;if(suspended||document.hidden)return true;const ok=draw(progress());if(ok)schedule();return ok;}
 function pause(){if(closed||suspended)return;heldProgress=progress();suspended=true;cancel();}
 function resume(){
  if(closed)return false;if(document.hidden)return true;
  suspended=false;
  if(heldProgress!==null){actionStart=performance.now()-heldProgress*actionDuration;heldProgress=null;}
  const ok=draw(progress());if(ok)schedule();return ok;
 }
 // No perpetual idle loop. Initial model upload validates the fallback path.
 if(!present('ready')){dispose();return null;}
 return {canvas,engine:'webgl',present,refresh,pause,resume,dispose,metrics};
}
