import test from 'node:test';
import assert from 'node:assert/strict';
import {createSoloMythicEffects,attachSoloMythicEffects,soloMythicCue,MAX_MYTHIC_PARTICLES} from '../js/solo-mythic-effects.mjs';

class Node{
 constructor(name){this.name=name;this.children=[];this.dataset={};this.attrs={}}
 setAttribute(k,v){this.attrs[k]=String(v)}
 append(...nodes){this.children.push(...nodes)}
 querySelector(selector){return this.children.find(n=>'.'+n.className===selector)||null}
}
const doc={createElement:name=>new Node(name),createElementNS:(_,name)=>new Node(name)};
const walk=(n)=>[n,...n.children.flatMap(walk)];
test('no LR ownership/selection means no extra node; card fallback remains unchanged',()=>{
 assert.equal(createSoloMythicEffects({doc}),null);
 assert.equal(createSoloMythicEffects({doc,enabled:1}),null);
 const arena=new Node('div');arena.dataset.visualMode='art';
 assert.equal(attachSoloMythicEffects(arena,{doc,enabled:true}),null);
 assert.equal(arena.children.length,0);
 arena.dataset.visualMode='3d';assert.equal(attachSoloMythicEffects(arena,{doc,enabled:false}),null);assert.equal(arena.children.length,0);
});
test('bounded platinum aura, arrival only at intro, blessing only with actual player winning special',()=>{
 const cue=(phase,impact)=>soloMythicCue(phase,impact);
 assert.equal(cue('ready'),'arrival');assert.equal(cue('battle'),'arrival');
 assert.equal(cue('play'),'aura');
 assert.equal(cue('impact',{outcome:1,skillUsed:false}),'aura');
 assert.equal(cue('impact',{outcome:1,skillUsed:1}),'aura');
 assert.equal(cue('impact',{outcome:-1,skillUsed:true}),'aura');
 assert.equal(cue('impact',{outcome:0,skillUsed:true}),'aura');
 assert.equal(cue('impact',{outcome:1,skillUsed:true}),'blessing');
 const arena=new Node('div');arena.dataset.visualMode='3d';
 const a=attachSoloMythicEffects(arena,{doc,enabled:true,phase:'impact',impact:{outcome:1,skillUsed:true},reducedMotion:true});
 assert.equal(a.dataset.cue,'blessing');assert.equal(a.dataset.reduced,'true');assert.equal(a.attrs['aria-hidden'],'true');
 assert.equal(arena.dataset.mythicFx,'true');
 assert.equal(attachSoloMythicEffects(arena,{doc,enabled:true}),a);assert.equal(arena.children.length,1);
 const nodes=walk(a),sparks=nodes.find(n=>n.attrs.class==='mythicSpark');
 assert.equal(sparks.children.length,MAX_MYTHIC_PARTICLES);
 assert.ok(nodes.length<42);assert.equal(nodes.filter(n=>n.name==='svg').length,1);
 assert.equal(nodes.some(n=>n.name==='canvas'||n.name==='image'||n.name==='filter'),false);
 assert.ok(nodes.some(n=>n.textContent==='白金の加護'));
 const css=nodes.find(n=>n.name==='style').textContent;
 assert.doesNotMatch(css,/infinite|url\(/);assert.match(css,/prefers-reduced-motion/);
});
