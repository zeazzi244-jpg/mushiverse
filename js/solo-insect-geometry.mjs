// Formal renderer's original, deterministic anatomical models. This is not a
// catalogue edit, downloaded model, or a claim of individually sculpted art.
import {insectSpecies,insectVisualTier} from './battle-insect-mesh.mjs';
import {modelPalette} from './solo-model-palettes.mjs';
const tau=Math.PI*2,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const sub=(a,b)=>a.map((v,i)=>v-b[i]),add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,k)=>a.map(v=>v*k);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>mul(a,1/(Math.hypot(...a)||1));
export const MODEL_FAMILIES=Object.freeze(['stag','rhino','mantis','dragonfly','butterfly','moth','bee','cicada','grasshopper','longhorn','ladybird','beetle','waterstrider','waterbug','generic']);
// The ambiguous archived fantasy names were checked against their actual
// bundled card portraits. The family/color choices below are presentation
// metadata only, separate from the immutable catalogue.
const ARCHIVED_ART=Object.freeze({
 // Art-aligned visual variants observed in the four owner screenshots.
 '神威クワガタ':{family:'stag',hue:272,raised:true,trim:44},
 '黒皇クワガタ':{family:'stag',hue:262,raised:true},
 '嵐峰角ヴォルネ':{family:'stag',hue:276,raised:true},
 '葉刻カディル':{family:'mantis',hue:81,leaf:true,mark:345},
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
 const color=mythic?44:modelPalette(card)?.hue??art?.hue??(family==='mantis'||family==='grasshopper'?78+seed%32:family==='ladybird'?8+seed%12:family==='bee'?35+seed%15:family==='dragonfly'?156+seed%100:family==='butterfly'||family==='moth'?(seed%320):[19,23,28,42,82,122,174,204][seed%8]+seed%8);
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
  const radius=family==='ladybird'?.29:family==='longhorn'?.18:family==='waterbug'?.21:.255,abdLen=family==='longhorn'?.53:family==='ladybird'?.36:.48;
  // A darker ventral plate and separate elytra, rather than three inflated spheres.
  shell([0,-.30,bodyZ-.045],[radius*.99,abdLen,.15],color,.43,0,8,16);
  for(const sign of [-1,1]){
   shell([sign*radius*.52,-.30,bodyZ+.035],[radius*.52,abdLen*.99,.165],color+(sign===1?2:0),.68,sign*.025,12,18);
   // Fine elytral ridges: longhorn and beetle silhouettes have a visible seam.
   for(const offset of [.19,.46,.72])tube([[sign*radius*offset,-.67,bodyZ+.12],[sign*radius*offset,-.36,bodyZ+.185],[sign*radius*offset,-.05,bodyZ+.13]],[.003,.004,.003],color,.48,5);
   // Raised side rim follows the tapered wing case; ceremonial SSR trim follows artwork.
   const edgeHue=art?.trim??color;
   tube([[sign*radius*.32,-.72,bodyZ+.005],[sign*radius*.91,-.58,bodyZ+.04],[sign*radius*1.02,-.32,bodyZ+.045],[sign*radius*.88,-.08,bodyZ+.04],[sign*radius*.46,.11,bodyZ+.045]],[.007,.009,.011,.009,.006],edgeHue,.67,6);
   if(family==='ladybird'||art?.spots)for(const y of [-.53,-.32,-.08]){
    const z=bodyZ+.06+.20*Math.sqrt(Math.max(.1,1-((y+.3)/abdLen)**2));
    shell([sign*radius*.47,y,z],[.052,.061,.010],art?.spots?43:-1,.14,0,4,10);
   }
  }
  // Longitudinal seam and pronotum with a solid lower shield and flared edge.
  tube([[0,-.76,bodyZ+.03],[0,-.52,bodyZ+.17],[0,-.22,bodyZ+.198],[0,.10,bodyZ+.09]],[.006,.008,.008,.005],art?.trim??-1,.45,6);
  shell([0,.18,bodyZ+.015],[radius*1.04,.255,.145],color,.62,0,12,18);
  for(const sign of [-1,1])tube([[sign*.12,-.03,bodyZ+.035],[sign*radius*.98,.11,bodyZ+.045],[sign*radius*.84,.31,bodyZ+.06],[sign*.12,.38,bodyZ+.04]],[.008,.013,.010,.005],art?.trim??color,.55,7);
 }else if(family==='waterstrider'){
  shell([0,-.23,bodyZ-.04],[.085,.44,.08],color,.72);shell([0,.15,bodyZ-.05],[.10,.25,.09],color,.75);
 }else if(family==='dragonfly'||mantis){
  for(let i=0;i<8;i++){const radius=(mantis?.118:.073)*(1-i*.065);shell([0,-.10-i*.105,bodyZ+.04],[radius,.082,radius*.82],color+i*.8,.69,0,5,10);}
  shell([0,.24,bodyZ+.10],[mantis?.125:.145,.29,.13],color,.77);
  if(art?.leaf)for(const sign of [-1,1]){
   for(let n=0;n<2;n++){
    const root=[sign*.08,-.04-n*.16,bodyZ+.07],mid=[sign*(.25+n*.04),-.26-n*.15,bodyZ+.20],tip=[sign*(.43+n*.035),-.49-n*.17,bodyZ+.12];
    const edgeA=[mid[0]+sign*.11,mid[1]+.15,mid[2]-.035],edgeB=[mid[0]-sign*.11,mid[1]-.15,mid[2]-.035];
    face(root,edgeA,mid,color,.24);face(edgeA,tip,mid,color,.28);face(root,mid,edgeB,color,.27);face(edgeB,mid,tip,color,.24);
    tube([root,mid,tip],[.009,.006,.001],color,.28,6);
    for(const edge of [edgeA,edgeB])tube([mid,edge],[.004,.001],art?.mark??color,.32,5);
    if(art?.mark)shell([mid[0],mid[1],mid[2]+.007],[.058,.10,.009],art.mark,.24,sign*.35,5,12);
   }
  }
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
 shell([0,headY,headZ],[mantis?.15:.165,.165,mantis?.13:.105],color,.56,0,10,16);
 if(armored)for(const sign of [-1,1])tube([[sign*.04,headY+.07,headZ+.09],[sign*.108,headY+.035,headZ+.085],[sign*.15,headY-.07,headZ+.055]],[.005,.009,.004],art?.trim??color,.45,6);
 for(const sign of [-1,1]){
  shell([sign*(mantis?.123:.142),headY+.045,headZ+.035],[mantis?.060:.036,mantis?.079:.048,mantis?.069:.046],-1,.54,0,7,12);
  const antennaLength=family==='longhorn'?.76:family==='grasshopper'?.43:family==='butterfly'||family==='moth'?.35:.21;
  tube([[sign*.09,headY+.09,headZ+.065],[sign*.17,headY+antennaLength*.36,headZ+.13],[sign*.23,headY+antennaLength*.72,headZ+.11],[sign*(family==='longhorn'?.47:.29),headY+antennaLength,headZ+.07]],[.012,.010,.006,.003],art?.mark??color,.36,7);
  if(armored)for(let n=0;n<3;n++){const q=[sign*(.235+n*.017),headY+antennaLength*(.74+n*.09),headZ+.09];tube([q,[q[0]+sign*.042,q[1]+.017,q[2]-.012]],[.009,.003],color,.42,5);}
  if(family==='butterfly')shell([sign*.27,headY+antennaLength,headZ+.06],[.017,.030,.019],-1,.4,0,4,8);
  for(let i=0;i<3;i++){
   // Six legs attach to the thorax, splay fore/mid/hind, with coxa,
   // femur, tibia and tarsal claws. Toes actually meet the z=0 ground.
   const y=(armored?-.10:-.23)+i*.19,root=[sign*(armored?.135:.08),y,bodyZ-.055];
   const kneeX=sign*((family==='waterstrider'?.72:mantis&&i===2?.38:.48)+(i===0&&leap?.08:0)-fold*.22),kneeY=y+[-.23,-.015,.17][i]+(i===2?strike*.09:0),kneeZ=mantis&&i===2?bodyZ+.25:.16;
   const footX=sign*((family==='waterstrider'?.96:leap&&i===0?.80:.66)+i*.02-fold*.35),footY=y+[-.37,-.09,.23][i]+(i===2?strike*.15:0),footZ=.014+fold*.10;
   const knee=[kneeX,kneeY,kneeZ],ankle=[footX,footY,footZ+.025],toe=[footX+sign*.055,footY+.065,footZ];
   if((mantis||family==='waterbug')&&i===2){
    const a=[sign*.33,.70,bodyZ+.25+strike*.09],b=[sign*(.31+strike*.12),.92+strike*.21,bodyZ+.19];
    tube([root,a,b],[.058,.046,.024],color,.72);for(let q=1;q<=3;q++){const t=q/4,p=add(a,mul(sub(b,a),t));tube([p,[p[0]-sign*.06,p[1]+.025,p[2]-.045]],[.015,.002],color,.66,6);}
   }else{
    const coxa=add(root,mul(sub(knee,root),.20)),femur=add(root,mul(sub(knee,root),.53));
    tube([root,coxa,femur,knee],[.030,.041,leap&&i===0?.073:.043,.019],color,.61,8);
    shell(knee,[.029,.033,.029],art?.mark??color,.44,0,5,9);
    const mid=add(knee,mul(sub(ankle,knee),.52));
    tube([knee,mid,ankle],[.024,.020,.011],color,.55,8);
    // Distinct small insect tibial spines and segmented hooked feet.
    for(let q=1;q<=3;q++){const p=add(knee,mul(sub(ankle,knee),q/4));tube([p,[p[0]+sign*.035,p[1]-.026,p[2]-.018]],[.010,.0015],art?.mark??color,.4,5);}
    tube([ankle,toe],[.012,.007],color,.38,7);
    for(const claw of [-1,1])tube([toe,[toe[0]+sign*.018,toe[1]+claw*.020,toe[2]-.004],[toe[0]+sign*.025,toe[1]+claw*.032,Math.max(.001,toe[2]-.014)]],[.006,.004,.0016],-1,.32,6);
   }
  }
  if(family==='stag'){
   const rise=art?.raised?.20:0,opening=strike*.055;
   const a=[sign*.105,.59,headZ+.04],b=[sign*(.23-opening),.74,headZ+.075+rise*.25],c=[sign*(.32-opening),.88,headZ+.12+rise*.58+strike*.06],d=[sign*(.27-opening),1.025,headZ+.13+rise*.85+strike*.08],tip=[sign*(.13-opening),1.16+unique*.022,headZ+.14+rise+strike*.09];
   tube([a,b,c,d,tip],[.070,.065,.049,.030,.005],color,.67,12);
   for(const [p,length] of [[b,.105],[c,.14],[d,.095]]){
    const tooth=[p[0]-sign*length,p[1]+.045,p[2]+.035];tube([p,[p[0]-sign*length*.55,p[1]+.018,p[2]+.019],tooth],[.028,.017,.002],art?.trim??color,.64,7);
   }
   if(art?.trim)tube([a,b,c,d,tip].map(p=>[p[0]+sign*.016,p[1],p[2]+.011]),[.004,.006,.006,.004,.001],art.trim,.65,6);
  }
 }
 if(family==='rhino'){
  const a=[0,.53,headZ+.11],b=[0,.68,headZ+.19],c=[0,.82,headZ+.33+strike*.10],d=[0,.89,headZ+.48+strike*.12];
  tube([a,b,c,d],[.078,.059,.037,.016],color,.64,12);for(const sign of [-1,1])tube([d,[sign*.045,.99,headZ+.53+strike*.12]],[.017,.002],color,.67,8);
  tube([[0,.18,bodyZ+.14],[0,.44,bodyZ+.24],[0,.63,bodyZ+.30+strike*.08]],[.063,.043,.005],color,.58,10);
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
