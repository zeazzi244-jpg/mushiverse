import test from 'node:test';
import assert from 'node:assert/strict';
import {authoredPilotFootContacts,authoredPilotIndexedData,authoredPilotHighInfo,authoredPilotInfo,authoredPilotAnatomyInfo} from '../js/solo-sculpt-pilots.mjs';
import {solo3dPose,groundedPilotPose} from '../js/solo-3d-stage.mjs';

test('both independently sculpted insect pilots plant all six tarsi at the same soil plane in both LODs',()=>{
 for(const id of ['神威クワガタ','嵐峰角ヴォルネ'])for(const high of [false,true]){
  const card={id};
  const feet=authoredPilotFootContacts(card,high);
  assert.equal(feet.length,6);
  for(const z of feet)assert.ok(Math.abs(z-.006)<.0002,id+' '+feet.join(', '));
  const p=solo3dPose('player','ready',null,1,card),q=groundedPilotPose(card,p,high);
  assert.ok(Math.abs(q.z)<.04,'resting pose contact remains close to soil');
 }
 assert.equal(authoredPilotFootContacts({id:'unknown'}),null);
});

test('the natural-rest sculpt keeps model-specific silhouette, localized pigment and valid normals without adding mesh vertices',()=>{
 for(const high of [false,true]){
  const cards=[{id:'神威クワガタ'},{id:'嵐峰角ヴォルネ'}],metrics=[];
  for(const card of cards){
   const details=high?authoredPilotHighInfo(card):authoredPilotInfo(card),m=authoredPilotIndexedData(card,'idle',high);
   assert.equal(m.data.length,details.vertexCount*14);assert.equal(m.indices.length,details.triangleCount*3);
   assert.ok(m.data.byteLength+m.indices.byteLength<1024*1024);
   let top=-Infinity,front=-Infinity,width=0,g=0;const shades=new Set();
   for(let i=0;i<m.data.length;i+=14){
    const [x,y,z,nx,ny,nz,r,gg,b]=m.data.subarray(i,i+9);
    top=Math.max(top,z);front=Math.max(front,y);width=Math.max(width,Math.abs(x));shades.add([r,gg,b].map(x=>Math.round(x*255)).join(','));
    const length=Math.hypot(nx,ny,nz);if(length>.96&&length<1.04)g++;
   }
   assert.ok(g>details.vertexCount*.97,'area-weighted normals remain valid');
   assert.ok(shades.size>24,'not a uniform color');
   assert.ok(width>.45&&top>.65,'six-legged volumetric silhouette remains');
   metrics.push({top,front});
  }
  assert.ok(metrics[1].top>metrics[0].top+.04,'Volne retains its taller antler crest');
  assert.ok(metrics[1].front>metrics[0].front+.03,'Kamui and Volne retain different mandible lengths');
 }
});

test('material details remain fixed across animation and produce local cuticle contrast within both LOD budgets',()=>{
 for(const id of ['AI-093','mv-classic-094'])for(const high of [false,true]){
  const card={id},idle=authoredPilotIndexedData(card,'idle',high),strike=authoredPilotIndexedData(card,'strike',high);
  const ao=new Set(),materials=new Set(),seams=[],shell=[];
  for(let i=0;i<idle.data.length;i+=14){
   const [x,y,z]=idle.data.subarray(i,i+3),q=idle.data[i+13];
   assert.ok(q>=.29&&q<=1,'bounded ambient occlusion');
   assert.deepEqual([...idle.data.subarray(i+6,i+14)],[...strike.data.subarray(i+6,i+14)],'rest-space material must not slide');
   ao.add(Math.round(q*255));materials.add(Math.round(idle.data[i+9]*255));
   if(z>.26&&Math.abs(x)<.24&&Math.abs(y-(.018-.052*(Math.abs(x)/.35)**2))<.018)seams.push(q);
   if(z>.26&&Math.abs(x)<.24&&y<-.12&&y>-.6)shell.push(q);
  }
  assert.ok(ao.size>35&&materials.size>30,'localized pigment, hard shell versus joints and occlusion');
  assert.ok(seams.length>4&&shell.length>10,'both the seam and dorsal shell contain actual geometry');
  assert.ok(Math.min(...seams)<.85,'overlapping plate seam has a local shadow');
  assert.ok(idle.data.byteLength+idle.indices.byteLength<1024*1024);
 }
});

test('side-fallen knockout retracts all six legs and supports the body rather than extended claws',()=>{
 for(const id of ['AI-093','mv-classic-094'])for(const high of [false,true])for(const facing of [-1,1]){
  const card={id},idle=authoredPilotIndexedData(card,'idle',high).data,ko=authoredPilotIndexedData(card,'knockout',high).data;
  // Exact authored pose/ground renderer: a neutral side roll, supported by
  // the body's convex hull. Other motion module timing remains independent.
  const roll=1.44,pose=groundedPilotPose(card,{scale:1,facing,x:0,y:0,z:0,yaw:0,tilt:0,roll,pose:'knockout'},high);
  let low=Infinity,bodyLow=Infinity,restSum=0,bodySum=0,bodyCount=0,changed=0;
  for(let i=0;i<ko.length;i+=14){
   const [x,y,z]=ko.subarray(i,i+3),kz=pose.z-Math.sin(roll)*facing*x+Math.cos(roll)*z;
   low=Math.min(low,kz);
   const stationary=idle[i]===x&&idle[i+1]===y&&idle[i+2]===z;
   if(!stationary)changed++;
   if(stationary&&Math.abs(x)<.36&&y<.4&&z>.12){bodyLow=Math.min(bodyLow,kz);bodySum+=kz;restSum+=idle[i+2];bodyCount++;}
   assert.ok(Math.abs(Math.hypot(...ko.subarray(i+3,i+6))-1)<.045,'normalized folded limb normals');
  }
  assert.ok(Math.abs(low-.006)<.002,'real lowest surface is just above soil');
  assert.ok(bodyLow-low<.025,'body itself, not stretched feet or jaw, supports the fallen pose');
  assert.ok(bodySum/restSum<1.25,'body stays close to ground rather than hanging on extended tarsi');
  assert.ok(bodyCount>100&&changed>100,'volumetric torso retained, actual articulated components moved');
 }
});

test('both pilot LODs gain actual closed indexed joint, tarsal, antenna and plate geometry in their original model budget',()=>{
 for(const id of ['AI-093','mv-classic-094'])for(const high of [false,true]){
  const card={id},info=authoredPilotAnatomyInfo(card,high),mesh=authoredPilotIndexedData(card,'idle',high);
  for(const name of ['scutellum','thoracicSternum','abdominalSternite','antennalLamella','jawRootRidge'])assert.ok(info.groups[name].triangles>0,name);
  for(const name of ['knee','tarsus','femur','tibialKeel','clawBase'])assert.equal(!!info.groups[name],high);
  const added=info.vertexCount-info.baseVertexCount;
  assert.ok(high?added>500&&added<550:added>=100&&added<110);
  assert.equal(Object.values(info.groups).reduce((n,g)=>n+g.vertices,0),added);
  assert.equal(mesh.data.length,info.vertexCount*14);assert.ok(mesh.data.byteLength+mesh.indices.byteLength<1024*1024);
  let edges=new Map(),count=0;
  for(let i=info.baseTriangleCount*3;i<mesh.indices.length;i+=3){
   const [a,b,c]=mesh.indices.subarray(i,i+3);
   assert.ok(a>=info.baseVertexCount&&b>=info.baseVertexCount&&c>=info.baseVertexCount);
   assert.ok(a<info.vertexCount&&b<info.vertexCount&&c<info.vertexCount);
   for(const [u,v] of [[a,b],[b,c],[c,a]]){const k=u<v?u+':'+v:v+':'+u;edges.set(k,(edges.get(k)??0)+1);}
   const p=[a,b,c].map(k=>mesh.data.subarray(k*14,k*14+3));
   let u=p[1].map((n,j)=>n-p[0][j]),v=p[2].map((n,j)=>n-p[0][j]);
   if(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])>1e-7)count++;
  }
  assert.ok([...edges.values()].every(n=>n===2),'new detail is indexed closed geometry, not planes or strokes');
  assert.ok(count>(info.triangleCount-info.baseTriangleCount)*.97,'non-degenerate detail triangles');
 }
});

test('compound eyes are bilateral rounded lens surfaces with socket shading in both authored LODs',()=>{
 for(const id of ['AI-093','mv-classic-094'])for(const high of [false,true]){
  const mesh=authoredPilotIndexedData({id},'idle',high),eyes=[[],[]];
  for(let i=0;i<mesh.data.length;i+=14){
   const [x,y,z]=mesh.data.subarray(i,i+3),metal=mesh.data[i+9];
   if(Math.abs(metal-97/255)<.0001&&Math.abs(x)>.15&&Math.abs(x)<.32&&y>.31&&y<.47)
    eyes[x>0?1:0].push([z,mesh.data[i+13]]);
  }
  for(const eye of eyes){
   assert.ok(eye.length>=(high?300:80),'retains both actual eyes');
   const z=eye.map(q=>q[0]),ao=eye.map(q=>q[1]);
   assert.ok(Math.max(...z)-Math.min(...z)>.077,'rounded, not planar eye surface');
   assert.ok(Math.max(...ao)-Math.min(...ao)>.14,'recessed rim and array shading');
  }
  assert.ok(mesh.data.byteLength+mesh.indices.byteLength<1024*1024);
 }
});

test('curved elytral crowns are anatomically smooth, not random radial star ridges, with distinct closed ventral plates',()=>{
 for(const id of ['AI-093','mv-classic-094'])for(const high of [false,true]){
  const mesh=authoredPilotIndexedData({id},'idle',high),info=authoredPilotAnatomyInfo({id},high),ring=high?48:24;
  for(const start of [0,ring*(high?14:9)+2]){
   const z=Array.from({length:ring},(_,j)=>mesh.data[(start+j)*14+2]);
   const mean=z.reduce((a,b)=>a+b,0)/ring;
   const rough=Math.sqrt(z.reduce((sum,b)=>sum+(b-mean)**2,0)/ring);
   assert.ok(rough<.0015,'the dome crown retains its curvature without random star-shaped wrinkles: '+rough);
   assert.ok(mean>.40,'dorsal shell is not flattened');
  }
  assert.equal(info.groups.thoracicSternum.triangles,30);
  assert.equal(info.groups.abdominalSternite.triangles,24);
  const ventral=[];
  // Geometry directions are independently present: plate boundaries in
  // actual indexed positions below the three coxal socket rows.
  for(let i=info.baseVertexCount*14;i<mesh.data.length;i+=14){
   const [x,y,z]=mesh.data.subarray(i,i+3);
   if(Math.abs(x)<.18&&y<.28&&y>-.27&&z<.24)ventral.push(z);
  }
  assert.ok(ventral.length>20&&Math.min(...ventral)>.08,'underbody plates are physical and not on soil');
 }
});

test('dorsal wing-cover mapping never projects the median stripe onto the ventral abdomen',()=>{
 for(const id of ['AI-093','mv-classic-094'])for(const high of [false,true]){
  const mesh=authoredPilotIndexedData({id},'idle',high),ring=high?48:24,elytra=2*(ring*(high?14:9)+2);let underside=0,dorsal=0;
  for(let i=0;i<elytra*14;i+=14){
   const z=mesh.data[i+2],nz=mesh.data[i+5],weight=mesh.data[i+12];
   if(z<.24&&nz<-.30){assert.ok(weight<.001,'no wing-cover atlas on sternite');underside++;}
   if(z>.35&&nz>.5&&weight>.1)dorsal++;
  }
  assert.ok(underside>50&&dorsal>10,'both genuinely represented surface directions');
 }
});
