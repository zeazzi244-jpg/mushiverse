import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';

const source=readFileSync('www/js/screen-ambience.js','utf8');
const html=readFileSync('www/index.html','utf8');
const key='mushiverse-screen-ambience';
function harness({on,defer=false,native=false,autoplay,media=false,mediaError=false,screen='profile'}={}) {
  const listeners=new Map(), lifecycle=new Map(), watchers=[], buffers=[], sources=[], requests=[];
  const decoded={duration:53.333333,kind:"iron-vault"};
  const store=new Map(on===undefined?[]:[[key,String(on)]]);
  let created=0, resolve, resumed=0, kids=false;
  const levels=[];
  const document={
    readyState:'complete', documentElement:{lang:'ja'}, hidden:false,
    body:{dataset:{screen},classList:{contains:name=>name==='mv128Kids'&&kids}},
    head:{append(){}}, addEventListener:(name,fn)=>listeners.set(name,[...(listeners.get(name)||[]),fn]),
    getElementById:id=>sections[id],
    createElement(){return {setAttribute(k,v){this[k]=v},addEventListener(_name,fn){this.tap=fn}}}
  };
  const node=()=>({connect(){},disconnect(){}});
  const sections=Object.fromEntries(['gacha','post','map','mvMembershipStatus'].map(id=>[id,{
    querySelector(){return null},prepend(button){this.button=button}
  }]));
  class Context {
    constructor(){created++;this.state=defer?'suspended':'running';this.currentTime=4;}
    decodeAudioData(){return Promise.resolve(decoded);}
    resume(){resumed++;return new Promise(r=>{resolve=()=>{this.state='running';r()}});}
    createBuffer(channels,length,rate){const uncompressed=Array.from({length:channels},()=>new Float32Array(length));const buffer={channels,length,rate,samples:uncompressed[0],getChannelData:index=>uncompressed[index]};buffers.push(buffer);return buffer;}
    createBufferSource(){const source={...node(),starts:0,stops:[],start(){this.starts++},stop(at){this.stops.push(at)}};sources.push(source);return source;}
    createGain(){return {...node(),gain:{setValueAtTime(v){levels.push(v)},linearRampToValueAtTime(v){levels.push(v)},cancelScheduledValues(){},setTargetAtTime(v){levels.push(v)}}};}
  }
  runInNewContext(source,{window:{AudioContext:Context,...(media?{fetch:(url,opts)=>{requests.push({url,opts});return Promise.resolve({ok:!mediaError,arrayBuffer:()=>Promise.resolve(new ArrayBuffer(1281546))});}}:{}),Capacitor:{isNativePlatform:()=>native},navigator:{getAutoplayPolicy:()=>autoplay},addEventListener:(name,fn)=>lifecycle.set(name,fn)},
    document,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
    MutationObserver:class{constructor(fn){watchers.push(fn)} observe(){}}});
  return {document,buffers,sources,store,sections,lifecycle,levels,requests,decoded,
    kids(value){kids=value;watchers.forEach(fn=>fn());},
    created:()=>created,resumed:()=>resumed,unlock:()=>resolve(),
    send:(event,attrs)=>(listeners.get(event)||[]).forEach(fn=>fn(attrs)),go(screen){document.body.dataset.screen=screen;watchers.forEach(fn=>fn());}};
}

test('app uses one existing shared soundtrack across non-gacha screens without restarting it',()=>{
  assert.equal(html.split('<script src="js/screen-ambience.js"></script>').length,2);
  const app=harness({on:false});
  app.send('click',{isTrusted:true});
  assert.equal(app.created(),0);
  assert.equal(app.sections.gacha.button['aria-pressed'],'false');
  app.sections.gacha.button.tap({isTrusted:true});
  assert.equal(app.store.get(key),'true');
  assert.ok(Object.values(app.sections).every(s=>s.button['aria-pressed']==='true'));
  for(const screen of ['post','map','collection','shop','profile','home']) app.go(screen);
  assert.equal(app.created(),1);
  assert.equal(app.buffers.length,1);
  assert.equal(app.sources.length,1);
  assert.equal(app.sources[0].starts,1);
  assert.equal(app.sources[0].loop,true);
  assert.deepEqual(app.sources[0].stops,[]);
});

test('gacha effects mute the music without restarting it; backgrounding and mute stop it',()=>{
  const app=harness({on:true});
  app.send('click',{isTrusted:true});
  app.send('mushiverse:gacha-audio-start');
  assert.equal(app.levels.at(-1),0);
  assert.deepEqual(app.sources[0].stops,[]);
  app.send('mushiverse:gacha-audio-close');
  assert.ok(app.levels.at(-1)>0);
  assert.equal(app.sources.length,1);
  app.send('mushiverse:gacha-audio-start');
  app.go('map');
  assert.ok(app.levels.at(-1)>0);
  app.document.hidden=true; app.send('visibilitychange');
  assert.equal(app.sources[0].stops.length,1);
  app.document.hidden=false; app.send('visibilitychange');
  assert.equal(app.sources.length,2);
  app.lifecycle.get('pagehide')(); assert.ok(app.sources[1].stops.length);
  app.go('collection'); assert.equal(app.sources.length,2);
  app.lifecycle.get('pageshow')(); assert.equal(app.sources.length,3);
  app.sections.map.button.tap({isTrusted:true});
  assert.ok(app.sources[2].stops.length);
  app.go('gacha'); assert.equal(app.sources.length,3);
  assert.equal(app.buffers.length,1);
});

test('kids display keeps home/card music but suppresses disabled map/post routes',()=>{
  const app=harness({on:true});
  app.go('map');app.kids(true);app.send('click',{isTrusted:true});assert.equal(app.created(),0);
  app.go('profile');app.send('click',{isTrusted:true});assert.equal(app.sources.length,1);
  app.go('collection');assert.equal(app.sources.length,1);
  app.go('post');assert.equal(app.sources[0].stops.length,1);
  app.kids(false);assert.equal(app.sources.length,2);
});

test('untrusted or delayed gesture resumes never play while hidden or duplicate a loop',async()=>{
  const app=harness({on:true,defer:true});
  app.send('click',{isTrusted:false}); assert.equal(app.created(),0);
  app.send('click',{isTrusted:true}); app.send('click',{isTrusted:true});
  assert.equal(app.resumed(),2,'one additional trusted retry while pending');
  app.go('map');
  app.document.hidden=true; app.send('visibilitychange');
  app.unlock(); await new Promise(setImmediate);
  assert.equal(app.sources.length,0);
  app.document.hidden=false; app.send('visibilitychange');
  assert.equal(app.sources.length,1);
  app.send('click',{isTrusted:true});
  assert.equal(app.sources.length,1);
});

test('one lightweight stereo music loop has clean joins and bounded samples',()=>{
  const app=harness({on:true});
  app.send('click',{isTrusted:true});
  assert.equal(app.buffers.length,1);
  const [buffer]=app.buffers;
  assert.equal(buffer.channels,2);
  assert.ok(buffer.length/buffer.rate>17 && buffer.length/buffer.rate<18);
  const left=buffer.getChannelData(0),right=buffer.getChannelData(1);
  assert.ok(left.byteLength+right.byteLength<2*1024*1024);
  assert.ok(left.some((sample,i)=>Math.abs(sample-right[i])>.005));
  for(const samples of [left,right]){
    assert.ok(Math.abs(samples[0]-samples.at(-1))<.014, 'no pop at the loop seam');
    assert.ok(samples.every((v,i)=>!i || Math.abs(v-samples[i-1])<.15), 'no abrupt discontinuities');
    assert.ok(samples.every(v=>Number.isFinite(v)&&Math.abs(v)<.55));
    assert.ok(Math.sqrt(samples.reduce((total,v)=>total+v*v,0)/samples.length)>.027);
    // The busiest section should still be a mix of tones, not broadband hiss.
    const curvatureRms=Math.sqrt(samples.reduce((total,v,i)=>i<2?total:
      total+(v-2*samples[i-1]+samples[i-2])**2,0)/samples.length);
    assert.ok(curvatureRms<.01);
  }
});

test('new installations play at launch when platform policy permits, retaining explicit mute',()=>{
  for(const policy of [{native:true},{autoplay:'allowed'}]){
    const app=harness(policy);
    assert.equal(app.sections.gacha.button['aria-pressed'],'true');
    assert.equal(app.sources.length,1);
    const muted=harness({...policy,on:false});
    muted.send('click',{isTrusted:true});
    assert.equal(muted.created(),0);
    assert.equal(muted.sections.map.button['aria-pressed'],'false');
  }
});

test('autoplay-restricted first launch waits for a trusted tap without a pending resume',async()=>{
  const web=harness({autoplay:'disallowed'});
  assert.equal(web.created(),0);
  web.send('click',{isTrusted:true});
  assert.equal(web.sources.length,1);
  const ios=harness({native:true,defer:true});
  assert.equal(ios.sources.length,0);
  assert.equal(ios.resumed(),0);
  ios.send('click',{isTrusted:true});
  ios.unlock(); await new Promise(setImmediate);
  assert.equal(ios.sources.length,1);
});


test('approved bundled IRON VAULT is gacha-only, replaces shared music without overlap, and ducks through reveal',async()=>{
 const asset=readFileSync('www/assets/audio/mushiverse-iron-vault.mp3');
 assert.equal(asset.length,1281546);
 assert.equal(createHash('sha256').update(asset).digest('hex'),'4c3742333df169e12d7702d20ef1d71e3367f66fb8d073ccb5a70928fdb555a9');
 const app=harness({on:true,media:true});
 app.go('collection');app.send('click',{isTrusted:true});
 assert.equal(app.requests.length,0);
 assert.equal(app.sources.length,1);
 app.go('gacha');
 await new Promise(setImmediate);
 assert.equal(app.requests.length,1);
 assert.equal(app.requests[0].url,'assets/audio/mushiverse-iron-vault.mp3');
 assert.equal(app.sources.length,2);
 assert.equal(app.sources[0].stops.length,1);
 assert.equal(app.sources[1].buffer,app.decoded);
 assert.equal(app.sources[1].loop,true);
 assert.equal(app.levels.at(-1),.92*.35);
 app.send('mushiverse:gacha-audio-start');
 assert.equal(app.levels.at(-1),0);
 assert.equal(app.sources.length,2);
 app.send('mushiverse:gacha-audio-close');
 assert.equal(app.levels.at(-1),.92*.35);
 app.go('profile');
 assert.equal(app.sources[1].stops.length,1);
 assert.equal(app.sources[2].buffer,app.buffers[0]);
 app.go('gacha');
 assert.equal(app.requests.length,1);
 assert.equal(app.sources[2].stops.length,1);
 assert.equal(app.sources[3].buffer,app.decoded);
 app.document.hidden=true;app.send('visibilitychange');
 assert.equal(app.sources[3].stops.length,1);
 app.document.hidden=false;app.send('visibilitychange');
 assert.equal(app.sources[4].buffer,app.decoded);
 app.sections.gacha.button.tap({isTrusted:true});
 assert.equal(app.sources[4].stops.length,1);
});

test('failed local gacha audio never substitutes a shared soundtrack and retries only on reentry or later gesture',async()=>{
 const app=harness({on:true,media:true,mediaError:true,screen:'gacha'});
 app.send('click',{isTrusted:true});await new Promise(setImmediate);
 assert.equal(app.requests.length,1);assert.equal(app.sources.length,0);
 app.send('click',{isTrusted:true});await new Promise(setImmediate);assert.equal(app.requests.length,1);
 app.go('profile');assert.equal(app.sources.length,1);assert.equal(app.sources[0].buffer,app.buffers[0]);
 app.go('gacha');await new Promise(setImmediate);assert.equal(app.requests.length,2);assert.equal(app.sources[0].stops.length,1);assert.equal(app.sources.length,1);
});

test('there is exactly one IRON VAULT playback owner; the old approved file stays archived',()=>{
 assert.ok(source.includes("assets/audio/mushiverse-iron-vault.mp3"));
 assert.ok(!source.includes("assets/audio/gacha-bubble-pop.mp3"));
 assert.ok(!source.includes("assets/audio/mushiverse-golden-moment.mp3"));
 const archived=readFileSync('assets/audio/mushiverse-golden-moment.mp3');
 assert.equal(archived.length,1153610);
 assert.equal(createHash('sha256').update(archived).digest('hex'),'3d402f27a05568fa5abc22ee2bdf88cdfef3dd0938378b7400fe45e7bdb6e7b7');
 const old=readFileSync("assets/audio/gacha-bubble-pop.mp3");
 assert.equal(createHash("sha256").update(old).digest("hex"),"26f4149188efcdc3ad8ef59853f60f3babe9154994573835cad96f3f84470105");
 const effects=readFileSync('www/js/forest-gacha-audio.js','utf8');
 assert.ok(!effects.includes("assets/audio/mushiverse-iron-vault.mp3"));
});

test('battle overlay ducks the app-wide soundtrack without restarting it and restores on close',()=>{
 const app=harness({on:true});app.send('click',{isTrusted:true});assert.equal(app.sources.length,1);
 app.send('mushiverse:battle-audio-open');assert.equal(app.levels.at(-1),0);
 app.go('collection');assert.equal(app.levels.at(-1),0);assert.deepEqual(app.sources[0].stops,[]);
 app.send('mushiverse:battle-audio-close');assert.ok(app.levels.at(-1)>0);assert.equal(app.sources.length,1);
 const battle=readFileSync('www/js/battle-v1-preview.mjs','utf8');assert.match(battle,/mushiverse:battle-audio-open/);assert.match(battle,/mushiverse:battle-audio-close/);
});

test('gacha mute and volume update IRON VAULT only, ordinary screens retain their prior mix',async()=>{
 const app=harness({on:true,media:true,screen:'gacha'});
 app.send('click',{isTrusted:true});await new Promise(setImmediate);
 const loop=app.sources.at(-1);
 assert.equal(loop.buffer,app.decoded);assert.equal(app.levels.at(-1),.92*.35);
 app.store.set('mushiverse-gacha-volume','0.6');
 app.send('input',{isTrusted:true,target:{matches:()=>true}});
 assert.equal(app.levels.at(-1),.92*.6);assert.equal(app.sources.at(-1),loop);
 app.store.set('mushiverse-gacha-mute','true');
 app.send('change',{isTrusted:true,target:{matches:()=>true}});
 assert.equal(loop.stops.length,1);
 app.go('profile');assert.equal(app.sources.at(-1).buffer,app.buffers[0]);assert.equal(app.levels.at(-1),.28);
 app.go('gacha');assert.equal(app.sources.at(-1).stops.length,1,'muted gacha remains silent');
 app.store.set('mushiverse-gacha-mute','false');
 app.send('click',{isTrusted:true,target:{closest:selector=>selector==='#mv100AudioToggle'}});
 assert.equal(app.sources.at(-1).buffer,app.decoded);assert.equal(app.levels.at(-1),.92*.6);
});
