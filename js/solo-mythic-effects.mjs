// LR-only decor for Alba Seraph's existing non-combat assist. Never writes
// battle, inventory, wallet, probability, model or audio state. One finite
// CSS-composited SVG: no timers, RAF, GPU uploads, external art or filters.
import {solo3dPose,STAGE_CAMERA_Z,STAGE_CAMERA_Y,STAGE_GROUND_OFFSET} from './solo-3d-stage.mjs';

const NS='http://www.w3.org/2000/svg';
const SERAPH={id:'創世の白蝶・アルバセラフ',rarity:'LR',species:'butterfly'};
export const MAX_MYTHIC_PARTICLES=12;
const css=`
.mvBattleV1Playing .rpsArena[data-visual-mode="3d"][data-mythic="true"][data-mythic-fx="true"]::before{display:none!important}
.soloMythicFx{position:absolute;inset:0 0 34px;pointer-events:none;z-index:2;overflow:hidden}
.soloMythicFx svg{position:absolute;left:50%;top:59%;width:100%;height:auto;max-height:100%;aspect-ratio:2/1;transform:translate(-50%,-59%);overflow:hidden}
@media(max-height:600px){.soloMythicFx{bottom:36px}}
.soloMythicFx[data-paused="true"] *{animation-play-state:paused!important}
.soloMythicFx .mythicRing,.soloMythicFx .mythicFlare,.soloMythicFx .mythicSpark,.soloMythicFx .mythicRay{transform-box:fill-box;transform-origin:center}
.soloMythicFx:not([data-reduced="true"])[data-cue="arrival"] .mythicRing{animation:mvSeraphRing .72s ease-out both}
.soloMythicFx:not([data-reduced="true"])[data-cue="arrival"] .mythicSpark{animation:mvSeraphFloat .72s ease-out both}
.soloMythicFx:not([data-reduced="true"])[data-cue="blessing"] .mythicFlare{animation:mvSeraphBless .92s ease-out both}
.soloMythicFx:not([data-reduced="true"])[data-cue="blessing"] .mythicRay{animation:mvSeraphBeam .92s ease-out both}
.soloMythicFx:not([data-reduced="true"])[data-cue="blessing"] .mythicSpark{animation:mvSeraphFloat .92s ease-out both}
@keyframes mvSeraphRing{0%{opacity:0;transform:scale(.56)}55%{opacity:.98;transform:scale(1.12)}100%{opacity:.68;transform:scale(1)}}
@keyframes mvSeraphFloat{0%{opacity:0;transform:translateY(8px) scale(.4)}50%{opacity:1}100%{opacity:.8;transform:translateY(0) scale(1)}}
@keyframes mvSeraphBless{0%{opacity:.1;transform:scale(.62)}47%{opacity:.96;transform:scale(1.12)}100%{opacity:.12;transform:scale(1.35)}}
@keyframes mvSeraphBeam{0%{opacity:0;transform:translateX(-12px) scale(.84)}40%{opacity:.86;transform:translateX(0) scale(1)}100%{opacity:.14;transform:translateX(5px) scale(1.04)}}
@media(prefers-reduced-motion:reduce){.soloMythicFx *{animation:none!important}}
`;
export function soloMythicCue(phase,impact){
 if(phase==='ready'||phase==='battle')return 'arrival';
 if(phase==='impact'&&impact?.outcome===1&&impact?.skillUsed===true)return 'blessing';
 return 'aura';
}
const fmt=n=>Number(n.toFixed(2));
function svgNode(doc,name,attrs={},value){
 const node=doc.createElementNS(NS,name);
 for(const [key,val] of Object.entries(attrs))node.setAttribute(key,String(val));
 if(value!==undefined)node.textContent=value;
 return node;
}
function path(doc,d,attrs={}){return svgNode(doc,'path',{d,...attrs});}
function ellipse(doc,cx,cy,rx,ry,attrs={}){
 return svgNode(doc,'ellipse',{cx,cy,rx,ry,...attrs});
}
function serifText(doc,x,y,text,size,fill){
 return svgNode(doc,'text',{x,y,fill,'font-size':size,'font-family':'Georgia,serif','font-weight':'bold','text-anchor':'middle',stroke:'#21190a','stroke-width':1.7,'paint-order':'stroke'},text);
}
export function createSoloMythicEffects({doc=globalThis.document,enabled=false,phase='play',impact=null,reducedMotion=false,locale='ja'}={}){
 if(enabled!==true||!doc?.createElementNS)return null;
 const cue=soloMythicCue(phase,impact),root=doc.createElement('div');
 root.className='soloMythicFx';root.dataset.cue=cue;root.dataset.reduced=String(reducedMotion===true);
 root.setAttribute('aria-hidden','true');
 const style=doc.createElement('style');style.textContent=css;root.append(style);
 const svg=svgNode(doc,'svg',{viewBox:'0 0 720 360',width:720,height:360,'aria-hidden':'true',focusable:'false'});
 root.append(svg);
 const p=solo3dPose('assist',phase,null,1,SERAPH);
 // The exact fighter canvas uses a 2:1 orthographic frame in both renderers.
 const x=fmt(360*(1+p.x*.44)),y=fmt(180-360*.44*(p.z*STAGE_CAMERA_Z+p.y*STAGE_CAMERA_Y-STAGE_GROUND_OFFSET));
 const defs=svgNode(doc,'defs'),gradient=svgNode(doc,'radialGradient',{id:'soloSeraphGlow'});
 gradient.append(svgNode(doc,'stop',{offset:'0%','stop-color':'#fffef4','stop-opacity':.28}),
  svgNode(doc,'stop',{offset:'48%','stop-color':'#ffe8ab','stop-opacity':.14}),
  svgNode(doc,'stop',{offset:'100%','stop-color':'#efd48b','stop-opacity':0}));
 defs.append(gradient);svg.append(defs);
 const halo=svgNode(doc,'g',{transform:`translate(${x} ${y})`});
 svg.append(halo);
 halo.append(ellipse(doc,0,-10,58,50,{fill:'url(#soloSeraphGlow)'}));
 // Thin, tilted nested elliptical rims suggest depth; leave the actual white
 // butterfly mesh uncovered. Gold only at rims, with platinum highlights.
 const rings=svgNode(doc,'g',{class:'mythicRing',fill:'none'});
 rings.append(ellipse(doc,0,0,43,27,{stroke:'#e6c677','stroke-width':1.3,opacity:.68}),
  ellipse(doc,0,0,39,24,{stroke:'#fffbe9','stroke-width':.9,opacity:.85}),
  ellipse(doc,0,0,36,20,{stroke:'#ffefb0','stroke-width':.8,opacity:.40,'stroke-dasharray':'7 5'}),
  ellipse(doc,0,3,26,36,{stroke:'#f8edc9','stroke-width':.85,opacity:.64,transform:'rotate(28)'}),
  path(doc,'M -34 14 Q 0 37 34 14',{stroke:'#fffde8','stroke-width':1.9,opacity:.94,'stroke-linecap':'round'}),
  path(doc,'M -40 -10 Q -24 -35 0 -32 Q 24 -35 40 -10',{stroke:'#d6b163','stroke-width':1.4,opacity:.7,'stroke-linecap':'round'}));
 halo.append(rings);
 const sparks=svgNode(doc,'g',{class:'mythicSpark','data-particle-count':MAX_MYTHIC_PARTICLES});
 for(let i=0;i<MAX_MYTHIC_PARTICLES;i++){
  const a=i*2*Math.PI/MAX_MYTHIC_PARTICLES+.18;
  const sx=fmt(Math.cos(a)*(i%2?54:49)),sy=fmt(Math.sin(a)*(i%2?34:30));
  const r=i%3===0?2.4:1.5;
  sparks.append(path(doc,`M ${sx} ${fmt(sy-r*1.8)} L ${fmt(sx+r)} ${sy} L ${sx} ${fmt(sy+r*1.8)} L ${fmt(sx-r)} ${sy} Z`,
   {fill:i%3?'#f5dda4':'#fffef4',opacity:i%3?.73:.94}));
 }
 halo.append(sparks);
 if(cue==='arrival'){
  const label=svgNode(doc,'g',{class:'mythicRing'});
  label.append(serifText(doc,0,-55,'ALBA SERAPH',16,'#fffbea'),
    serifText(doc,0,49,locale==='ja'?'創世の白蝶':'Platinum guardian',11,'#f9dfa3'));
  halo.append(label);
 }
 if(cue==='blessing'){
  // A visual-only accompaniment to the player's existing winning special;
  // not a new hit, action, charge or combatant. Never paint over the HP/UI.
  const flare=svgNode(doc,'g',{class:'mythicFlare',fill:'none'});
  flare.append(ellipse(doc,0,0,58,38,{stroke:'#fff2cb','stroke-width':2,opacity:.7}),
   ellipse(doc,0,0,72,48,{stroke:'#fffce9','stroke-width':1,'stroke-dasharray':'15 10',opacity:.8}),
   path(doc,'M -60 0 L -25 0 M 25 0 L 60 0 M 0 -49 L 0 -24 M 0 24 L 0 49',{stroke:'#fffef3','stroke-width':1.7,'stroke-linecap':'round'}));
  halo.append(flare);
  const ray=svgNode(doc,'g',{class:'mythicRay',fill:'none'});
  ray.append(path(doc,`M ${x+35} ${y+12} Q 240 ${y-30} 365 ${y+13} Q 480 ${y+38} 555 ${y+24}`,
   {stroke:'#ffecad','stroke-width':9,opacity:.17,'stroke-linecap':'round'}),
   path(doc,`M ${x+35} ${y+12} Q 240 ${y-30} 365 ${y+13} Q 480 ${y+38} 555 ${y+24}`,
   {stroke:'#e3bd6a','stroke-width':2.6,opacity:.7,'stroke-linecap':'round'}),
   path(doc,`M ${x+34} ${y+17} Q 240 ${y-22} 365 ${y+16} Q 480 ${y+33} 555 ${y+24}`,
   {stroke:'#fffbe6','stroke-width':1.05,opacity:.95,'stroke-linecap':'round'}));
  svg.append(ray);
  svg.append(serifText(doc,272,76,locale==='ja'?'白金の加護':'Platinum Blessing',23,'#fff6d8'));
 }
 return root;
}
export function attachSoloMythicEffects(arena,options){
 if(arena?.dataset?.visualMode!=='3d'||options?.enabled!==true)return null;
 const previous=arena.querySelector?.('.soloMythicFx');if(previous)return previous;
 const effects=createSoloMythicEffects(options);if(!effects)return null;
 arena.append(effects);arena.dataset.mythicFx='true';return effects;
}
