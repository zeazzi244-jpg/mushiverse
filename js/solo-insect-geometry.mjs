// Formal renderer's original, deterministic anatomical models. This is not a
// catalogue edit, downloaded model, or a claim of individually sculpted art.
import {insectSpecies,insectVisualTier} from './battle-insect-mesh.mjs';
const tau=Math.PI*2,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const sub=(a,b)=>a.map((v,i)=>v-b[i]),add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,k)=>a.map(v=>v*k);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>mul(a,1/(Math.hypot(...a)||1));
export const MODEL_FAMILIES=Object.freeze(['stag','rhino','mantis','dragonfly','butterfly','moth','bee','cicada','grasshopper','longhorn','ladybird','beetle','waterstrider','waterbug','generic']);
// The ambiguous archived fantasy names were checked against their actual
// bundled card portraits. The family/color choices below are presentation
// metadata only, separate from the immutable catalogue.
const ARCHIVED_ART=Object.freeze({
 'アオシズクムシ':{family:'beetle',hue:146},'モリカゲムシ':{family:'mantis',hue:86,leaf:true},
 'ミドリツノムシ':{family:'stag',hue:99},'キリハネムシ':{family:'butterfly',hue:79,leaf:true},
 'ヤマホシムシ':{family:'beetle',hue:211,spots:true},'角雫ピュリア':{family:'stag',hue:345},
 'アサツユコモレビムシ':{family:'butterfly',hue:72},'糸角セレーヌ':{family:'longhorn',hue:43},
 '星譜ルシオン':{family:'longhorn',hue:32},'ヨルシズクムシ':{family:'moth',hue:220},
 '蜜金リンデル':{family:'beetle',hue:42},'ムラサキツノムシ':{family:'rhino',hue:275},
 '蒼刻の角アンセラ':{family:'longhorn',hue:204,spots:true},'ヒスイハネムシ':{family:'moth',hue:154},
 '金紋シェルヴァ':{family:'butterfly',hue:39},'弧月リュネット':{family:'dragonfly',hue:45},
 '紫電オオツノ':{family:'stag',hue:275},'緋晶ハネムシ':{family:'butterfly',hue:358},
 '天雷オオツノ':{family:'stag',hue:43}
});
const artFor=card=>ARCHIVED_ART[String(card?.id??card?.name??'')]||ARCHIVED_ART[insectSpecies(card)];
export function modelFamily(card){
 const art=artFor(card);if(art)return art.family;
 const species=insectSpecies(card),s=species+' '+String(card?.id??card?.name??'');
 if(/stag|クワ|鍬形|双顎|鋸顎|鋸弧顎|弧顎/i.test(s))return 'stag';
 if(/rhinoceros|カブト|兜|三頂角|双隆角|巨鋭角/i.test(s))return 'rhino';
 if(/mantis|カマキリ|蟷螂|鎌/i.test(s))return 'mantis';
 if(/dragonfly|damselfly|トンボ|蜻蛉|ヤンマ|シオカラ|アカネ/i.test(s))return 'dragonfly';
 if(/moth|蛾|ハネガ|ヤママユ|スズメガ/i.test(s)||/ガ$/.test(species))return 'moth';
 if(/swallowtail|butterfly|morpho|蝶|チョウ|アゲハ|モルフォ|セラフ|シジミ|オオムラサキ|タテハ|アサギマダラ|ヒョウモン|ゴマダラ|コムラサキ/i.test(s))return 'butterfly';
 if(/bee|hornet|wasp|ハチ|スズメバチ/i.test(s))return 'bee';
 if(/cicada|セミ|ゼミ|蝉|ツクツクボウシ/i.test(s))return 'cicada';
 if(/grasshopper|cricket|バッタ|コオロギ|スズムシ|マツムシ|カネタタキ|キリギリス|クビキリギス|オケラ/i.test(s))return 'grasshopper';
 if(/longhorn|カミキリ|天牛/i.test(s))return 'longhorn';
 if(/ladybird|テントウ/i.test(s))return 'ladybird';
 if(/pondskater|waterstrider|アメンボ/i.test(s))return 'waterstrider';
 if(/waterbug|タガメ|タイコウチ/i.test(s))return 'waterbug';
 if(/beetle|jewel|firefly|甲虫|コガネ|タマムシ|ホタル|オサムシ|ゴミムシ|ハムシ|ゾウムシ|カナブン|ハナムグリ|ゲンゴロウ|ハンミョウ/i.test(s))return 'beetle';
 return 'generic';
}
export function soloAnatomy(card,pose='idle'){
 const art=artFor(card),family=modelFamily(card),mythic=insectVisualTier(card)==='mythic-cinematic';
 const identity=String(card?.id??card?.name??''),seed=[...identity].reduce((n,c)=>(Math.imul(n,31)+c.codePointAt(0))>>>0,17);
 const w=.89+(seed%13)*.017,l=.91+((seed>>>8)%15)*.013;
 const unique=.97+(seed/0xffffffff)*.06;
 const color=mythic?44:art?.hue??(family==='mantis'||family==='grasshopper'?78+seed%32:family==='ladybird'?8+seed%12:family==='bee'?35+seed%15:family==='dragonfly'?156+seed%100:family==='butterfly'||family==='moth'?(seed%320):[19,23,28,42,82,122,174,204][seed%8]+seed%8);
 const wing=['butterfly','moth','dragonfly','bee','cicada'].includes(family),leap=family==='grasshopper',mantis=family==='mantis',armored=['stag','rhino','beetle','longhorn','ladybird','waterbug','generic'].includes(family);
 const strike=pose==='special'?1:pose==='strike'?.72:pose==='windup'?-.28:0;
 const crouch=pose==='landing'?.065:pose==='windup'?.04:0;
 const fold=pose==='knockout'?.23:pose==='recoil'?.13:0;
 const triangles=[];
 function face(a,b,c,h,m){triangles.push([a,b,c,h,m]);}
 function shell(c,r,h,m=.7,angle=0,rings=8,slices=14){
  const v=[];
  for(let j=0;j<=rings;j++){
   const theta=Math.PI*j/rings;
   for(let i=0;i<slices;i++){
    const phi=tau*i/slices,x=r[0]*Math.sin(theta)*Math.cos(phi),y=r[1]*Math.sin(theta)*Math.sin(phi);
    v.push([c[0]+x*Math.cos(angle)-y*Math.sin(angle),c[1]+x*Math.sin(angle)+y*Math.cos(angle),c[2]+r[2]*Math.cos(theta)]);
   }
  }
  for(let j=0;j<rings;j++)for(let i=0;i<slices;i++){
   const a=j*slices+i,b=j*slices+(i+1)%slices;
   if(j)face(v[a],v[a+slices],v[b],h,m);
   if(j<rings-1)face(v[b],v[a+slices],v[b+slices],h,m);
  }
 }
 function tube(points,radii,h=color,m=.72,slices=8){
  const rings=points.map((p,i)=>{
   const axis=unit(sub(points[Math.min(i+1,points.length-1)],points[Math.max(0,i-1)]));
   const ref=Math.abs(axis[2])>.85?[0,1,0]:[0,0,1],u=unit(cross(axis,ref)),v=cross(axis,u);
   return Array.from({length:slices},(_,k)=>add(p,add(mul(u,Math.cos(tau*k/slices)*radii[i]),mul(v,Math.sin(tau*k/slices)*radii[i]))));
  });
  for(let j=0;j<rings.length-1;j++)for(let k=0;k<slices;k++){
   const n=(k+1)%slices;face(rings[j][k],rings[j][n],rings[j+1][k],h,m);face(rings[j][n],rings[j+1][n],rings[j+1][k],h,m);
  }
  for(let k=0;k<slices;k++){const n=(k+1)%slices;face(points[0],rings[0][n],rings[0][k],h,m);face(points.at(-1),rings.at(-1)[k],rings.at(-1)[n],h,m);}
 }
 const low=mantis?.04:0,bodyZ=.27-crouch+low;
 // Exoskeleton: distinct thorax, abdomen, head; no floating legs.
 if(armored){
  const radius=family==='ladybird'?.29:family==='longhorn'?.18:family==='waterbug'?.21:.24,abdLen=family==='longhorn'?.53:family==='ladybird'?.36:.47;
  shell([0,-.30,bodyZ],[radius*1.03,abdLen,.20],color,.78);
  for(const sign of [-1,1]){
   shell([sign*radius*.50,-.30,bodyZ+.06],[radius*.58,abdLen*.99,.20],color+(sign===1?2:0),.91,sign*.025,10,16);
   // Fine elytral ridges: longhorn and beetle silhouettes have a visible seam.
   for(const offset of [.22,.48])tube([[sign*radius*offset,-.63,bodyZ+.14],[sign*radius*offset,-.38,bodyZ+.25],[sign*radius*offset,-.06,bodyZ+.18]],[.006,.007,.005],color,.42,6);
   if(family==='ladybird'||art?.spots)for(const y of [-.53,-.32,-.08]){
    const z=bodyZ+.06+.20*Math.sqrt(Math.max(.1,1-((y+.3)/abdLen)**2));
    shell([sign*radius*.47,y,z],[.052,.061,.010],art?.spots?43:-1,.14,0,4,10);
   }
  }
  shell([0,.18,bodyZ+.015],[radius*.96,.28,.20],color,.86,0,10,16);
 }else if(family==='waterstrider'){
  shell([0,-.23,bodyZ-.04],[.085,.44,.08],color,.72);shell([0,.15,bodyZ-.05],[.10,.25,.09],color,.75);
 }else if(family==='dragonfly'||mantis){
  for(let i=0;i<8;i++){const radius=(mantis?.118:.073)*(1-i*.065);shell([0,-.10-i*.105,bodyZ+.04],[radius,.082,radius*.82],color+i*.8,.69,0,5,10);}
  shell([0,.24,bodyZ+.10],[mantis?.125:.145,.29,.13],color,.77);
  if(art?.leaf)for(const sign of [-1,1]){shell([sign*.16,-.26,bodyZ+.07],[.14,.35,.022],color,.35,sign*.38);tube([[sign*.05,-.01,bodyZ+.10],[sign*.18,-.38,bodyZ+.10]],[.008,.002],color,.50,6);}
 }else if(family==='grasshopper'){
  shell([0,-.29,bodyZ+.02],[.17,.52,.14],color,.68);
  for(const sign of [-1,1])shell([sign*.067,-.30,bodyZ+.09],[.085,.44,.10],color+5,.81,sign*.045);
  shell([0,.24,bodyZ+.03],[.19,.25,.17],color,.74);
 }else{
  shell([0,-.31,bodyZ+.015],[family==='bee'?.18:.12,.45,.16],color,.68);
  if(family==='bee')for(const y of [-.53,-.32,-.12])shell([0,y,bodyZ+.025],[.181,.043,.165],-1,.24,0,6,12);
  shell([0,.16,bodyZ+.02],[.17,.26,.17],color,.75);
 }
 const headY=mantis?.58:.49,headZ=bodyZ+(mantis?.13:.015);
 shell([0,headY,headZ],[mantis?.15:.17,.17,.13],color,.67,0,8,12);
 for(const sign of [-1,1]){
  shell([sign*(mantis?.123:.135),headY+.045,headZ+.042],[.052,.071,.065],-1,.85,0,6,10);
  const antennaLength=family==='longhorn'?.76:family==='grasshopper'?.43:family==='butterfly'||family==='moth'?.35:.21;
  tube([[sign*.09,headY+.09,headZ+.065],[sign*.17,headY+antennaLength*.58,headZ+.10],[sign*(family==='longhorn'?.47:.27),headY+antennaLength,headZ+.06]],[.018,.012,.007],color,.49,7);
  if(family==='butterfly')shell([sign*.27,headY+antennaLength,headZ+.06],[.017,.030,.019],-1,.4,0,4,8);
  for(let i=0;i<3;i++){
   const y=-.35+i*.25,root=[sign*(armored?.14:.08),y,bodyZ-.025];
   const kneeX=sign*((family==='waterstrider'?.72:mantis&&i===2?.38:.48)+(i===0&&leap?.08:0)-fold*.22),kneeY=y+.11+(i===2?strike*.09:0),kneeZ=mantis&&i===2?bodyZ+.25:.14;
   const footX=sign*((family==='waterstrider'?.96:leap&&i===0?.80:.66)+i*.02-fold*.35),footY=y-.14+(i===2?strike*.15:0),footZ=.027+fold*.10;
   const knee=[kneeX,kneeY,kneeZ],ankle=[footX,footY,footZ+.025],toe=[footX+sign*.055,footY+.065,footZ];
   if((mantis||family==='waterbug')&&i===2){
    const a=[sign*.33,.70,bodyZ+.25+strike*.09],b=[sign*(.31+strike*.12),.92+strike*.21,bodyZ+.19];
    tube([root,a,b],[.058,.046,.024],color,.72);for(let q=1;q<=3;q++){const t=q/4,p=add(a,mul(sub(b,a),t));tube([p,[p[0]-sign*.06,p[1]+.025,p[2]-.045]],[.015,.002],color,.66,6);}
   }else{
    tube([root,knee],[leap&&i===0?.072:.039,leap&&i===0?.049:.028],color,.72);
    shell(knee,[.037,.046,.038],color,.72,0,4,8);
    tube([knee,ankle,toe],[.029,.017,.009],color,.65);
    tube([toe,[toe[0]-sign*.017,toe[1]+.045,toe[2]-.014]],[.010,.002],-1,.4,6);
   }
  }
  if(family==='stag'){
   const a=[sign*.12,.59,headZ+.045],b=[sign*(.30-strike*.055),.86,headZ+.09+strike*.08],c=[sign*(.22-strike*.09),1.09+unique*.05,headZ+.10+strike*.09];
   tube([a,b,c],[.081,.056,.013],color,.91,10);
   for(let i=1;i<=3;i++){const t=i/4,p=add(b,mul(sub(c,b),t));tube([p,[p[0]-sign*.09,p[1]+.035,p[2]]],[.023,.003],color,.82,7);}
  }
 }
 if(family==='rhino'){
  const a=[0,.18,bodyZ+.21],b=[0,.61,bodyZ+.26+strike*.12],c=[0,.91,bodyZ+.47+strike*.14];
  tube([a,b,c],[.10,.069,.028],color,.9,10);for(const sign of [-1,1])tube([c,[sign*.065,1.04,bodyZ+.51+strike*.14]],[.025,.004],color,.91,8);
  tube([[0,.53,headZ+.12],[0,.77,headZ+.23+strike*.08]],[.060,.008],color,.91);
 }
 if(wing){
  // Rounded, curved wing membranes. Build concentric rings (not flat
  // quadrilaterals), with colored perimeter bands and radial vein tubes.
  const isBroad=family==='butterfly'||family==='moth',isDragon=family==='dragonfly';
  for(const sign of [-1,1])for(let k=0;k<(family==='bee'||family==='cicada'?1:2);k++){
   const root=[sign*.065,.14-k*.24,bodyZ+.14],span=isBroad?(art?.leaf?(k===0?.82:.55):(k===0?.72:.52)):isDragon?.87:.56;
   const length=isBroad?(k===0?.32:.25):isDragon?.085:.14,flap=isBroad?.28+Math.max(0,strike)*.23:.07+Math.max(0,strike)*.14;
   const center=[root[0]+sign*span*.50,root[1]+(isBroad?.11-k*.14:-.10),root[2]+flap*.45];
   const at=(theta,r)=>{
    const shape=art?.leaf?1+.10*Math.sin(theta*5):1+.045*Math.sin(theta*3+seed%9);
    const x=center[0]+sign*span*.52*Math.cos(theta)*r*shape;
    const y=center[1]+length*Math.sin(theta)*r*shape+(isDragon?-.20:0)*Math.cos(theta)*r;
    const z=root[2]+flap*(.5+.5*Math.cos(theta)*r)+.045*(1-r*r);
    return [x,y,z];
   };
   const n=24,steps=4;
   for(let j=0;j<steps;j++)for(let i=0;i<n;i++){
    const a=i*tau/n,b=(i+1)*tau/n,r0=j/steps,r1=(j+1)/steps;
    const v0=at(a,r0),v1=at(a,r1),v2=at(b,r1),v3=at(b,r0);
    const h=mythic?44:isBroad?(j===steps-1&&!art?.leaf?-1:(color+((i+seed)%5===0?18:0))%360):185+((i+seed)%3)*2;
    const m=mythic?.85:isBroad?.48:.20;
    if(sign===1){face(v0,v1,v2,h,m);if(j)face(v0,v2,v3,h,m);}
    else{face(v0,v2,v1,h,m);if(j)face(v0,v3,v2,h,m);}
   }
   for(let i=0;i<7;i++){
    const theta=(i/7)*tau,mid=at(theta,.55),tip=at(theta,.96);
    tube([root,center,mid,tip],[.008,.007,.005,.0025],mythic?44:isBroad?(color+12)%360:176,.42,5);
   }
   if(isBroad&&!mythic&&!art?.leaf){
    const p=at(.45,.62);shell([p[0],p[1],p[2]+.008],[.043,.061,.009],-1,.22,sign*.3,4,10);
   }
  }
 }
 // Stable per-identity proportions retain uniqueness even within a family.
 return triangles.map(([a,b,c,h,m])=>[a,b,c].map(([x,y,z])=>[x*w,y*l*unique,z]).concat([h,m]));
}
