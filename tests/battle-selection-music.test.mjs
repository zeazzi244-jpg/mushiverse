import test from 'node:test';
import assert from 'node:assert/strict';
const flush=()=>new Promise(resolve=>setImmediate(resolve));

async function harness(id,run,{pending=false,throwFirstResume=false}={}){
 const saved={window:globalThis.window,document:globalThis.document,fetch:globalThis.fetch,interval:globalThis.setInterval,clear:globalThis.clearInterval};
 const sources=[],buffers=[],notes=[],fetches=[],intervals=new Map(),resumes=[],prefs=new Map([['mushiverse-battle-volume','0.75']]);
 let next=0,contexts=0,attempts=0;
 const param=()=>({values:[],setValueAtTime(v,t){this.values.push(v)},exponentialRampToValueAtTime(){},setTargetAtTime(){},cancelScheduledValues(){}});
 const ctx={state:pending?'suspended':'running',currentTime:1,destination:{},
  createGain(){return {gain:param(),connect(output){this.output=output},disconnect(){this.disconnected=true}}},
  createBuffer(channels,length,rate){const data=Array.from({length:channels},()=>new Float32Array(length));const b={channels,length,rate,duration:length/rate,getChannelData:i=>data[i]};buffers.push(b);return b;},
  createBufferSource(){const src={starts:0,stops:0,connect(output){this.output=output},disconnect(){this.disconnected=true},start(){this.starts++},stop(){this.stops++}};sources.push(src);return src;},
  createOscillator(){return {frequency:param(),connect(){},disconnect(){},start(){notes.push(this)},stop(){this.stopped=true}}},
  decodeAudioData:async bytes=>{assert.equal(bytes.byteLength,848918);return {duration:35.343673};},
  suspend(){this.state='suspended';return Promise.resolve();},
  resume(){attempts++;if(throwFirstResume&&attempts===1)throw Error('iOS synchronous resume rejection');if(!pending){this.state='running';return Promise.resolve();}return new Promise(resolve=>resumes.push(()=>{this.state='running';resolve()}));}
 };
 try{
  globalThis.window={AudioContext:class{constructor(){contexts++;return ctx}},localStorage:{getItem:k=>prefs.get(k)??null,setItem:(k,v)=>prefs.set(k,String(v))}};
  globalThis.document={hidden:false};
  globalThis.fetch=(url)=>{fetches.push(String(url));return Promise.resolve({ok:true,arrayBuffer:async()=>new ArrayBuffer(848918)});};
  globalThis.setInterval=(fn,ms)=>{const id=++next;intervals.set(id,{fn,ms});return id;};
  globalThis.clearInterval=id=>intervals.delete(id);
  const mod=await import('../js/battle-sfx.mjs?selection-'+id);
  await run({mod,ctx,buffers,sources,notes,fetches,intervals,resumes,prefs,contexts:()=>contexts});
  mod.stopBattleSfx();
 }finally{
  if(saved.window===undefined)delete globalThis.window;else globalThis.window=saved.window;
  if(saved.document===undefined)delete globalThis.document;else globalThis.document=saved.document;
  globalThis.fetch=saved.fetch;globalThis.setInterval=saved.interval;globalThis.clearInterval=saved.clear;
 }
}

test('existing original DARK METAL score loops locally during selection, with one bounded stereo buffer',async()=>{
 await harness('score',({mod,buffers,sources,fetches,intervals,ctx,contexts})=>{
  mod.startBattleMusic(.75,{selection:true});
  mod.startBattleMusic(.75,{selection:true});
  assert.equal(contexts(),1);assert.equal(buffers.length,1);assert.equal(sources.length,1);
  assert.equal(fetches.length,0);assert.equal(intervals.size,0);
  const track=buffers[0],src=sources[0];
  assert.equal(track.channels,2);assert.equal(track.rate,12000);assert.equal(track.length,164571);
  assert.equal(src.loop,true);assert.equal(src.starts,1);assert.equal(src.buffer,track);
  assert.equal(src.output.gain.values[0],.52*.75);
  assert.equal(src.output.output.output,ctx.destination,'same battle music duck bus');
  let peak=0,sum=0,n=0;
  for(const channel of [0,1])for(const x of track.getChannelData(channel)){peak=Math.max(peak,Math.abs(x));sum+=x*x;n++;}
  // Numerically match the existing c12c87b code, not a re-created audition WAV.
  assert.ok(Math.abs(peak-.59961754)<1e-5);assert.ok(Math.abs(Math.sqrt(sum/n)-.09018265)<1e-5);
  mod.battleSfx('select');mod.stopBattleSfx({suspend:false,keepSelection:true});
  assert.equal(src.stops,0,'READY cleanup keeps the existing selection loop');
 });
});

test('normal and boss combat replace selection exclusively; returning reuses only its cached original score',async()=>{
 await harness('switch',async({mod,buffers,sources,fetches,intervals,notes})=>{
  mod.startBattleMusic(.75,{selection:true,boss:true});
  assert.equal(sources.length,1);assert.equal(fetches.length,0,'boss selection is still preparation');
  mod.startBattleMusic(.75,{boss:false});
  assert.equal(sources[0].stops,1);assert.equal(intervals.size,1);
  assert.equal([...intervals.values()][0].ms,270);
  assert.deepEqual(notes.map(x=>x.frequency.values[0]),[330,660,82.41,118]);
  mod.startBattleMusic(.75,{selection:true});
  assert.equal(intervals.size,0);assert.equal(buffers.length,1);assert.equal(sources.length,2);
  assert.equal(sources[1].buffer,buffers[0]);
  mod.startBattleMusic(.75,{boss:true});await flush();
  assert.equal(sources[1].stops,1);assert.equal(intervals.size,0);assert.equal(fetches.length,1);
  assert.match(fetches[0],/\/assets\/audio\/mushiverse-dread-arena\.mp3$/);
  assert.equal(sources[2].buffer.duration,35.343673);
  mod.startBattleMusic(.75,{selection:true});
  assert.equal(sources[2].stops,1);assert.equal(sources.length,4);assert.equal(sources[3].buffer,buffers[0]);
 });
});

test('first iOS pending resume does not replay selection after close or override next combat mode',async()=>{
 await harness('close',async({mod,ctx,sources,resumes})=>{
  mod.startBattleMusic(.75,{selection:true});assert.equal(resumes.length,1);
  mod.stopBattleSfx();resumes[0]();await flush();
  assert.equal(sources.length,0);assert.equal(ctx.state,'suspended');
 },{pending:true});
 await harness('pending-switch',async({mod,ctx,sources,resumes,intervals})=>{
  mod.startBattleMusic(.75,{selection:true});mod.startBattleMusic(.75);
  assert.equal(resumes.length,2);
  resumes[1]();await flush();assert.equal(intervals.size,1);
  resumes[0]();await flush();assert.equal(sources.length,0);
  assert.equal(ctx.state,'running','stale preparation resume must not suspend live combat');
 },{pending:true});
 await harness('pending-keep',async({mod,sources,resumes})=>{
  mod.startBattleMusic(.75,{selection:true});
  mod.stopBattleSfx({suspend:false,keepSelection:true});mod.startBattleMusic(.75,{selection:true});
  assert.equal(resumes.length,1);resumes[0]();await flush();assert.equal(sources.length,1);
 },{pending:true});
});

test('mute, background and explicit stop cancel selection and only restart in a valid foreground request',async()=>{
 await harness('lifecycle',async({mod,ctx,sources,prefs,contexts})=>{
  prefs.set('mushiverse-battle-mute','true');
  mod.startBattleMusic(undefined,{selection:true});assert.equal(contexts(),0);
  mod.setBattleAudioEnabled(true);
  mod.startBattleMusic(undefined,{selection:true});assert.equal(sources.length,1);
  mod.setBattleAudioEnabled(false);assert.equal(sources[0].stops,1);
  mod.stopBattleSfx();assert.equal(ctx.state,'suspended');
  mod.setBattleAudioEnabled(true);globalThis.document.hidden=true;
  mod.startBattleMusic(undefined,{selection:true});await flush();assert.equal(sources.length,1);
  globalThis.document.hidden=false;mod.startBattleMusic(undefined,{selection:true});await flush();
  assert.equal(sources.length,2);mod.stopBattleSfx();assert.equal(sources[1].stops,1);
 });
});

test('a later trusted card gesture can retry a pending or synchronous iOS resume without duplicate loops',async()=>{
 await harness('retry-pending',async({mod,sources,resumes})=>{
  mod.startBattleMusic(.75,{selection:true});
  mod.startBattleMusic(.75,{selection:true,retryPending:true});
  mod.startBattleMusic(.75,{selection:true,retryPending:true});
  assert.equal(resumes.length,2,'one explicit retry only while pending');
  resumes[1]();await flush();assert.equal(sources.length,1);
  resumes[0]();await flush();assert.equal(sources.length,1,'original resume cannot duplicate it');
 },{pending:true});
 await harness('retry-closed',async({mod,ctx,sources,resumes})=>{
  mod.startBattleMusic(.75,{selection:true});mod.startBattleMusic(.75,{selection:true,retryPending:true});
  mod.stopBattleSfx();resumes[1]();await flush();assert.equal(sources.length,0);assert.equal(ctx.state,'suspended');
  resumes[0]();await flush();assert.equal(sources.length,0);assert.equal(ctx.state,'suspended');
 },{pending:true});
 await harness('sync-reject',async({mod,ctx,sources})=>{
  ctx.state='suspended';
  assert.doesNotThrow(()=>mod.startBattleMusic(.75,{selection:true}));
  assert.equal(sources.length,0);
  mod.startBattleMusic(.75,{selection:true,retryPending:true});await flush();
  assert.equal(sources.length,1);
 },{throwFirstResume:true});
});
