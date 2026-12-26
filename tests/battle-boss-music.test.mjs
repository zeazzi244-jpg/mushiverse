import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';

const path='assets/audio/mushiverse-dread-arena.mp3';
const digest='1d79a32eed03c520a47d319504ae5a003a3c34ce17a86b0573db25172715d7de';
const bytes=848918;
const flush=()=>new Promise(resolve=>setImmediate(resolve));

test('approved DREAD ARENA MP3 is byte-identical in source and offline bundle',()=>{
 const source=readFileSync(path);
 assert.equal(source.length,bytes);
 assert.equal(createHash('sha256').update(source).digest('hex'),digest);
 assert.ok(existsSync('www/'+path),'offline app must contain the approved boss loop');
 const bundled=readFileSync('www/'+path);
 assert.deepEqual(bundled,source);
 const runtime=readFileSync('js/battle-sfx.mjs','utf8');
 assert.match(runtime,/new URL\('\.\.\/assets\/audio\/mushiverse-dread-arena\.mp3',import\.meta\.url\)/);
});

async function harness(id,run,{deferredFetch=false,decodeFailure=false,deferredDecode=false,decodeBytes=bytes}={}){
 const saved={window:globalThis.window,document:globalThis.document,fetch:globalThis.fetch,interval:globalThis.setInterval,clear:globalThis.clearInterval};
 const notes=[],sources=[],gains=[],fetches=[],intervals=new Map(),prefs=new Map([['mushiverse-battle-volume','0.75']]);
 let next=0,resolveFetch,resolveDecode,decodes=0,contexts=0;
 const param=()=>({values:[],targets:[],setValueAtTime(v,t){this.values.push([v,t]);},exponentialRampToValueAtTime(){},cancelScheduledValues(){},setTargetAtTime(v,t,tc){this.targets.push([v,t,tc]);}});
 const ctx={state:'running',currentTime:5,destination:{},
  createGain(){const node={gain:param(),output:null,connect(out){this.output=out;},disconnect(){this.disconnected=true;}};gains.push(node);return node;},
  createOscillator(){return {frequency:param(),connect(){},disconnect(){},start(){notes.push(this);},stop(){this.stopped=true;}};},
  createBufferSource(){const source={output:null,starts:0,stops:0,connect(out){this.output=out;},disconnect(){this.disconnected=true;},start(){this.starts++;},stop(){this.stops++;}};sources.push(source);return source;},
  decodeAudioData(input){decodes++;assert.equal(input.byteLength,bytes);
   if(decodeFailure)return Promise.reject(Error('decoder unavailable'));
   if(deferredDecode)return new Promise(resolve=>{resolveDecode=()=>resolve({duration:35.343673});});
   return Promise.resolve({duration:35.343673});
  },
  suspend(){this.state='suspended';return Promise.resolve();},resume(){this.state='running';return Promise.resolve();}
 };
 try{
  globalThis.window={localStorage:{getItem:k=>prefs.get(k)??null,setItem:(k,v)=>prefs.set(k,String(v))},AudioContext:class{constructor(){contexts++;return ctx;}}};
  globalThis.document={hidden:false};
  globalThis.fetch=(url,options={})=>{
   fetches.push({url:String(url),signal:options.signal});
   const response={ok:true,arrayBuffer:async()=>new ArrayBuffer(decodeBytes)};
   if(deferredFetch)return new Promise(resolve=>{resolveFetch=()=>resolve(response);});
   return Promise.resolve(response);
  };
  globalThis.setInterval=(fn,ms)=>{assert.equal(ms,270);const id=++next;intervals.set(id,fn);return id;};
  globalThis.clearInterval=id=>intervals.delete(id);
  const mod=await import('../js/battle-sfx.mjs?boss-'+id);
  await run({mod,ctx,notes,sources,gains,fetches,intervals,prefs,
   decodes:()=>decodes,contexts:()=>contexts,resolveFetch:()=>resolveFetch(),resolveDecode:()=>resolveDecode()});
  mod.stopBattleSfx();
 }finally{
  if(saved.window===undefined)delete globalThis.window;else globalThis.window=saved.window;
  if(saved.document===undefined)delete globalThis.document;else globalThis.document=saved.document;
  globalThis.fetch=saved.fetch;globalThis.setInterval=saved.interval;globalThis.clearInterval=saved.clear;
 }
}

test('normal battles retain the original track and do not fetch DREAD ARENA',async()=>{
 await harness('normal',async({mod,intervals,fetches,sources,notes})=>{
  mod.startBattleMusic(.75,{boss:false});await flush();
  assert.equal(intervals.size,1);assert.equal(fetches.length,0);assert.equal(sources.length,0);
  assert.deepEqual(notes.map(n=>n.frequency.values[0][0]),[330,660,82.41,118]);
 });
});

test('boss-only loop uses exact local URL, independent volume and music duck bus; transitions never overlap',async()=>{
 await harness('switch',async({mod,ctx,intervals,fetches,sources,notes,decodes,contexts})=>{
  mod.startBattleMusic(.75);assert.equal(intervals.size,1);
  mod.startBattleMusic(.75,{boss:true});
  mod.startBattleMusic(.75,{boss:true});await flush();
  assert.equal(intervals.size,0);
  assert.ok(notes.every(n=>n.stopped),'normal notes must stop before the boss begins');
  assert.equal(fetches.length,1);assert.match(fetches[0].url,/\/assets\/audio\/mushiverse-dread-arena\.mp3$/);
  assert.equal(decodes(),1);assert.equal(sources.length,1);assert.equal(contexts(),1);
  const source=sources[0];
  assert.equal(source.starts,1);assert.equal(source.loop,true);
  assert.equal(source.loopStart,0);assert.equal(source.loopEnd,35.343673);
  assert.equal(source.output.gain.values[0][0],.24);
  const bus=source.output.output;
  assert.equal(bus.output,ctx.destination);
  mod.battleWindupSfx(true);assert.ok(bus.gain.targets.some(([v])=>v===.17),'same duck bus');
  mod.startBattleMusic(.75,{boss:true});await flush();assert.equal(sources.length,1);
  mod.startBattleMusic(.75,{boss:false});assert.equal(source.stops,1);assert.ok(source.disconnected);
  assert.equal(intervals.size,1);assert.equal(fetches.length,1);assert.equal(contexts(),1);
 });
});

test('mute, close, background and resumed boss play stop old loop before starting a fresh source',async()=>{
 await harness('life',async({mod,ctx,intervals,fetches,sources,prefs})=>{
  mod.startBattleMusic(.75,{boss:true});await flush();
  mod.setBattleAudioEnabled(false);assert.equal(sources[0].stops,1);
  mod.stopBattleSfx();assert.equal(ctx.state,'suspended');
  mod.startBattleMusic(undefined,{boss:true});await flush();assert.equal(sources.length,1);
  mod.setBattleAudioEnabled(true);assert.equal(prefs.get('mushiverse-battle-mute'),'false');
  mod.startBattleMusic(undefined,{boss:true});await flush();assert.equal(sources.length,2);
  globalThis.document.hidden=true;mod.stopBattleSfx();
  assert.equal(sources[1].stops,1);assert.equal(ctx.state,'suspended');
  mod.startBattleMusic(undefined,{boss:true});await flush();assert.equal(sources.length,2);
  globalThis.document.hidden=false;mod.startBattleMusic(undefined,{boss:true});await flush();
  assert.equal(sources.length,3);assert.equal(fetches.length,3);assert.equal(intervals.size,0);
  mod.stopBattleSfx();assert.equal(sources[2].stops,1);assert.equal(ctx.state,'suspended');
 });
});

test('old boss load or decode cannot start after switching to the normal track or closing',async()=>{
 await harness('fetch-cancel',async({mod,sources,fetches,intervals,resolveFetch,decodes})=>{
  mod.startBattleMusic(.75,{boss:true});assert.equal(fetches.length,1);
  mod.startBattleMusic(.75);assert.equal(intervals.size,1);assert.equal(fetches[0].signal.aborted,true);
  resolveFetch();await flush();
  assert.equal(decodes(),0);assert.equal(sources.length,0);assert.equal(intervals.size,1);
 },{deferredFetch:true});
 await harness('decode-cancel',async({mod,sources,decodes,resolveDecode,ctx})=>{
  mod.startBattleMusic(.75,{boss:true});await flush();assert.equal(decodes(),1);
  mod.stopBattleSfx();resolveDecode();await flush();
  assert.equal(sources.length,0);assert.equal(ctx.state,'suspended');
 },{deferredDecode:true});
});

test('bad or unavailable local MP3 is a deterministic silent fallback, not another song or repeated fetch',async()=>{
 await harness('bad-decode',async({mod,fetches,intervals,sources,notes})=>{
  mod.startBattleMusic(.75,{boss:true});await flush();
  assert.equal(fetches.length,1);assert.equal(sources.length,0);assert.equal(intervals.size,0);
  for(let i=0;i<3;i++)mod.startBattleMusic(.75,{boss:true});await flush();
  assert.equal(fetches.length,1);assert.equal(notes.length,0);
  mod.battleSfx('hit-dealt');assert.equal(notes.length,2,'sound effects still work');
  mod.startBattleMusic(.75);assert.equal(intervals.size,1);
 },{decodeFailure:true});
 await harness('bad-size',async({mod,sources,decodes,intervals})=>{
  mod.startBattleMusic(.75,{boss:true});await flush();
  assert.equal(decodes(),0);assert.equal(sources.length,0);assert.equal(intervals.size,0);
 },{decodeBytes:12});
});

test('actual app uses confirmed game.boss only for combat; preparation is selection music',()=>{
 const entry=readFileSync('js/battle-v1-preview.mjs','utf8');
 const starts=entry.match(/startBattleMusic\([^\n;]*?\)/g)||[];
 assert.equal(starts.length,5);
 assert.equal(starts.filter(call=>call==='startBattleMusic(undefined,{selection:true})').length,2);
 assert.equal(starts.filter(call=>call==='startBattleMusic(undefined,{boss:game.boss===true})').length,3);
 assert.match(entry,/if\(!game\|\|phase==='ready'\)startBattleMusic\(undefined,\{selection:true\}\)/);
 assert.match(entry,/phase==='ready'[^\n]+startBattleMusic\(undefined,\{boss:game\.boss===true\}\)[^\n]+enter\('battle'/);
 assert.match(entry,/boss=storyStage\?\.boss===true/);
 assert.match(entry,/boss=next\.boss/);
});
