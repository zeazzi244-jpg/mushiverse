import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import highKamui from '../js/solo-sculpt-high-kamui.mjs';
import highVolne from '../js/solo-sculpt-high-volne.mjs';
import {authoredPilotIndexedData,authoredPilotAnatomyInfo,authoredPilotFootContacts} from '../js/solo-sculpt-pilots.mjs';

// Original packed anatomical groups are independently checked against the
// *rendered* idle vertices (after refinement). The low assets are embedded
// JSON; the high assets are their own files. Not invented proxies or added
// production exports. The exact vertex/index ordering is a tested contract.
const raw=readFileSync(new URL('../js/solo-sculpt-pilots.mjs',import.meta.url),'utf8');
const low=JSON.parse(raw.match(/const encoded=(\{[^\n]+\});\s*const STRIDE=/)?.[1]??'null');
assert.ok(low,'packed low asset format changed, update QA deliberately');
const high={'AI-093':highKamui,'mv-classic-094':highVolne};
const ids=Object.keys(high);
const norm=(p,q)=>Math.hypot(...p.map((x,i)=>x-q[i]));
const extent=p=>[0,1,2].map(j=>Math.max(...p.map(x=>x[j]))-Math.min(...p.map(x=>x[j])));
const near=(p,q)=>Math.min(...p.map(x=>norm(x,q)));
const minGap=(a,b)=>{let d=Infinity;for(const p of a)for(const q of b)d=Math.min(d,norm(p,q));return d;};
const box=(p,pred)=>p.filter(pred);
function anatomy(id,isHigh){
 const card={id},asset=(isHigh?high:low)[id],packed=Buffer.from(asset.vertices,'base64');
 const info=authoredPilotAnatomyInfo(card,isHigh),m=authoredPilotIndexedData(card,'idle',isHigh);
 assert.equal(asset.vertexCount,info.baseVertexCount);
 assert.equal(packed.length,asset.vertexCount*14);
 assert.equal(m.data.length,info.vertexCount*14);
 let groups=Array.from({length:9},()=>[]),body=[],all=[];
 for(let i=0;i<m.data.length;i+=14){
  let a=Array.from(m.data.subarray(i,i+14));all.push(a);
  if(i/14>=asset.vertexCount)continue;
  const g=packed[i+13];assert.ok(g<=8,'unexpected original group; review new anatomy');
  groups[g].push(a.slice(0,3));if(g===0)body.push(a);
 }
 return {card,asset,info,groups,body,all};
}
test('three bilateral thoracic leg pairs are anatomically seated in actual sculpted geometry',()=>{
 for(const id of ids)for(const isHigh of [false,true]){
  const {card,asset,groups}=anatomy(id,isHigh),feet=authoredPilotFootContacts(card,isHigh);
  const rows=[],torso=box(groups[0],p=>Math.abs(p[0])<.37&&p[1]>-.07&&p[1]<.31);
  assert.ok(torso.length>100,'thoracic plate geometry missing');
  for(let row=0;row<3;row++){
   const pair=[];
   for(const [g,sign] of [[3+row,-1],[6+row,1]]){
    const p=asset.pivots[g],limb=groups[g];assert.ok(limb.length>70,'missing leg mesh');
    assert.equal(Math.sign(p[0]),sign,'leg pivot on wrong body side');
    // Relative local coordinates in authored model; positive Y is toward head.
    assert.ok(Math.abs(p[0])>.08&&Math.abs(p[0])<.32&&p[1]>0&&p[1]<.30&&p[2]>.12&&p[2]<.43,'leg root on head or abdomen rather than thorax');
    const attach=near(limb,p),bodyDistance=near(torso,p);
    const proximal=box(limb,x=>norm(x,p)<.11);
    const shell=box(torso,x=>norm(x,p)<.16);
    assert.ok(proximal.length&&shell.length,'no actual mesh near leg socket');
    const gap=minGap(proximal,shell);
    assert.ok(attach<.08&&bodyDistance<.10&&gap<.065, 'coxal mesh not seated near thoracic plate '+JSON.stringify({id,g,attach,bodyDistance,gap}));
    const minZ=Math.min(...limb.map(p=>p[2])),maxLateral=Math.max(...limb.map(p=>sign*p[0]));
    assert.ok(maxLateral>Math.abs(p[0])+.25,'limb lacks distal reach');
    assert.ok(Math.abs(feet[g-3]-.006)<.0003,'tarsal support plane missing');
    pair.push({g,p,vertices:limb.length,attach,bodyDistance,gap,minZ,maxLateral});
   }
   assert.ok(Math.abs(pair[0].p[0]+pair[1].p[0])<.04&&Math.abs(pair[0].p[1]-pair[1].p[1])<.03,'leg pair asymmetric root ordering');
   rows.push(pair);
  }
  assert.ok(rows[0][0].p[1]>rows[1][0].p[1]+.035&&rows[1][0].p[1]>rows[2][0].p[1]+.025,'three front-to-back thoracic sockets not distinct');
  console.log(JSON.stringify({id,isHigh,legPairs:rows}));
 }
});

test('head, pronotum, paired dorsal wing cases, eyes and antennae occupy distinct sculpt regions',()=>{
 const dimensions={};
 for(const id of ids)for(const isHigh of [false,true]){
  const {info,groups,body,all}=anatomy(id,isHigh);
  const head=box(body,p=>Math.abs(p[0])<.32&&p[1]>.28&&p[1]<.55&&p[2]>.12);
  const pronotum=box(body,p=>Math.abs(p[0])<.35&&p[1]>.025&&p[1]<.27&&p[2]>.13);
  const abdomen=box(body,p=>Math.abs(p[0])<.35&&p[1]<-.04&&p[2]>.08);
  const elytra=[-1,1].map(sign=>box(body,p=>sign*p[0]>.035&&sign*p[0]<.34&&p[1]<-.08&&p[2]>.25));
  const eyes=[-1,1].map(sign=>box(all,p=>Math.abs(p[9]-97/255)<.0001&&sign*p[0]>.15&&sign*p[0]<.32&&p[1]>.31&&p[1]<.47));
  const antennae=[-1,1].map(sign=>box(all,p=>sign*p[0]>.33&&p[1]>.30&&p[1]<.53&&p[2]>.22&&p[2]<.55&&p[9]<.68));
  for(const [label,vertices] of [['head',head],['pronotum',pronotum],['abdomen',abdomen],['left elytron',elytra[0]],['right elytron',elytra[1]]]){
   assert.ok(vertices.length>30,label+' missing');
   assert.ok(extent(vertices).every(n=>n>.045),label+' planar or collapsed');
  }
  for(const eye of eyes)assert.ok(eye.length>=(isHigh?300:80)&&extent(eye)[2]>.077,'bilateral compound-eye volume missing');
  for(const ant of antennae)assert.ok(ant.length>12&&extent(ant)[0]>.035,'outer antennal shaft/club missing on one side');
  assert.ok(info.groups.scutellum?.triangles>0&&info.groups.antennalLamella?.triangles>0,'3D scutellum/club detail missing');
  const jaws=[groups[1],groups[2]];
  const jawMetrics=jaws.map((v,i)=>{const sign=i?1:-1;return {vertices:v.length,front:Math.max(...v.map(p=>p[1])),outward:Math.max(...v.map(p=>p[0]*sign)),span:extent(v)};});
  assert.ok(jawMetrics.every(j=>j.vertices>35&&j.front>.65&&j.outward>.23&&j.span[2]>.08),'large movable mandible missing');
  assert.ok(Math.abs(jawMetrics[0].front-jawMetrics[1].front)<.10,'bilateral jaw length excessively asymmetric');
  dimensions[id+':'+isHigh]=jawMetrics;
  console.log(JSON.stringify({id,isHigh,head:head.length,pronotum:pronotum.length,abdomen:abdomen.length,elytra:elytra.map(x=>x.length),eyes:eyes.map(x=>x.length),antennae:antennae.map(x=>x.length),jawMetrics,scutellum:info.groups.scutellum}));
 }
 for(const highLOD of [true,false])assert.ok(dimensions['mv-classic-094:'+highLOD][0].front>dimensions['AI-093:'+highLOD][0].front+.03,'species-specific mandible silhouette lost');
});
