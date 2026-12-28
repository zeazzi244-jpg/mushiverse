import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRevealQueue, createRevealPlayer, cueForReveal } from '../js/gacha-cinematic-cues.mjs';

test('only 1 or 10 already-confirmed results are accepted', () => {
  assert.throws(() => buildRevealQueue([]), TypeError);
  assert.throws(() => buildRevealQueue(Array(2).fill({ rarity:'N' })), TypeError);
  assert.equal(buildRevealQueue([{rarity:'N'}]).length, 1);
});
test('ten reveals remain ordered and skipping does not duplicate them', () => {
  const results = Array.from({length:10}, (_,i) => ({rarity:i===9?'LR':'N',isNew:i===9}));
  const player = createRevealPlayer(results);
  assert.equal(player.next().index, 0);
  assert.deepEqual(player.skip().map(x=>x.index), [1,2,3,4,5,6,7,8,9]);
  assert.equal(player.next(), null);
  assert.deepEqual(player.skip(), []);
});
test('rarity effects do not mutate confirmed results', () => {
  const result = Object.freeze({rarity:'SSR',isNew:true,cardId:'card-1'});
  const queue = buildRevealQueue([result]);
  assert.equal(queue[0].effect,'gold');
  assert.equal(cueForReveal(queue[0]).blackout,true);
  assert.equal(result.cardId,'card-1');
});
test('LR has a dedicated cue', () => {
  const [reveal] = buildRevealQueue([{rarity:'LR'}]);
  assert.equal(cueForReveal(reveal).exclusiveCutIn,true);
});

import {planCurrentCapsule,createSettledCinematicPlayer} from '../js/gacha-cinematic-cues.mjs';
test('only current settled rarity determines the distinct cinematic palette and actual LR cut-in',()=>{
 const palettes=['N','R','SR','SSR','UR','LR'].map(rarity=>planCurrentCapsule({rarity}));
 assert.deepEqual(palettes.map(x=>x.effect),['normal','blue','purple','gold','rainbow','legendary']);
 assert.deepEqual(palettes.map(x=>x.lightning),[false,false,false,true,true,true]);
 assert.equal(planCurrentCapsule({rarity:'LR',name:'アルバセラフ'}).banner,'LR · アルバセラフ');
 assert.equal(planCurrentCapsule({rarity:'SSR',name:'アルバセラフ'}).banner,'SSR');
 assert.equal(planCurrentCapsule({rarity:'LR',name:'unknown'}).banner,'LR');
 assert.equal(planCurrentCapsule({rarity:'SSR',isNew:true}).duration,2050);
 assert.equal(planCurrentCapsule({rarity:'SSR',isNew:false}).duration,900);
});
function timeline(){
 let now=0,id=0,reduce=false,visible=true;const jobs=new Map(),seen=[];
 const player=createSettledCinematicPlayer({paint:p=>seen.push(p.effect),clear:()=>seen.push('clear'),active:()=>visible,reduced:()=>reduce,schedule:(fn,ms)=>{jobs.set(++id,{fn,time:now+ms});return id},unschedule:id=>jobs.delete(id)});
 function tick(ms){const end=now+ms;while(true){const n=[...jobs].sort((a,b)=>a[1].time-b[1].time)[0];if(!n||n[1].time>end)break;jobs.delete(n[0]);now=n[1].time;n[1].fn()}now=end}
 return {player,tick,seen,jobs,reduce:()=>{reduce=true},hide:()=>{visible=false}};
}
test('cinematic never reveals a tier before existing shell disclosure; duration depends only on known NEW flag',()=>{
 const a=timeline();a.player.play({rarity:'SSR'});a.tick(849);assert.deepEqual(a.seen,['clear']);a.tick(1);assert.equal(a.seen.at(-1),'gold');a.tick(899);assert.equal(a.seen.at(-1),'gold');a.tick(1);assert.equal(a.seen.at(-1),'clear');
 const b=timeline();b.player.play({rarity:'LR',isNew:true});b.tick(1750);assert.equal(b.seen.at(-1),'legendary');b.tick(1150);assert.equal(b.seen.at(-1),'clear');assert.equal(b.jobs.size,0);
});
test('skip, replaced capsule, reduced motion and hidden page cancel all pending effect work',()=>{
 for(const mode of ['close','reduce','hide']){const h=timeline();h.player.play({rarity:'LR',isNew:true});h.tick(500);if(mode==='close')h.player.close();else h[mode]();h.tick(3500);assert.ok(!h.seen.includes('legendary'));assert.equal(h.jobs.size,0)}
 const r=timeline();r.player.play({rarity:'LR'});r.player.play({rarity:'N'});r.tick(3000);assert.ok(!r.seen.includes('legendary'));assert.ok(r.seen.includes('normal'));
 const m=timeline();m.reduce();assert.equal(m.player.play({rarity:'SSR'}),false);assert.equal(m.jobs.size,0);
});

test('V5 roles and jewel change only depend on the already settled real card and NEW flag',()=>{
 const tiers=['N','R','SR','SSR','UR','LR'];
 const newPlans=tiers.map(rarity=>planCurrentCapsule({rarity,isNew:true}));
 assert.deepEqual(newPlans.map(p=>p.role),['logo','logo','stag','beetle','logo','albaseraph']);
 assert.deepEqual(newPlans.map(p=>p.reserve),['white','blue','red','gold','rainbow','rainbow']);
 assert.deepEqual(newPlans.map(p=>p.shift),['none','none','green-red','red-gold','none','none']);
 for(const rarity of tiers){
  const existing=planCurrentCapsule({rarity,isNew:false});
  assert.equal(existing.role,'none');
  assert.equal(existing.shift,'none');
  assert.equal(existing.duration,900);
  assert.equal(planCurrentCapsule({rarity,isNew:true}).duration,2050);
 }
});

import {readFileSync} from 'node:fs';
test('V5 user-supplied ornaments ship offline without scripts or external URLs',()=>{
 for(const mech of ['beetle','stag','logo','albaseraph']){
  const path='assets/gacha/v5/mech_'+mech+'.svg';
  const source=readFileSync(path);
  assert.deepEqual(readFileSync('www/'+path),source);
  const svg=source.toString('utf8');
  assert.match(svg,/<svg\b/);
  assert.doesNotMatch(svg,/<script\b|\bon\w+=|\b(?:href|src)=["']https?:/i);
 }
});
