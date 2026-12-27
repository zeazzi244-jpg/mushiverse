import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createPachinkoGachaController} from '../js/gacha-pachinko.mjs';
function harness(){
 let now=0,id=0,active=true,reduced=false;const tasks=new Map(),frames=[],sounds=[];
 const controller=createPachinkoGachaController({paint:x=>frames.push({...x}),clear:()=>frames.push({phase:'clear'}),
  cue:x=>sounds.push({...x}),active:()=>active,reduced:()=>reduced,
  schedule:(fn,ms)=>{tasks.set(++id,{fn,at:now+ms});return id},unschedule:id=>tasks.delete(id)});
 function advance(ms){const end=now+ms;while(true){const next=[...tasks].sort((a,b)=>a[1].at-b[1].at)[0];if(!next||next[1].at>end)break;tasks.delete(next[0]);now=next[1].at;next[1].fn()}now=end}
 return {controller,frames,sounds,tasks,advance,reduce:()=>{reduced=true},inactive:()=>{active=false}};
}
test('all rarity reveals are neutral and identical until the selected capsule has been opened',()=>{
 const hs=['N','R','SR','SSR','LR'].map(rarity=>{const h=harness();assert.equal(h.controller.play(Object.freeze({rarity,index:1,count:10})),true);h.advance(900);return h});
 for(const h of hs)assert.deepEqual(h.frames,hs[0].frames);
 for(const h of hs)assert.deepEqual(h.sounds,[{phase:'heartbeat',index:1,count:10}]);
 for(const h of hs)h.advance(200);
 assert.equal(hs[0].frames.at(-1).phase,'clear');
 assert.equal(hs[3].frames.at(-1).tier,'SSR');assert.equal(hs[4].frames.at(-1).tier,'LR');
 assert.equal(hs[3].sounds.at(-1).phase,'goldHit');assert.equal(hs[4].sounds.at(-1).phase,'revival');
 for(const h of hs){h.advance(2500);assert.equal(h.tasks.size,0);assert.equal(h.frames.at(-1).phase,'clear')}
});
test('reduce motion or an inaccessible presentation bypasses all extra effects',()=>{
 for(const mode of ['reduce','inactive']){const h=harness();h[mode]();assert.equal(h.controller.play({rarity:'LR',index:10,count:10}),false);h.advance(4000);assert.deepEqual(h.sounds,[]);assert.equal(h.tasks.size,0);}
});
test('skip, page ownership change and mid-draw Reduce Motion cancel delayed effects',()=>{
 for(const mode of ['close','reduce','inactive']){const h=harness();h.controller.play({rarity:'LR',index:10,count:10});h.advance(550);if(mode==='close')h.controller.close();else h[mode]();h.advance(3000);assert.deepEqual(h.sounds,[{phase:'heartbeat',index:10,count:10}]);assert.equal(h.tasks.size,0);assert.equal(h.frames.at(-1).phase,'clear');}
});
test('rapid replacement cancels prior timers and invalid values never generate effects',()=>{
 const h=harness();h.controller.play({rarity:'LR',index:10,count:10});h.advance(600);h.controller.play({rarity:'N',index:1,count:1});h.advance(3500);
 assert.equal(h.sounds.some(x=>x.phase==='revival'),false);
 assert.equal(h.controller.play({rarity:'SSR',index:0,count:10}),false);
 assert.equal(h.controller.play({rarity:'bogus',index:1,count:1}),false);
 assert.equal(h.tasks.size,0);
});
test('optional presentation cannot mutate cards, request a draw, or write HTML from card data',()=>{
 const src=readFileSync('www/js/gacha-pachinko.mjs','utf8');
 assert.doesNotMatch(src,/innerHTML|fetch\s*\(|localStorage|\.rpc\s*\(|Math\.random|\.coins\b|\.cards\b/);
 const html=readFileSync('www/index.html','utf8');
 assert.equal((html.match(/src="js\/gacha-pachinko\.mjs"/g)||[]).length,1);
 assert.match(html,/pachinko\?\.play\(\{rarity:card\.rarity,index:index\+1,count:got\.length\}\)/);
});
test('new synthetic cues share existing graph, deduplicate, and stop on both mute controls',()=>{
 const source=readFileSync('www/js/forest-gacha-audio.js','utf8'), events=new Map(),win=new Map(),prefs=new Map(),oscs=[];
 const param=()=>({setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
 const node=()=>({connect(){},disconnect(){this.disconnected=true}});
 class Context{
  constructor(){this.state='running';this.currentTime=1;this.sampleRate=1000;this.destination={}}
  createGain(){return {...node(),gain:param()}}
  createBuffer(){return {getChannelData:()=>new Float32Array(230)}}
  createBufferSource(){return {...node(),start(){},stop(){}}}
  createBiquadFilter(){return {...node(),frequency:{},Q:{}}}
  createOscillator(){const q={...node(),frequency:param(),start(){},stop(){}};oscs.push(q);return q}
 }
 const document={hidden:false,body:{dataset:{screen:'gacha'}},addEventListener:(k,v)=>events.set(k,v)};
 runInNewContext(source,{window:{AudioContext:Context,addEventListener:(k,v)=>win.set(k,v)},document,localStorage:{getItem:k=>prefs.get(k)??null},console,MutationObserver:class{observe(){}}});
 const send=(k,detail)=>events.get(k)({detail}),cue='mushiverse:gacha-pachinko-cue',d={count:10,index:1};
 events.get('mushiverse:gacha-audio-start')();send(cue,{...d,phase:'goldHit'});assert.equal(oscs.length,0);
 send('mushiverse:gacha-capsule-open',d);const prior=oscs.length;
 send(cue,{...d,phase:'heartbeat'});assert.equal(oscs.length,prior+2);
 send(cue,{...d,phase:'heartbeat'});assert.equal(oscs.length,prior+2);
 prefs.set('mushiverse-screen-ambience','false');events.get('click')({type:'click',target:{closest:()=>true}});
 assert.ok(oscs.every(o=>o.disconnected));send(cue,{...d,phase:'goldHit'});assert.equal(oscs.length,prior+2);
 prefs.set('mushiverse-screen-ambience','true');prefs.set('mushiverse-gacha-mute','true');events.get('change')({type:'change',target:{matches:()=>true}});
 send('mushiverse:gacha-capsule-open',{...d,index:2});send(cue,{...d,index:2,phase:'revival'});assert.equal(oscs.length,prior+2);
});
