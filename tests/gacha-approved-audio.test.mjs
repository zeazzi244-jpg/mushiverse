import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';

const source=readFileSync('www/js/forest-gacha-audio.js','utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const confirmEvent='mushiverse:gacha-confirmed-high-rarity';
const revealEvent='mushiverse:rarity-reveal';
const assets=[
 ['assets/audio/mushiverse-iron-vault.mp3',1281546,'4c3742333df169e12d7702d20ef1d71e3367f66fb8d073ccb5a70928fdb555a9'],
 ['assets/audio/mushiverse-golden-moment.mp3',1153610,'3d402f27a05568fa5abc22ee2bdf88cdfef3dd0938378b7400fe45e7bdb6e7b7'],
 ['assets/audio/mushiverse-gold-confirm.mp3',43301,'7f6127a508cddf57dbcea5092c1b4d9f01983fc7fc32f01c1dca7fad245dd97f']
];

test('current and archived approved local gacha audio assets ship byte-identical',()=>{
 for(const [path,size,digest] of assets){
  const file=readFileSync(path),bundled=readFileSync('www/'+path);
  assert.equal(file.length,size);
  assert.equal(createHash('sha256').update(file).digest('hex'),digest);
  assert.deepEqual(file,bundled);
 }
});

function harness({deferred=false,badSize=false,nativeState='running'}={}){
 const listeners=new Map(),windowEvents=new Map(),observers=[],sources=[],oscillators=[],requests=[],prefs=new Map();
 const decoded={duration:1.776327,kind:'approved-confirm'};
 let resolveFetch,ctx;
 const document={hidden:false,body:{dataset:{screen:'gacha'}},
    addEventListener:(key,fn)=>listeners.set(key,fn)};
 const node=()=>({connect(output){this.output=output;},disconnect(){this.disconnected=true;}});
 const param=()=>({values:[],setValueAtTime(v,t){this.values.push([v,t]);},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
 class Context {
  constructor(){ctx=this;this.state=nativeState;this.currentTime=4;this.sampleRate=44100;this.destination={};}
  createGain(){return {...node(),gain:param()};}
  createBuffer(){return {getChannelData:()=>new Float32Array(10143)};}
  createBufferSource(){const src={...node(),starts:0,stops:[],start(){this.starts++},stop(t){this.stops.push(t)}};sources.push(src);return src;}
  createOscillator(){const osc={...node(),frequency:param(),starts:0,stops:[],start(){this.starts++},stop(t){this.stops.push(t)}};oscillators.push(osc);return osc;}
  createBiquadFilter(){return {...node(),frequency:{value:0},Q:{value:0}};}
  decodeAudioData(bytes){assert.equal(bytes.byteLength,43301);return Promise.resolve(decoded);}
  resume(){this.state='running';return Promise.resolve();}
  close(){this.state='closed';return Promise.resolve();}
 }
 const window={AudioContext:Context,addEventListener:(key,fn)=>windowEvents.set(key,fn),
  fetch:(url,opts)=>{requests.push({url,opts});const response={ok:true,arrayBuffer:()=>Promise.resolve(new ArrayBuffer(badSize?8:43301))};
   return deferred?new Promise(resolve=>{resolveFetch=()=>resolve(response);}):Promise.resolve(response);}
 };
 runInNewContext(source,{document,window,localStorage:{getItem:k=>prefs.get(k)??null},console,
   MutationObserver:class{constructor(fn){observers.push(fn)}observe(){}}});
 return {ctx:()=>ctx,document,windowEvents,prefs,sources,oscillators,requests,
   send:(event,detail)=>listeners.get(event)?.({detail}),
   confirm:(rarity,count=1)=>listeners.get(confirmEvent)({detail:{rarity,count}}),
   reveal:(rarity,confirmedEffect=false,skipped=false)=>listeners.get(revealEvent)({detail:{rarity,count:1,confirmedEffect,skipped}}),
   start:()=>listeners.get('mushiverse:gacha-audio-start')(),
   go:value=>{document.body.dataset.screen=value;observers.forEach(fn=>fn());},
   changeVolume:value=>{prefs.set('mushiverse-gacha-volume',String(value));listeners.get('input')({type:'input',target:{matches:()=>true}});},
   setMute:value=>{prefs.set('mushiverse-gacha-mute',String(value));listeners.get('change')({type:'change',target:{matches:()=>true}});},
   confirmations:()=>sources.filter(s=>s.buffer===decoded&&s.starts===1),
   finishFetch:()=>resolveFetch()
 };
}

test('staged anticipation and lower rarity never trigger GOLD CONFIRM; confirmed SSR once replaces overlapping fanfare',async()=>{
 const a=harness();
 a.confirm('SSR');await flush();assert.equal(a.confirmations().length,0,'no open draw');
 a.start();await flush();
 assert.equal(a.requests.length,1);assert.equal(a.requests[0].url,'assets/audio/mushiverse-gold-confirm.mp3');
 a.send('mushiverse:gacha-audio-prelude');a.send('mushiverse:gacha-audio-phase',2);
 a.confirm('SR');a.confirm('SSR',0);await flush();
 assert.equal(a.confirmations().length,0);
 a.confirm('SSR',10);a.confirm('SSR',10);await flush();
 const [sting]=a.confirmations();
 assert.equal(a.confirmations().length,1);assert.equal(sting.loop,false);
 assert.equal(sting.output.gain.values[0][0],.35*1.25);
 const before=a.oscillators.length;
 a.send('mushiverse:gacha-audio-phase',2);a.reveal('SSR',true,false);a.reveal('SSR',true,false);
 assert.equal(a.oscillators.length,before,'duplicate high fanfare suppressed');
 assert.equal(sting.stops.length,0,'actual result keeps the confirmed sting audible');
 a.send('mushiverse:gacha-audio-close');assert.equal(sting.stops.length,1);assert.equal(sting.disconnected,true);
});

test('LR confirmation is once per real draw; skip, new draw and ordinary route cancel the active sting',async()=>{
 const a=harness();
 a.start();a.confirm('LR');await flush();
 assert.equal(a.confirmations().length,1);
 let sting=a.confirmations()[0];
 a.reveal('LR',true,true);assert.equal(sting.stops.length,1);
 a.start();a.confirm('LR');await flush();
 assert.equal(a.confirmations().length,2);assert.equal(a.requests.length,1,'one local decode reused');
 sting=a.confirmations()[1];a.start();assert.equal(sting.stops.length,1,'new draw silences previous sting');
 a.confirm('SSR');await flush();assert.equal(a.confirmations().length,3);
 sting=a.confirmations()[2];a.go('collection');assert.equal(sting.stops.length,1);
 a.confirm('SSR');await flush();assert.equal(a.confirmations().length,3);
});

test('skip before confirmation, mute, hidden and owner changes invalidate pending load and prevent false replay',async()=>{
 for(const cancel of [
  a=>a.reveal('SSR',false,true),
  a=>a.setMute(true),
  a=>{a.document.hidden=true;a.send('visibilitychange');},
  a=>a.send('mushiverse:profile-account'),
  a=>a.send('mushiverse:battle-audio-open'),
  a=>a.send('mushiverse:gacha-audio-close'),
  a=>a.windowEvents.get('pagehide')()
 ]){
  const a=harness({deferred:true});
  a.start();a.confirm('SSR');cancel(a);
  a.finishFetch();await flush();
  assert.equal(a.confirmations().length,0);
 }
 const a=harness();a.start();a.reveal('SSR',false,true);a.confirm('SSR');await flush();
 assert.equal(a.confirmations().length,0,'confirmed event after result/skip not allowed');
});

test('ongoing confirmation respects volume and mute without re-triggering after unmute',async()=>{
 const a=harness({nativeState:'suspended'});
 a.start();a.confirm('SSR');await flush();
 let [sting]=a.confirmations();assert.equal(a.confirmations().length,1);
 a.changeVolume(.6);assert.equal(sting.output.gain.values.at(-1)[0],.75);
 a.setMute(true);assert.equal(sting.stops.length,1);
 a.setMute(false);a.confirm('SSR');await flush();assert.equal(a.confirmations().length,1);
});

test('bad local asset never substitutes a high confirmation sound; existing ordinary reveal effects remain',async()=>{
 const a=harness({badSize:true});
 a.start();a.confirm('SSR');await flush();a.reveal('SSR',true,false);
 assert.equal(a.confirmations().length,0);
 assert.equal(a.oscillators.length,0,'no invented replacement high fanfare when confirmed effect was requested');
 a.start();a.reveal('SR',false,false);
 assert.ok(a.oscillators.length>0,'ordinary reveal remains audible');
 assert.equal(a.confirmations().length,0);assert.equal(a.requests.length,2,'only the next actual draw retries a failed local confirmation load');
});

test('a battle overlay cancels an active gacha confirmation before route attributes change',async()=>{
 const a=harness();a.start();a.confirm('SSR');await flush();
 const sting=a.confirmations()[0];assert.ok(sting);
 assert.equal(a.document.body.dataset.screen,'gacha');
 a.send('mushiverse:battle-audio-open');assert.equal(sting.stops.length,1);
 a.confirm('SSR');await flush();assert.equal(a.confirmations().length,1);
});

test('manual shell and card sounds begin after the actual index and never duplicate or outlive cancellation',async()=>{
 const a=harness();a.start();await flush();
 const open={index:1,count:10};
 a.send('mushiverse:gacha-capsule-open',open);
 const size=a.oscillators.length;assert.ok(size>0);
 a.send('mushiverse:gacha-capsule-open',open);assert.equal(a.oscillators.length,size);
 a.send('mushiverse:gacha-capsule-card',{...open,rarity:'SSR'});
 const next=a.oscillators.length;assert.ok(next>size);
 a.send('mushiverse:gacha-capsule-card',{...open,rarity:'SSR'});assert.equal(a.oscillators.length,next);
 a.send('mushiverse:gacha-audio-close');a.send('mushiverse:gacha-capsule-open',{index:2,count:10});
 assert.equal(a.oscillators.length,next);
 a.start();a.send('mushiverse:gacha-capsule-open',open);assert.ok(a.oscillators.length>next);
});

test('global BGM mute never silences the separate gacha effects master',async()=>{
 const a=harness();
 a.prefs.set('mushiverse-global-bgm-enabled-v1','false');a.prefs.set('mushiverse-screen-ambience','false');
 a.start();a.confirm('SSR');await flush();const [sting]=a.confirmations();assert.ok(sting);
 a.prefs.set('mushiverse-global-sfx-enabled-v1','false');a.send('mushiverse:global-sound-settings');
 assert.equal(sting.stops.length,1);a.start();a.confirm('SSR');await flush();
 assert.equal(a.confirmations().length,1);
});
