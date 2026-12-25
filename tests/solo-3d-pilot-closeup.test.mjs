import test from 'node:test';
import assert from 'node:assert/strict';
import {authoredPilotIndexedData,authoredPilotInfo,authoredPilotHighInfo} from '../js/solo-sculpt-pilots.mjs';

// The real authored mesh and rest-space UVs: not a geometric proxy or card crop.
// Embedded UVs form four packed charts. A triangle spanning different charts
// is a potential sampling seam, not proof of a visible color seam in the shader.
const ids=['AI-093','mv-classic-094'],poses=['windup','strike','special','recoil','landing','knockout'];
const chart=(u,v)=>Math.floor(u*2)+2*Math.floor(v*2);
test('authored close-up UV/atlas boundary audit in both LODs',()=>{
 for(const id of ids)for(const high of [false,true]){
  const card={id},geometry=authoredPilotIndexedData(card,'idle',high),{data,indices,stride}=geometry;
  const info=(high?authoredPilotHighInfo:authoredPilotInfo)(card);
  assert.equal(stride,14);assert.equal(data.length,info.vertexCount*stride);
  assert.equal(indices.length,info.triangleCount*3);
  let active=0,borderMargin=1,allActive=0,crossChart=0,partial=0,maxSpan=0;
  const chartCounts=[0,0,0,0];
  for(let i=0;i<data.length;i+=stride){
   const [u,v,w,ao]=data.subarray(i+10,i+14);
   assert.ok([u,v,w,ao].every(Number.isFinite),'nonfinite texture input');
   assert.ok(u>=0&&u<=1&&v>=0&&v<=1&&w>=0&&w<=1&&ao>=0&&ao<=1,'UV/weight/AO out of range');
   if(w>.05){active++;chartCounts[chart(u,v)]++;
    borderMargin=Math.min(borderMargin,u,v,1-u,1-v,Math.abs(u-.5),Math.abs(v-.5));
   }
  }
  assert.ok(active>40,'no authored active texels');
  // At least half a texel of separation in the 256px baked atlas. UV chart
  // crossings within triangles are logged separately rather than mislabeled
  // as a rendering artifact or attributed to pixels which were never visible.
  assert.ok(borderMargin>=.5/256-1e-6,'linear sampling unnecessarily touches chart border');
  for(let t=0;t<indices.length;t+=3){
   const ii=[indices[t],indices[t+1],indices[t+2]];
   assert.ok(ii.every(n=>n<info.vertexCount),'index out of range');
   const uv=ii.map(n=>data.subarray(n*stride+10,n*stride+14));
   const used=uv.filter(x=>x[2]>.05);
   if(used.length&&used.length!==3)partial++;
   if(used.length===3){allActive++;if(new Set(used.map(x=>chart(x[0],x[1]))).size>1)crossChart++;}
   for(let a=0;a<used.length;a++)for(let b=a+1;b<used.length;b++)maxSpan=Math.max(maxSpan,Math.hypot(used[a][0]-used[b][0],used[a][1]-used[b][1]));
  }
  for(const pose of poses){
   const other=authoredPilotIndexedData(card,pose,high);
   assert.deepEqual(other.indices,indices,'animation altered texture triangle topology');
   for(let i=0;i<data.length;i+=stride)for(let j=10;j<14;j++)assert.equal(other.data[i+j],data[i+j],'rest-space texture material slid through articulation');
  }
  console.log(JSON.stringify({id,high,vertices:info.vertexCount,triangles:info.triangleCount,active,borderMargin,chartCounts,allActive,crossChart,partial,maxSpan}));
 }
});
