// Lightweight WebGL 3D renderer for the isolated MUSHIVERSE battle prototype.
// Actual mesh vertices, depth buffer, per-face lighting and camera rotation.
import {insectMesh,insectSpecies} from './battle-insect-mesh.mjs';
const vertex=`attribute vec3 aPos;attribute vec3 aNormal;attribute vec3 aColor;
uniform mat4 uMvp;uniform mat3 uRot;uniform vec3 uOffset;uniform float uScale;varying vec3 vColor;
void main(){vec3 n=normalize(uRot*aNormal);float light=.35+.65*max(dot(n,normalize(vec3(-.4,.65,.7))),0.0);vColor=aColor*light;gl_Position=uMvp*vec4(aPos*uScale+uOffset,1.0);}`;
const fragment=`precision mediump float;varying vec3 vColor;void main(){gl_FragColor=vec4(vColor,1.0);}`;
function shader(gl,type,source){const s=gl.createShader(type);if(!s)return null;gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);return null}return s}
function matrix(angle,side){const c=Math.cos(angle),s=Math.sin(angle),d=side==='player'?1:-1;
// Orbit around the beetle, then look down slightly. Keep the model centered.
return new Float32Array([c*d*.55,-s*.55,0,0,s*.48,c*.48,.73,0,s*.52,c*.52,-.68,0,0,-.1,0,1])}
function rotation(angle){const c=Math.cos(angle),s=Math.sin(angle);return new Float32Array([c,0,-s,0,1,0,s,0,c])}
function rgb(h,metal){const sat=.27+.2*metal,light=.32+.12*metal;const f=n=>{const k=(n+h/30)%12;return light-sat*Math.min(light,1-light)*Math.max(-1,Math.min(k-3,9-k,1))};return [f(0),f(8),f(4)]}
function bufferFor(card,pose){const data=[];for(const [a,b,c,h,m] of insectMesh(card,insectSpecies(card),pose)){const ab=b.map((v,i)=>v-a[i]),ac=c.map((v,i)=>v-a[i]);const n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];const length=Math.hypot(...n)||1;const color=rgb(h,m);for(const p of [a,b,c])data.push(...p,...n.map(v=>v/length),...color)}return new Float32Array(data)}
export function createBattleModel(card,side,{reduceMotion=false}={}){
 const canvas=document.createElement('canvas');canvas.width=320;canvas.height=252;canvas.className='rpsInsectModel';canvas.setAttribute('aria-hidden','true');
 let gl,vs,fs,program,vbo,disposed=false,active=true,raf=0,attrs,uMvp,uRot,uOffset,uScale;
 function cancel(){if(raf)cancelAnimationFrame(raf);raf=0;}
 function dispose(){
  if(disposed)return;disposed=true;active=false;cancel();document.removeEventListener?.('visibilitychange',onVisibilityChange);
  if(gl){try{if(vs)gl.deleteShader(vs);if(fs)gl.deleteShader(fs);if(vbo)gl.deleteBuffer(vbo);if(program)gl.deleteProgram(program);}catch{}
   try{if(!gl.isContextLost?.())gl.getExtension?.('WEBGL_lose_context')?.loseContext();}catch{}}
 }
 try{
  gl=canvas.getContext('webgl',{alpha:true,antialias:false,powerPreference:'low-power',preserveDrawingBuffer:false});
  if(!gl)return null;
  vs=shader(gl,gl.VERTEX_SHADER,vertex);fs=shader(gl,gl.FRAGMENT_SHADER,fragment);
  if(!vs||!fs){dispose();return null;}
  program=gl.createProgram();if(!program){dispose();return null;}
  gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);gl.deleteShader(vs);vs=null;gl.deleteShader(fs);fs=null;
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){dispose();return null;}
  vbo=gl.createBuffer();if(!vbo){dispose();return null;}
  attrs=['aPos','aNormal','aColor'].map(name=>gl.getAttribLocation(program,name));
  uMvp=gl.getUniformLocation(program,'uMvp');uRot=gl.getUniformLocation(program,'uRot');uOffset=gl.getUniformLocation(program,'uOffset');uScale=gl.getUniformLocation(program,'uScale');
  gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
 }catch{dispose();return null;}
 let count=0,pose='idle',actionStart=0,actionDuration=0,actionType='idle';
 function fail(){if(disposed)return;dispose();try{canvas.dispatchEvent(new Event('webglcontextlost',{cancelable:true}));}catch{}}
 function updatePose(next){
  if(!active||next===pose&&count)return;pose=next;
  try{const data=bufferFor(card,pose);count=data.length/9;gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
   for(let i=0;i<3;i++){if(attrs[i]<0)continue;gl.enableVertexAttribArray(attrs[i]);gl.vertexAttribPointer(attrs[i],3,gl.FLOAT,false,36,i*12)}draw();
  }catch{fail();}
 }
 function draw(){
  if(!active||document.hidden)return;
  try{
   if(gl.isContextLost?.()){fail();return;}
   const now=performance.now();
   // Fixed camera at rest. Only the short attack animation consumes frames.
   gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniformMatrix4fv(uMvp,false,matrix(.25,side));gl.uniformMatrix3fv(uRot,false,rotation(.25));
   const progress=actionDuration?Math.min(1,Math.max(0,(now-actionStart)/actionDuration)):1;const pulse=Math.sin(progress*Math.PI),motion=reduceMotion?0:pulse,sideSign=side==='player'?1:-1;
   // A horn toss has a visible wind-up, lift, and landing rather than a flat sprite translation.
   const toss=actionType==='toss',lift=actionType==='lifted';
   const horizontal=toss?sideSign*.23*motion:lift?-sideSign*.13*motion:sideSign*motion*(actionType==='strike'?.18:actionType==='recoil'?-.10:0);
   const vertical=toss?.10*motion:lift?.48*Math.pow(motion,.8):motion*(actionType==='strike'?.08:actionType==='recoil'?-.06:0);
   gl.uniform3f(uOffset,horizontal,0,vertical);gl.uniform1f(uScale,1+motion*(toss?.15:lift?-.06:actionType==='strike'?.12:actionType==='recoil'?-.08:0));
   if(progress>=1||reduceMotion)actionDuration=0;
   gl.drawArrays(gl.TRIANGLES,0,count);
  }catch{fail();}
 }
 function loop(){raf=0;if(!active||document.hidden)return;draw();if(active&&!reduceMotion&&actionDuration>0)raf=requestAnimationFrame(loop)}
 function resume(){if(!active||document.hidden)return;draw();if(active&&!reduceMotion&&actionDuration>0&&!raf)raf=requestAnimationFrame(loop)}
 function animateAction(kind,duration=700){if(!active)return;actionType=kind;actionStart=performance.now();actionDuration=Math.max(1,Math.min(1800,duration));resume();}
 function onVisibilityChange(){if(document.hidden)cancel();else resume();}
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();dispose();});
 updatePose('idle');if(!active)return null;document.addEventListener?.('visibilitychange',onVisibilityChange);resume();
 return {canvas,updatePose,animateAction,dispose,resume};
}
