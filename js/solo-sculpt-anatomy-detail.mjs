// Distinct anatomical addenda to the two existing closed-volume pilot sculpts.
// All authored in the same rest coordinate space. Bounded indexed geometry,
// physically rounded knees, cuticle flanges, articulated feet and ant clubs.
// Detail uses original group IDs; KO/strike pose and rest-space UV are shared.
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,s)=>a.map(v=>v*s);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>mul(a,1/(Math.hypot(...a)||1));
const lerp=(a,b,t)=>add(mul(a,1-t),mul(b,t));
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function augmentPilotAnatomy(id,m,verts,tri,ao,legPath,high){
 const kamui=id==='AI-093',vertices=[],indices=[],occlusion=[];
 const groups={};
 const pigment=kamui?[.19,.105,.051]:[.15,.086,.047];
 const chitin=kamui?[.25,.149,.073]:[.19,.108,.058];
 const black=kamui?[.12,.070,.043]:[.11,.069,.045];
 // A closed sweep with an elliptical section, tangent-aligned surface
 // normals and solid end caps. Radius values are authored model units.
 function tube(name,points,radii,group,color,metal,flat=.82,sides=high?8:6){
  const offset=m.vertexCount+vertices.length;
  const mark=groups[name]??={vertices:0,triangles:0};
  const push=(p,n,c,shadow)=>{vertices.push([p,n,c,metal,group]);occlusion.push(shadow);mark.vertices++;};
  const face=(a,b,c)=>{indices.push(a,b,c);mark.triangles++;};
  for(let j=0;j<points.length;j++){
   const p=points[j],t=unit(sub(points[Math.min(points.length-1,j+1)],points[Math.max(0,j-1)])),u=unit(cross(t,Math.abs(t[2])>.85?[0,1,0]:[0,0,1])),w=unit(cross(t,u));
   for(let i=0;i<sides;i++){
    const theta=i*2*Math.PI/sides,co=Math.cos(theta),si=Math.sin(theta),rad=radii[j];
    const n=unit(add(mul(u,co),mul(w,si/flat))),q=add(p,add(mul(u,co*rad),mul(w,si*rad*flat)));
    const shade=.84+.16*Math.max(0,n[2]),c=color.map(v=>v*shade);
    push(q,n,c,Math.round(241-(n[2]<-.3?21:0)));
   }
  }
  for(let j=0;j<points.length-1;j++)for(let i=0;i<sides;i++){
   const a=offset+j*sides+i,b=offset+j*sides+(i+1)%sides,c=a+sides,d=b+sides;face(a,b,c);face(b,d,c);
  }
  for(const [j,dir] of [[0,-1],[points.length-1,1]]){
   const center=m.vertexCount+vertices.length,n=mul(unit(sub(points[points.length-1],points[0])),dir);
   push(points[j],n,color,225);
   for(let i=0;i<sides;i++){const a=offset+j*sides+i,b=offset+j*sides+(i+1)%sides;if(dir>0)face(center,a,b);else face(center,b,a);}
  }
 }
 // Six independently authored coxa/femur/tibia junctions. Each cuff is
 // tapered at its ends and attached around the original (not floating)
 // anatomical path. Extra high-LOD ridges follow the tibial axis.
 if(high)for(let g=3;g<=8;g++){
  const path=legPath(id,g),row=(g-3)%3,side=g<6?-1:1;
  const knee=path[2],pre=lerp(knee,path[1],.17),post=lerp(knee,path[3],.18);
  const r=(kamui?.037:.041)+(row===2?.002:0);
  tube('knee',[pre,knee,post],[r*.66,r,r*.67],g,chitin,.71,.9,5);
  if(high){
   const fem=lerp(path[0],path[1],.62),ra=(kamui?.036:.042)+(row===1?.002:0);
   tube('femur',[lerp(path[0],path[1],.24),fem,lerp(path[1],path[2],.20)],[ra*.72,ra,ra*.78],g,pigment,.77,.88,4);
   const t1=lerp(path[2],path[3],.42),t2=lerp(path[3],path[4],.26);
   const a=add(t1,[side*.012,0,.013]),b=add(path[3],[side*.011,0,.012]),c=add(t2,[side*.007,0,.008]);
   if(row<2)tube('tibialKeel',[a,b,c],[.0065,.009,.004],g,chitin,.68,.65,4);
  }
  // Segmented tarsomeres overlap the underlying thin foot, preserving
  // the existing toe length and ground plane. The two hooked claw tips
  // were authored in the source sculpt; add measured basal knuckles.
  const foot=path[4],heel=lerp(path[3],foot,.89),tip=path[5];
  const a=lerp(foot,tip,.18),b=lerp(foot,tip,.50),c=lerp(foot,tip,.79);
  tube('tarsus',[heel,foot,c],[.008,.012,.005],g,black,.61,.70,5);
  if(high){const toe= row===1?-1:1;
   const q=add(foot,[side*toe*.011,(row===0?.012:-.014),.002]);
   tube('clawBase',[lerp(a,q,.3),q],[.006,.004],g,chitin,.58,.70,4);
  }
 }
 // Dorsal scutellum: a tapered three-dimensional plate tucked in the
 // pronotum/elytra junction, individually proportioned for each insect.
 const sc=kamui?[[0,.075,.469],[0,.018,.453],[0,-.045,.417]]:[[0,.080,.496],[0,.018,.478],[0,-.046,.452]];
 tube('scutellum',sc,kamui?[.036,.025,.004]:[.044,.030,.004],0,black,.82,.33,5);
 // Ventral thoracic sternum bridges the three pairs of coxae, while
 // the abdominal sternite lies behind that thoracic plate. Distinct closed
 // transverse pieces on the underside, not dorsal painted stripes.
 const sternum=kamui?[[-.128,.151,.210],[0,.151,.175],[.128,.151,.210]]:[[-.145,.155,.224],[0,.155,.189],[.145,.155,.224]];
 tube('thoracicSternum',sternum,kamui?[.022,.093,.022]:[.024,.105,.024],0,black,.70,.34,5);
 const abdomen=kamui?[[-.137,-.130,.183],[0,-.130,.154],[.137,-.130,.183]]:[[-.151,-.145,.192],[0,-.145,.161],[.151,-.145,.192]];
 tube('abdominalSternite',abdomen,kamui?[.018,.066,.018]:[.020,.071,.020],0,pigment,.66,.38,4);
 // Short club lamellae; reference species' antennae have dark paddle
 // leaflets. Seat them on the authored terminal club, not on the jaw.
 for(const s of [-1,1]){
  const base=kamui?[-.511,.432,.37]:[-.480,.409,.394],count=high?(kamui?1:2):1;
  for(let j=0;j<count;j++){
   const x=s*(Math.abs(base[0])-.010*j),y=base[1]+.009*j,z=base[2]+.001*j;
   tube('antennalLamella',[[x,y,z],[x+s*.008,y+.011,z+.003],[x+s*.012,y+.021,z+.004]],[.004,.0065,.0025],0,pigment,.54,.52,4);
  }
  // Inner jaw root and dorsal ridge below the card's original tooth
  // tips. Kamui is compact and crescent-like; Volne is longer/branched.
  const g=s<0?1:2;
  const root=kamui?[[.19,.45,.385],[.245,.48,.409],[.31,.56,.448]]:[[.18,.45,.410],[.23,.51,.463],[.32,.61,.536]];
  tube('jawRootRidge',root.map(p=>[s*p[0],p[1],p[2]]),kamui?[.010,.013,.006]:[.012,.016,.007],g,chitin,.84,.65,4);
 }
 const count=m.vertexCount+vertices.length,total=m.triangleCount+indices.length/3;
 if(count>=65536||vertices.length>1800||indices.length/3>3500)throw Error('pilot anatomy budget exceeded');
 const vb=new Uint8Array(count*14),ib=new Uint8Array(total*6),ab=new Uint8Array(count);vb.set(verts);ib.set(tri);ab.set(ao??new Uint8Array(m.vertexCount).fill(255));ab.set(occlusion,m.vertexCount);
 const v=new DataView(vb.buffer),ix=new DataView(ib.buffer);
 for(let i=0;i<vertices.length;i++){
  const [p,n,c,metal,g]=vertices[i],k=(m.vertexCount+i)*14;
  for(let j=0;j<3;j++){v.setInt16(k+2*j,Math.round(p[j]*10000),true);v.setInt8(k+6+j,Math.round(clamp(n[j],-1,1)*127));v.setUint8(k+9+j,Math.round(clamp(c[j],0,1)*255));}
  v.setUint8(k+12,Math.round(metal*255));v.setUint8(k+13,g);
 }
 for(let i=0;i<indices.length;i++)ix.setUint16(m.triangleCount*6+i*2,indices[i],true);
 return {m:{...m,vertexCount:count,triangleCount:total},verts:vb,tri:ib,ao:ab,groups};
}
