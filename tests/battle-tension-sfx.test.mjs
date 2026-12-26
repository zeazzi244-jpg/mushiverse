import test from 'node:test';
import assert from 'node:assert/strict';

async function harness(id,run,{resumePending=false}={}){
 const saved={window:globalThis.window,document:globalThis.document,interval:globalThis.setInterval,clear:globalThis.clearInterval,fetch:globalThis.fetch};
 const notes=[],gains=[],sources=[],intervals=new Map(),prefs=new Map([['mushiverse-battle-volume','1']]);
 let idNext=0,completeResume,contexts=0;
 const param=()=>({events:[],targets:[],cancels:[],
  setValueAtTime(v,t){this.events.push([t,v]);},
  exponentialRampToValueAtTime(v,t){this.events.push([t,v]);},
  setTargetAtTime(v,t,tc){this.targets.push([v,t,tc]);},
  cancelScheduledValues(t){this.cancels.push(t);}
 });
 const ctx={state:resumePending?'suspended':'running',currentTime:10,destination:{},
  createGain(){const node={gain:param(),connect(output){this.output=output;},disconnect(){}};gains.push(node);return node;},
  createOscillator(){return {frequency:param(),connect(g){this.gainNode=g;},disconnect(){},
   start(time){notes.push({osc:this,start:time,frequency:this.frequency.events[0][1],type:this.type,gain:this.gainNode});},
   stop(time){this.stopCount=(this.stopCount??0)+1;this.stopAt=time;}};},
  decodeAudioData:async input=>{assert.equal(input.byteLength,1323044);return {duration:30};},
  createBufferSource(){const src={connect(out){this.output=out},disconnect(){},start(){sources.push(this)},stop(){this.stopped=true}};return src;},
  suspend(){this.state='suspended';return Promise.resolve();},
  resume(){if(!resumePending){this.state='running';return Promise.resolve();}
   return new Promise(resolve=>{completeResume=()=>{this.state='running';resolve();};});}
 };
 try{
  globalThis.window={AudioContext:class{constructor(){contexts++;return ctx;}},localStorage:{getItem:k=>prefs.get(k)??null,setItem:(k,v)=>prefs.set(k,String(v))}};
  globalThis.document={hidden:false};
  globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(1323044)});
  globalThis.setInterval=(fn,ms)=>{const id=++idNext;intervals.set(id,{fn,ms});return id;};
  globalThis.clearInterval=id=>intervals.delete(id);
  const mod=await import('../js/battle-sfx.mjs?tension-'+id);
  const peak=n=>Math.max(...n.gain.gain.events.map(e=>e[1]));
  const cleanup=()=>{for(const n of notes)n.osc.onended?.();notes.length=0;};
  await run({mod,ctx,notes,gains,sources,intervals,prefs,peak,cleanup,completeResume:()=>completeResume(),contexts:()=>contexts});
  mod.stopBattleSfx();
 }finally{
  if(saved.window===undefined)delete globalThis.window;else globalThis.window=saved.window;
  if(saved.document===undefined)delete globalThis.document;else globalThis.document=saved.document;
  globalThis.setInterval=saved.interval;globalThis.clearInterval=saved.clear;globalThis.fetch=saved.fetch;
 }
}

test('last three clock crossings play progressively closer heartbeat transients, not repeated on same or older tick',async()=>{
 await harness('clock',({mod,notes,peak,cleanup,ctx})=>{
  mod.battleCountdownSfx(4);
  assert.equal(notes.length,2);
  cleanup();
  let lastPulse=Infinity,lastPeak=0;
  for(const sec of [3,2,1]){
   ctx.currentTime+=1;
   mod.battleCountdownSfx(sec);
   assert.equal(notes.length,3);
   assert.ok(notes[2].start-notes[0].start<lastPulse);
   assert.ok(peak(notes[0])>lastPeak);
   assert.ok(notes.every(n=>peak(n)<=.25));
   lastPulse=notes[2].start-notes[0].start;
   lastPeak=peak(notes[0]);
   mod.battleCountdownSfx(sec);mod.battleCountdownSfx(sec+1);
   assert.equal(notes.length,3);
   cleanup();
  }
  mod.battleCountdownSfx(0);assert.equal(notes.length,1);
  const ending=notes[0];mod.cancelBattleTension();assert.equal(ending.osc.stopCount,2);
  cleanup();mod.battleCountdownSfx(3);assert.equal(notes.length,3,'new round may use same clock values');
 });
});

test('lock or hide cancels clock tails, pending iOS resume cannot resurrect stale tension',async()=>{
 await harness('pending',async({mod,ctx,notes,completeResume})=>{
  mod.battleCountdownSfx(1);
  mod.cancelBattleTension();
  completeResume();await Promise.resolve();
  assert.equal(notes.length,0);assert.equal(ctx.state,'suspended');
 },{resumePending:true});
 await harness('mute',({mod,ctx,notes,prefs})=>{
  mod.battleCountdownSfx(1);assert.equal(notes.length,3);
  mod.stopBattleSfx();assert.equal(ctx.state,'suspended');
  assert.ok(notes.every(n=>n.osc.stopCount===2));
  prefs.set('mushiverse-battle-mute','true');
  mod.battleWindupSfx(true);mod.battleContactSfx('special','LR');
  assert.equal(notes.length,3);
  prefs.set('mushiverse-battle-mute','false');
  globalThis.document.hidden=true;
  mod.battleCountdownSfx(2);mod.battleContactSfx('hit-dealt','N');
  assert.equal(notes.length,3);
 });
});

test('approved normal track uses a duckable signal bus without changing the audio',async()=>{
 await harness('bus',async({mod,ctx,sources,notes,intervals,contexts})=>{
  mod.startBattleMusic();await new Promise(setImmediate);
  assert.equal(contexts(),1);assert.equal(intervals.size,0);assert.equal(sources.length,1);assert.equal(sources[0].buffer.duration,30);
  assert.equal(notes.length,0);
  const bus=sources[0].output.output;assert.ok(bus!==ctx.destination);assert.equal(bus.output,ctx.destination);
  mod.battleWindupSfx(true);
  assert.ok(bus.gain.targets.some(([v])=>v===.17));
  assert.ok(bus.gain.targets.some(([v,t])=>v===1&&Math.abs(t-10.46)<1e-9));
  assert.ok(notes.slice(-2).every(n=>n.gain.output===ctx.destination));
  ctx.currentTime+=.48;mod.battleContactSfx('special','SSR');
  assert.ok(bus.gain.targets.some(([v])=>v===.32));
  mod.stopBattleSfx();assert.equal(sources[0].stopped,true);assert.equal(bus.gain.targets.at(-1)[0],1);
 });
});

function envelopeAt(n,t){
 const signal=n.gain.gain.events;
 if(t<signal[0][0]||t>signal.at(-1)[0])return 0;
 for(let i=1;i<signal.length;i++)if(t<=signal[i][0]){
  const [a,av]=signal[i-1],[b,bv]=signal[i];
  return a===b?bv:av*Math.pow(bv/av,(t-a)/(b-a));
 }
 return 0;
}
test('contact transient is punchier than the legacy hit, while maximum-volume special+KO stays within headroom',async()=>{
 await harness('contact',async({mod,notes,peak,cleanup,ctx})=>{
  mod.battleCardSfx('hit-dealt','N');
  const base=peak(notes[0]);cleanup();
  mod.battleContactSfx('hit-dealt','N');
  assert.equal(notes.length,3);
  assert.ok(peak(notes[1])>base*1.3);
  assert.ok(peak(notes[0])<=.144);
  cleanup();ctx.currentTime+=1;
  mod.startBattleMusic();await new Promise(setImmediate);
  mod.battleWindupSfx(true);
  ctx.currentTime+=.48;mod.battleContactSfx('special','LR');
  mod.battleSfx('ko',.14);
  let bound=0;
  for(let t=ctx.currentTime;t<ctx.currentTime+.8;t+=.001)
   bound=Math.max(bound,notes.filter(n=>n.osc.stopCount===1).reduce((s,n)=>s+envelopeAt(n,t),0));
  assert.ok(bound<.9,'conservative peak sum '+bound);
 });
});
