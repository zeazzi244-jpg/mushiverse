// Closed ellipsoids and tapered limbs in model space. Paint once per pose;
// the fight's short compositor animations move the finished portrait.
const cache = new Map();
const rings = 10, slices = 18;
// "5D" is a cinematic presentation tier, not a separate rendering dimension.
export function insectVisualTier(card) {
  const id=String(card?.id??card?.name??'');
  const legendary=card?.rarity==='LR' && /アルバセラフ|ALBA\s*SERAPH/i.test(id);
  return legendary?'mythic-cinematic':'semi-real-3d';
}
// Resolve the established catalogue identity without changing saved card data.
export function insectSpecies(card, catalogue=globalThis.window) {
  if(typeof card?.species==='string'&&card.species)return card.species;
  const identity=card?.id??card?.name;
  for(const [get,field] of [
    ['mushiverseOriginalCard','slug'],['mushiverseOriginalCardById','slug'],
    ['mushiverseClassicCard','legacyName'],['mushiverseArchivedCard','name']
  ]) {
    try{
      const value=catalogue?.[get]?.(identity)?.[field];
      if(typeof value==='string'&&value)return value;
    }catch{/* A missing catalogue entry is allowed. */}
  }
  return '';
}
export const INSECT_POSES=Object.freeze(['idle','strike','special','recoil','victory','knockout']);
export function insectMesh(card, species='', pose='idle') {
  if(!INSECT_POSES.includes(pose))pose='idle';
  const drive=pose==='special'?1:pose==='strike' ? .70 : pose==='victory' ? .55 : 0;
  const recoil=pose==='recoil' ? .6 : pose==='knockout' ? 1 : 0;
  const identity=String(card?.id??card?.name??'');
  const signature=Array.from(identity).reduce((n,c)=>(Math.imul(n,31)+c.codePointAt(0))>>>0,17);
  const bodyScale=0.88+(signature%7)*0.04;
  const hornScale=0.85+(Math.floor(signature/7)%7)*0.05;
  const butterfly = /swallowtail|butterfly|moth|morpho|蝶|チョウ|アゲハ|モルフォ|セラフ|蛾/i.test(species+identity);
  const dragonfly = /dragonfly|トンボ|蜻蛉|ヤンマ|シオカラ|アカネ/i.test(species+identity);
  const mantis = /mantis|カマキリ|蟷螂/i.test(species+identity);
  const beetle = /beetle|stag|rhinoceros|jewel|ladybird|longhorn|firefly|カブト|クワガタ|甲虫|鍬形|コガネ|タマムシ|カミキリ|テントウ|ホタル/i.test(species+identity);
  const stag = /stag|クワ|顎|アゴ|鍬形/i.test(species+identity);
  const rhino = /rhinoceros|カブト|兜/i.test(species+identity);
  const winged = /bee|cicada|ハチ|セミ/i.test(species+identity);
  const ladybird = /ladybird|テントウ/i.test(species+identity);
  const jumping = /grasshopper|cricket|バッタ|コオロギ/i.test(species+identity);
  const mythic=insectVisualTier(card)==='mythic-cinematic';
  const rawHue=[...identity].reduce((n,c)=>(n*31+c.codePointAt(0))%360,0);
  // More natural exoskeleton palettes: chestnut, bronze, obsidian-green and jewel tones.
  const hue=mythic?44:ladybird?5+rawHue%18:beetle?([18,26,34,43,94,133,181,203][signature%8]+rawHue%12):mantis?81+rawHue%44:rawHue;
  // Stable per-identity proportions on all archetypes, including winged and generic insects.
  // Continuous width and length variation avoids repeating a small set of discrete shapes.
  const width=0.94+(signature/0xffffffff)*.12;
  const length=0.96+((Math.imul(signature,2654435761)>>>0)/0xffffffff)*.08;
  // Stable per-card sculpt details: same identity always produces the same anatomy.
  // These alter geometry rather than merely recoloring the shared archetype.
  const sculptSeed=(salt)=>((Math.imul(signature^(salt*0x9e3779b1),1664525)+1013904223)>>>0)/0xffffffff;
  const headScale=.88+sculptSeed(1)*.26;
  const thoraxScale=.88+sculptSeed(2)*.24;
  const abdomenScale=.88+sculptSeed(3)*.26;
  const legReach=.88+sculptSeed(4)*.28;
  const jawSpread=.86+sculptSeed(5)*.35;
  const shellRidge=.012+sculptSeed(6)*.022;
  const triangles = [];
  function shell(center, radii, angle, color, metal=1) {
    const vertices = [];
    for (let j=0;j<=rings;j++) {
      const lat=Math.PI*j/rings;
      for(let i=0;i<slices;i++) {
        const lon=2*Math.PI*i/slices;
        const x=radii[0]*Math.sin(lat)*Math.cos(lon), y=radii[1]*Math.cos(lat);
        vertices.push([(center[0]+x*Math.cos(angle)-y*Math.sin(angle))*width,
          (center[1]+x*Math.sin(angle)+y*Math.cos(angle))*length,center[2]+radii[2]*Math.sin(lat)*Math.sin(lon)]);
      }
    }
    for(let j=0;j<rings;j++)for(let i=0;i<slices;i++){
      const a=j*slices+i,b=j*slices+(i+1)%slices;
      if(j)triangles.push([vertices[a],vertices[b],vertices[a+slices],color,metal]);
      if(j<rings-1)triangles.push([vertices[b],vertices[b+slices],vertices[a+slices],color,metal]);
    }
  }
  // No.001: 紅玻璃ルーメル. Unique sculpt and six pose-dependent joint sets.
  if(identity==='mv-classic-001'||identity==='紅玻璃ルーメル'){
    const crimson=4, obsidian=215;
    const action=pose==='special'?1:pose==='strike'?.72:pose==='victory'?.45:0;
    const stagger=pose==='recoil'?.18:pose==='knockout'?.36:0;
    const lift=pose==='victory'?.10:pose==='knockout'?-.14:0;
    shell([0,-.18,-.08+lift],[.34,.49,.19],0,obsidian,.24);
    shell([0,.28,.04+lift],[.27,.24,.20],0,obsidian,.28);
    shell([0,.57,.06+lift],[.20,.17,.14],0,obsidian,.22);
    for(const side of [-1,1]){
      shell([side*.165,-.20,.15+lift],[.19,.43,.28],-side*.055,crimson,.94);
      // Three spots on each wing cover, plus one on the midline.
      for(const [x,y,z] of [[.12,-.46,.392],[.20,-.22,.432],[.11,.035,.405]]){
        shell([side*x,y,z+lift],[.062,.063,.014],0,obsidian,.12);
      }
      shell([side*.115,.61,.16+lift],[.048,.052,.03],0,14,.25);
      for(let i=0;i<3;i++){
        const y=.14-i*.25;
        const kneeX=side*(.42+i*.025+action*.10-stagger*.13);
        const kneeY=y-.09+action*(i===0?.16:-.10);
        const footX=side*(.57+action*.16-stagger*.23);
        const footY=y-.19+action*(i===0?.27:-.12)-stagger*.14;
        // Femur, knee, tibia and tarsus change position per attack pose.
        shell([side*.29,y-.02,-.11+lift],[.19,.045,.045],side*(.28+action*.12),obsidian,.25);
        shell([kneeX,kneeY,-.13+lift],[.055,.055,.055],0,obsidian,.2);
        const dx=footX-kneeX,dy=footY-kneeY;
        shell([(footX+kneeX)/2,(footY+kneeY)/2,-.16+lift],
          [Math.hypot(dx,dy)/2+.02,.03,.031],Math.atan2(dy,dx)-Math.PI/2,obsidian,.18);
        shell([footX+side*.055,footY-.035,-.17+lift],[.075,.022,.022],side*.25,obsidian,.17);
      }
      shell([side*.19,.75+action*.06,.02+lift],[.025,.18,.025],-side*.33,obsidian,.2);
    }
    shell([0,.12,.385+lift],[.055,.055,.022],0,obsidian,.14);
    shell([0,-.20,.433+lift],[.014,.38,.012],0,obsidian,.18);
    return triangles;
  }
  function limb(x,y,tx,ty,r,z) {
    shell([(x+tx)/2,(y+ty)/2,z],[Math.hypot(tx-x,ty-y)/2+r,r,r],Math.atan2(ty-y,tx-x),mythic?44:(hue+11)%360,.4);
  }
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      if(jumping&&i===0){limb(s*.16,-.28,s*.58,-.54,.075,-.04);limb(s*.58,-.54,s*.78,-.13,.032,-.1);continue;}
      const y=-.28+i*.26, knee=s*((.62+i*.025)*legReach-drive*.06-recoil*.12);
      const kneeY=y+.16+(i===2?drive*.14:i===0?-drive*.1:0)-recoil*.08;
      if(mantis && i===2){
        const foreY=.73+drive*.22;limb(s*.14,.26,s*(.51-drive*.07),foreY,.068,.05+drive*.08);limb(s*(.51-drive*.07),foreY,s*(.38-drive*.16),.45+drive*.48,.032,.08+drive*.1);continue;
      }
      limb(s*.17,y,knee,kneeY,.046,-.1+drive*.02);
      limb(knee,kneeY,s*((.82-i*.04)*legReach-recoil*.16),y-.18+i*.16+(i===2?drive*.14:-drive*.12),.03,-.12);
    }
    limb(s*.11,.69,s*(.34+drive*.08-recoil*.08),.98+drive*.08,.024,.09);
    if(butterfly){
      shell([s*(.46-drive*.07),.22,.08+drive*.19],[.34,.63,.045+drive*.045],-s*(.67-drive*.30),hue,.85);
      shell([s*(.4-drive*.06),-.24,.05+drive*.14],[.29,.39,.05],s*(.7-drive*.25),(hue+24)%360,.8);
      if(mythic)shell([s*.36,-.45,.045],[.16,.38,.04],-s*.46,hue,.94);
    } else if(dragonfly){
      for(const y of [.08,.3])shell([s*(.48-drive*.05),y,.13+drive*.16],[.48,.09,.022+drive*.03],s*(.12+drive*.23),175,.8);
    } else if(winged){
      shell([s*.36,.05,.1+drive*.15],[.16,.46,.035],-s*(.75-drive*.27),(hue+40)%360,.55);
    } else if(!mantis){
      shell([s*.14,-.24,.075],[.17*bodyScale,.48*bodyScale,.19],s*.025,hue);
      if(stag){
        // Paired, outward-curving mandibles distinguish stag beetles from rhinoceros beetles.
        const jaw=s*(.34*jawSpread+drive*.11-recoil*.08),jawY=.94+drive*.05;
        limb(s*.12,.67,jaw,jawY,.055,.16+drive*.045);
        limb(jaw,jawY,s*(.19-drive*.035),1.13*hornScale+drive*.06,.035,.2+drive*.06);
        limb(jaw,jawY,s*(.26+drive*.025),.85+drive*.03,.026,.19+drive*.04);
      }
    }
  }
  if(winged)shell([0,-.28,.09],[.22*bodyScale,.43,.17],0,hue,.6);
  if(dragonfly || mantis)shell([0,-.27,.07],[mantis?.12:.07,.56,.09],0,hue,.7);
  if(rhino){
    // Raised, forked thoracic horn silhouette.
    const tip=1.02*hornScale+drive*.15;limb(0,.56,.02,tip,.065,.2+drive*.13);
    limb(.02,tip,-.14,1.16+drive*.15,.033,.22+drive*.13);
    limb(.02,tip,.14,1.16+drive*.15,.033,.22+drive*.13);
  }
  if(beetle && !butterfly && !dragonfly && !mantis){
    // Distinct armored abdomen and central wing-case seam.
    shell([0,-.23,.15],[.36*bodyScale*abdomenScale,.49*bodyScale,.24*abdomenScale],0,hue,.95);
    if(ladybird){
      for(const sign of [-1,1])for(const y of [-.45,-.22,.02]){
        // Small raised marks follow the armored shell.
        shell([sign*.15,y,.32],[.055,.055,.009],0,(hue+170)%360,.13);
      }
    }
    shell([0,-.24,.37*abdomenScale],[shellRidge,.4,.013],0,26,.2);
  }
  if(butterfly)shell([0,-.23,.13],[.085,.48,.1],0,31,.45);
  shell([0,.23,.11],[(butterfly?.15:.28)*thoraxScale,.25*thoraxScale,.21*thoraxScale],0,hue,.8);
  shell([0,.54,.11],[.17*headScale,.19*headScale,.15*headScale],0,31,.42);
  for(const s of [-1,1])shell([s*.14,.58,.18],[.062,.077,.067],0,10,.25);
  if(recoil){
    const angle=-.20*recoil,cos=Math.cos(angle),sin=Math.sin(angle);
    return triangles.map(([a,b,c,h,m])=>[a,b,c].map(([x,y,z])=>[x,y*cos-z*sin,y*sin+z*cos-recoil*.07]).concat([h,m]));
  }
  return triangles;
}

export function insectPortrait(card, side,pose='idle') {
  if(!INSECT_POSES.includes(pose))pose='idle';
  const species=insectSpecies(card);
  const tier=insectVisualTier(card);
  const key=JSON.stringify([card.id,card.trait,card.rarity,side,species,tier,pose]);
  let stamp=cache.get(key);
  const canvas=document.createElement('canvas');
  canvas.width=320;canvas.height=252;
  const ctx=canvas.getContext('2d');
  if(!ctx)return null;
  if(!stamp){
    const dir=side==='player'?1:-1;
    function project([x,y,z]){
      const u=(x*.42+y*.91)*dir, v=-x*.91+y*.42;
      return [160+u*119,142-(v*.50+z*.87)*119,v*(-.87)+z*.50];
    }
    const facets=insectMesh(card,species,pose).map(([a,b,c,h,m])=>{
      const p=project(a),q=project(b),r=project(c);
      const u=q.map((v,i)=>v-p[i]),v=r.map((n,i)=>n-p[i]);
      const nx=(u[1]*v[2]-u[2]*v[1])*95,ny=(u[2]*v[0]-u[0]*v[2])*91,nz=u[0]*v[1]-u[1]*v[0];
      const length=Math.hypot(nx,ny,nz)||1;
      const light=Math.max(0,(-nx*.35-ny*.48+nz*.8)*Math.sign(nz)/length);
      const tone=(tier==='mythic-cinematic'?32:11)+light*(tier==='mythic-cinematic'?42:33)+Math.pow(light,5)*(tier==='mythic-cinematic'?26:27)*m;
      return {p,q,r,depth:p[2]+q[2]+r[2],paint:'hsl('+h+' '+(tier==='mythic-cinematic'?17:35)+'% '+tone+'%)'};
    }).sort((a,b)=>a.depth-b.depth);
    for(const {p,q,r,paint} of facets){
      ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.lineTo(r[0],r[1]);ctx.closePath();
      ctx.fillStyle=ctx.strokeStyle=paint;ctx.lineWidth=.45;ctx.fill();ctx.stroke();
    }
    stamp=canvas;
    if(cache.size>=10)cache.delete(cache.keys().next().value);
    cache.set(key,stamp);
  } else ctx.drawImage(stamp,0,0);
  canvas.className='rpsInsectModel';canvas.dataset.visualTier=tier;canvas.dataset.pose=pose;canvas.setAttribute('aria-hidden','true');return canvas;
}
