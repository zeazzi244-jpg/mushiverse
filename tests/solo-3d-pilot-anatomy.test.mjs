import test from 'node:test';
import assert from 'node:assert/strict';
import {authoredPilotFootContacts,authoredPilotIndexedData,authoredPilotHighInfo,authoredPilotInfo} from '../js/solo-sculpt-pilots.mjs';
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
