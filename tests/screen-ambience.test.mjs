import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';

const source=readFileSync('www/js/screen-ambience.js','utf8');
const html=readFileSync('www/index.html','utf8');
const key='mushiverse-screen-ambience';
function harness({on,defer=false,native=false,autoplay,media=false,mediaError=false,screen='profile',nativeScreen=null,noWeb=false}={}) {
  const listeners=new Map(), lifecycle=new Map(), watchers=[], buffers=[], sources=[], requests=[];
  const decoded={duration:82.285708,kind:"fusion-v4"};
  const cardDecoded={duration:57.6,kind:"shadow-archive"};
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
    decodeAudioData(bytes){return Promise.resolve(bytes.byteLength===1383746?cardDecoded:decoded);}
    resume(){resumed++;return new Promise(r=>{resolve=()=>{this.state='running';r()}});}
    createBuffer(channels,length,rate){const uncompressed=Array.from({length:channels},()=>new Float32Array(length));const buffer={channels,length,rate,samples:uncompressed[0],getChannelData:index=>uncompressed[index]};buffers.push(buffer);return buffer;}
    createBufferSource(){const source={...node(),starts:0,stops:[],start(at){this.starts++;this.startAt=at;},stop(at){this.stops.push(at)}};sources.push(source);return source;}
    createGain(){return {...node(),gain:{setValueAtTime(v){levels.push(v)},linearRampToValueAtTime(v){levels.push(v)},cancelScheduledValues(){},setTargetAtTime(v){levels.push(v)}}};}
  }
  runInNewContext(source,{window:{...(noWeb?{}:{AudioContext:Context}),...(media?{fetch:(url,opts)=>{requests.push({url,opts});return Promise.resolve({ok:!mediaError,arrayBuffer:()=>Promise.resolve(new ArrayBuffer(url.includes('shadow-archive')?1383746:1317932))});}}:{}),Capacitor:{isNativePlatform:()=>native,getPlatform:()=>native?'ios':'web',...(nativeScreen?{isPluginAvailable:name=>name==='MushiverseScreenMusic',Plugins:{MushiverseScreenMusic:nativeScreen}}:{})},navigator:{getAutoplayPolicy:()=>autoplay},addEventListener:(name,fn)=>lifecycle.set(name,fn)},
    document,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
    MutationObserver:class{constructor(fn){watchers.push(fn)} observe(){}}});
  return {document,buffers,sources,store,sections,lifecycle,levels,requests,decoded,cardDecoded,
    kids(value){kids=value;watchers.forEach(fn=>fn());},
    created:()=>created,resumed:()=>resumed,unlock:()=>resolve(),
    send:(event,attrs)=>(listeners.get(event)||[]).forEach(fn=>fn(attrs)),go(screen){document.body.dataset.screen=screen;watchers.forEach(fn=>fn());}};
}

test('app uses one existing shared soundtrack across home and non-dedicated screens without restarting it',()=>{
  assert.equal(html.split('<script src="js/screen-ambience.js"></script>').length,2);
  const app=harness({on:false});
  app.send('click',{isTrusted:true});
  assert.equal(app.created(),0);
  assert.equal(app.sections.gacha.button['aria-pressed'],'false');
  app.sections.gacha.button.tap({isTrusted:true});
  assert.equal(app.store.get(key),'true');
  assert.ok(Object.values(app.sections).every(s=>s.button['aria-pressed']==='true'));
  for(const screen of ['post','map','shop','profile','home']) app.go(screen);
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
  app.go('profile'); assert.equal(app.sources.length,2);
  app.lifecycle.get('pageshow')(); assert.equal(app.sources.length,3);
  app.sections.map.button.tap({isTrusted:true});
  assert.ok(app.sources[2].stops.length);
  app.go('gacha'); assert.equal(app.sources.length,3);
  assert.equal(app.buffers.length,1);
});

test('kids display keeps separate home/card music but suppresses disabled map/post routes',async()=>{
  const app=harness({on:true,media:true});
  app.go('map');app.kids(true);app.send('click',{isTrusted:true});assert.equal(app.created(),0);
  app.go('profile');app.send('click',{isTrusted:true});assert.equal(app.sources.length,1);
  app.go('collection');await new Promise(setImmediate);
  assert.equal(app.sources.length,2);assert.equal(app.sources[0].stops.length,1);assert.equal(app.sources[1].buffer,app.cardDecoded);
  app.go('post');assert.equal(app.sources[1].stops.length,1);
  app.kids(false);assert.equal(app.sources.length,3);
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


test('approved Guitar × EDM Fusion V4 is gacha-only, replaces shared music without overlap, and ducks through reveal',async()=>{
 const asset=readFileSync('www/assets/audio/mushiverse-gacha-guitar-edm-fusion-v4.mp3');
 assert.equal(asset.length,1317932);
 assert.equal(createHash('sha256').update(asset).digest('hex'),'5cc9908867a9e6aa2d1dc749aded824a1fe5857c70cf036dcc6685fe673e6ae1');
 assert.deepEqual(asset,readFileSync('assets/audio/mushiverse-gacha-guitar-edm-fusion-v4.mp3'));
 const app=harness({on:true,media:true});
 app.go('profile');app.send('click',{isTrusted:true});
 assert.equal(app.requests.length,0);
 assert.equal(app.sources.length,1);
 app.go('gacha');
 await new Promise(setImmediate);
 assert.equal(app.requests.length,1);
 assert.equal(app.requests[0].url,'assets/audio/mushiverse-gacha-guitar-edm-fusion-v4.mp3');
 assert.equal(app.sources.length,2);
 assert.equal(app.sources[0].stops.length,1);
 assert.equal(app.sources[1].buffer,app.decoded);
 assert.equal(app.sources[1].loop,true);
 assert.equal(app.levels.at(-1),.92*.55);
 app.send('mushiverse:gacha-audio-start');
 assert.equal(app.levels.at(-1),.92*.55*.44,'BGM continues below effects');
 assert.equal(app.sources.length,2);
 app.send('mushiverse:gacha-audio-close');
 assert.equal(app.levels.at(-1),.92*.55);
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

test('one approved Fusion V4 playback owner; other approved gacha sources stay archived',()=>{
 assert.ok(source.includes("assets/audio/mushiverse-gacha-guitar-edm-fusion-v4.mp3"));
 assert.ok(!source.includes("assets/audio/mushiverse-iron-vault.mp3"));
 const iron=readFileSync('assets/audio/mushiverse-iron-vault.mp3');
 assert.equal(iron.length,1281546);
 assert.equal(createHash('sha256').update(iron).digest('hex'),'4c3742333df169e12d7702d20ef1d71e3367f66fb8d073ccb5a70928fdb555a9');
 assert.ok(!source.includes("assets/audio/gacha-bubble-pop.mp3"));
 assert.ok(!source.includes("assets/audio/mushiverse-golden-moment.mp3"));
 const archived=readFileSync('assets/audio/mushiverse-golden-moment.mp3');
 assert.equal(archived.length,1153610);
 assert.equal(createHash('sha256').update(archived).digest('hex'),'3d402f27a05568fa5abc22ee2bdf88cdfef3dd0938378b7400fe45e7bdb6e7b7');
 const old=readFileSync("assets/audio/gacha-bubble-pop.mp3");
 assert.equal(createHash("sha256").update(old).digest("hex"),"26f4149188efcdc3ad8ef59853f60f3babe9154994573835cad96f3f84470105");
 const effects=readFileSync('www/js/forest-gacha-audio.js','utf8');
 assert.ok(!effects.includes("assets/audio/mushiverse-iron-vault.mp3"));
 assert.ok(!effects.includes("assets/audio/mushiverse-gacha-guitar-edm-fusion-v4.mp3"));
});

test('battle overlay ducks the app-wide soundtrack without restarting it and restores on close',()=>{
 const app=harness({on:true});app.send('click',{isTrusted:true});assert.equal(app.sources.length,1);
 app.send('mushiverse:battle-audio-open');assert.equal(app.levels.at(-1),0);
 app.go('map');assert.equal(app.levels.at(-1),0);assert.deepEqual(app.sources[0].stops,[]);
 app.send('mushiverse:battle-audio-close');assert.ok(app.levels.at(-1)>0);assert.equal(app.sources.length,1);
 const battle=readFileSync('www/js/battle-v1-preview.mjs','utf8');assert.match(battle,/mushiverse:battle-audio-open/);assert.match(battle,/mushiverse:battle-audio-close/);
});

test('gacha mute and volume update Fusion V4 only, ordinary screens retain their prior mix',async()=>{
 const app=harness({on:true,media:true,screen:'gacha'});
 app.send('click',{isTrusted:true});await new Promise(setImmediate);
 const loop=app.sources.at(-1);
 assert.equal(loop.buffer,app.decoded);assert.equal(app.levels.at(-1),.92*.55);
 app.store.set('mushiverse-gacha-bgm-volume','0.6');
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

test('approved SHADOW ARCHIVE is byte-identical and collection-only, with separate cached loops',async()=>{
 const path='assets/audio/mushiverse-shadow-archive.mp3';
 const raw=readFileSync(path),bundled=readFileSync('www/'+path);
 assert.equal(raw.length,1383746);assert.deepEqual(raw,bundled);
 assert.equal(createHash('sha256').update(raw).digest('hex'),'d13fd068167d881c25d8c6a0b7be6ef2c269f8bf90fc6736e000662f39a468bd');
 const app=harness({on:true,media:true,screen:'collection'});
 app.send('click',{isTrusted:false});assert.equal(app.created(),0);
 app.send('click',{isTrusted:true});await new Promise(setImmediate);
 assert.equal(app.requests.length,1);assert.equal(app.requests[0].url,path);assert.equal(app.sources.length,1);
 const initial=app.sources[0];assert.equal(initial.buffer,app.cardDecoded);assert.equal(initial.loop,true);assert.equal(app.levels.at(-1),.52);
 app.send('click',{isTrusted:true});assert.equal(app.sources.length,1);
 app.store.set('mushiverse-gacha-mute','true');app.send('input',{isTrusted:true,target:{matches:()=>true}});assert.equal(initial.stops.length,0);
 app.go('profile');assert.equal(initial.stops.length,1);const home=app.sources.at(-1);assert.equal(home.buffer,app.buffers[0]);
 app.go('collection');assert.equal(home.stops.length,1);assert.equal(app.sources.at(-1).buffer,app.cardDecoded);assert.equal(app.requests.length,1);
 const beforeBattle=app.sources.at(-1);app.send('mushiverse:battle-audio-open');assert.equal(beforeBattle.stops.length,1);
 const count=app.sources.length;
 app.send('click',{isTrusted:true});assert.equal(app.sources.length,count);
 app.send('mushiverse:battle-audio-close');assert.equal(app.sources.length,count+1);assert.equal(app.sources.at(-1).buffer,app.cardDecoded);
 app.document.hidden=true;app.send('visibilitychange');assert.equal(app.sources.at(-1).stops.length,1);
 app.document.hidden=false;app.send('visibilitychange');assert.equal(app.sources.at(-1).buffer,app.cardDecoded);
 app.sections.gacha.button.tap({isTrusted:true});assert.equal(app.sources.at(-1).stops.length,1);
 app.go('profile');assert.equal(app.sources.at(-1).buffer,app.cardDecoded,'master mute stops all');
 app.sections.gacha.button.tap({isTrusted:true});assert.equal(app.sources.at(-1).buffer,home.buffer);
 app.store.set('mushiverse-gacha-mute','false');app.go('gacha');await new Promise(setImmediate);
 assert.equal(app.requests.at(-1).url,'assets/audio/mushiverse-gacha-guitar-edm-fusion-v4.mp3');assert.equal(app.sources.at(-1).buffer,app.decoded);
 assert.equal(app.requests.filter(x=>x.url===path).length,1);
});

test('late or unavailable card decode never substitutes home/gacha music or replays after leaving',async()=>{
 const failed=harness({on:true,media:true,mediaError:true,screen:'collection'});
 failed.send('click',{isTrusted:true});await new Promise(setImmediate);assert.equal(failed.requests.length,1);assert.equal(failed.sources.length,0);
 failed.go('profile');assert.equal(failed.sources.length,1);
 failed.go('collection');await new Promise(setImmediate);assert.equal(failed.requests.length,2);assert.equal(failed.sources[0].stops.length,1);assert.equal(failed.sources.length,1);
 const app=harness({on:true,media:true,screen:'collection'});
 app.send('click',{isTrusted:true});app.go('profile');await new Promise(setImmediate);
 assert.equal(app.sources.length,1);assert.equal(app.sources[0].buffer,app.buffers[0],'late successful card decode must not change the home route');
 app.go('collection');assert.equal(app.sources.at(-1).buffer,app.cardDecoded);
});

function nativeFixture({reject=false,pending=false}={}){
 const calls=[];let active=null,last=0;const complete=[];
 const plugin={
  play(request){calls.push(['play',request]);if(request.command<=last)return Promise.resolve({deferred:true});last=request.command;
   if(reject)return Promise.reject(new Error('fixture native unavailable'));
   const go=()=>{if(request.command===last)active=request.mode;return {playing:true,mode:request.mode}};
   return pending?new Promise(resolve=>complete.push(()=>resolve(go()))):Promise.resolve(go());
  },
  stop(request){calls.push(['stop',request]);if(request.command>last){last=request.command;active=null;}return Promise.resolve();}
 };
 return {plugin,calls,complete,active:()=>active};
}
const flush=()=>new Promise(setImmediate);
test('native iOS gacha and card BGM work without a WebAudio context; one player, tap/duck, hidden/foreground, battle and mute',async()=>{
 const f=nativeFixture(),app=harness({native:true,nativeScreen:f.plugin,noWeb:true,screen:'gacha'});
 await flush();assert.equal(f.active(),'gacha');assert.equal(app.created(),0);
 assert.equal(f.calls.at(-1)[1].volume,.92*.55);
 app.send('click',{isTrusted:true});await flush();assert.equal(f.calls.filter(([n])=>n==='play').length,1);
 app.send('mushiverse:gacha-audio-start');await flush();assert.equal(f.calls.at(-1)[1].volume,.92*.55*.44);assert.equal(f.active(),'gacha');
 app.send('mushiverse:gacha-audio-close');await flush();assert.equal(f.calls.at(-1)[1].volume,.92*.55);
 app.go('collection');await flush();assert.equal(f.active(),'card');
 assert.equal(f.calls.at(-2)[0],'stop');assert.equal(f.calls.at(-2)[1].immediate,false);
 app.send('click',{isTrusted:true});await flush();assert.equal(f.active(),'card');
 app.document.hidden=true;app.send('visibilitychange');await flush();assert.equal(f.active(),null);assert.equal(f.calls.at(-1)[1].immediate,true);
 app.document.hidden=false;app.send('visibilitychange');await flush();assert.equal(f.active(),'card');
 app.send('mushiverse:battle-audio-open');await flush();assert.equal(f.active(),null);
 app.send('mushiverse:battle-audio-close');await flush();assert.equal(f.active(),'card');
 app.sections.gacha.button.tap({isTrusted:true});await flush();assert.equal(f.active(),null);assert.equal(app.store.get(key),'false');
 app.go('gacha');await flush();assert.equal(f.active(),null);assert.equal(app.sources.length,0);
 assert.ok(f.calls.every(([,r],i)=>i===0||r.command>f.calls[i-1][1].command),'native command ordering');
});
test('native rejection uses the exact approved web fallback only after native stop',async()=>{
 const f=nativeFixture({reject:true}),app=harness({native:true,nativeScreen:f.plugin,media:true,screen:'gacha'});
 await flush();await flush();
 assert.equal(f.active(),null);assert.equal(f.calls[0][0],'play');assert.equal(f.calls[1][0],'stop');
 assert.equal(app.requests[0].url,'assets/audio/mushiverse-gacha-guitar-edm-fusion-v4.mp3');
 assert.equal(app.sources.at(-1).buffer,app.decoded);
});
test('late native completion cannot restart a hidden or superseded track',async()=>{
 const f=nativeFixture({pending:true}),app=harness({native:true,nativeScreen:f.plugin,noWeb:true,screen:'gacha'});
 assert.equal(f.complete.length,1);
 app.document.hidden=true;app.send('visibilitychange');await flush();f.complete[0]();await flush();assert.equal(f.active(),null);
 app.document.hidden=false;app.send('visibilitychange');assert.equal(f.complete.length,2);
 app.go('collection');await flush();assert.equal(f.complete.length,3);
 f.complete[1]();f.complete[2]();await flush();
 assert.equal(f.active(),'card');assert.equal(app.sources.length,0);
});
test('WebAudio transitions fade to zero and never schedule a new BGM before the old stop',async()=>{
 const app=harness({on:true,media:true,screen:'profile'});
 app.send('click',{isTrusted:true});const home=app.sources[0];
 app.go('gacha');await flush();const gacha=app.sources[1];
 assert.ok(home.stops[0]>4,'fade out on route switch');
 assert.ok(gacha.startAt>=home.stops[0],'sequential start after previous scheduled stop');
 app.send('mushiverse:gacha-audio-start');assert.equal(app.levels.at(-1),.92*.55*.44);
 app.document.hidden=true;app.send('visibilitychange');assert.ok(gacha.stops.length);assert.equal(app.sources.length,2);
});

test('native screen player uses the two approved bundle files, loops, fades and stops on background; battle owns priority',()=>{
 const swift=readFileSync('ios/App/App/MushiverseBridgeViewController.swift','utf8');
 assert.match(swift,/registerPluginInstance\(MushiverseScreenMusicPlugin\(\)\)/);
 assert.match(swift,/let jsName = "MushiverseScreenMusic"/);
 assert.match(swift,/mushiverse-gacha-guitar-edm-fusion-v4\.mp3", bytes: 1317932/);
 assert.match(swift,/mushiverse-shadow-archive\.mp3", bytes: 1383746/);
 const screen=swift.slice(swift.indexOf('final class MushiverseScreenMusicPlugin'),swift.indexOf('// Dedicated app-local Keychain'));
 assert.match(screen,/next\.numberOfLoops = -1/);
 assert.match(screen,/fadeDuration: 0\.24/);
 assert.match(screen,/willResignActiveNotification/);
 assert.match(screen,/didBecomeActiveNotification/);
 assert.match(screen,/MushiverseNativeMusicGate\.battleActive/);
 assert.match(swift,/MushiverseNativeMusicGate\.stopScreen\?\(\)/);
});

// The master and two route controls are independent, bounded, and immediately
// update the existing loop rather than creating duplicate music.
test('centralized sound stores independent bounded gacha and card BGM levels',async()=>{
 const app=harness({on:true,media:true});
 app.go('gacha');app.send('click',{isTrusted:true});await new Promise(setImmediate);
 const loop=app.sources.at(-1);assert.equal(loop.buffer,app.decoded);
 app.store.set('mushiverse-gacha-bgm-volume','0.29');app.send('mushiverse:global-sound-settings');
 assert.equal(app.sources.at(-1),loop);assert.equal(app.levels.at(-1),.92*.29);
 app.store.set('mushiverse-gacha-bgm-volume','9');app.send('mushiverse:global-sound-settings');
 assert.equal(app.levels.at(-1),.92*.6);
 app.go('collection');await new Promise(setImmediate);
 const card=app.sources.at(-1);assert.equal(card.buffer,app.cardDecoded);assert.equal(app.levels.at(-1),.52);
 app.store.set('mushiverse-card-bgm-volume','0.4');app.send('mushiverse:global-sound-settings');
 assert.equal(app.sources.at(-1),card);assert.equal(app.levels.at(-1),.4);
 app.store.set('mushiverse-global-sfx-enabled-v1','false');app.send('mushiverse:global-sound-settings');
 assert.equal(app.sources.at(-1),card);assert.equal(app.levels.at(-1),.4);
 app.store.set('mushiverse-global-bgm-enabled-v1','false');app.send('mushiverse:global-sound-settings');
 assert.ok(card.stops.length);const count=app.sources.length;
 app.go('gacha');assert.equal(app.sources.length,count);
});

test('tutorial intro owns the audio lane, restoring ambient only after the last modal closes',()=>{
 const app=harness({on:true});
 app.send('click',{isTrusted:true});assert.equal(app.sources.length,1);
 app.send('mushiverse:tutorial-audio-open');assert.equal(app.levels.at(-1),0);
 app.send('mushiverse:battle-audio-open');app.send('mushiverse:tutorial-audio-close');
 assert.equal(app.levels.at(-1),0);assert.equal(app.sources.length,1);
 app.send('mushiverse:battle-audio-close');assert.equal(app.levels.at(-1),.28);
 assert.equal(app.sources.length,1);
});

test('turning on master from a real Home settings gesture unlocks a previously unused context',()=>{
 const app=harness({on:false});
 assert.equal(app.created(),0);
 app.store.set('mushiverse-global-bgm-enabled-v1','true');
 app.send('mushiverse:global-sound-settings',{detail:{gesture:true}});
 assert.equal(app.created(),1);assert.equal(app.sources.length,1);
});

test('07 cinema mix ducks only the active gacha loop, freezes at zero and restores without replacing it',async()=>{
 const app=harness({on:true,media:true});app.go('gacha');app.send('click',{isTrusted:true});await new Promise(setImmediate);
 const source=app.sources.at(-1);assert.equal(source.buffer,app.decoded);
 app.send('mushiverse:gacha-audio-start');
 app.send('mushiverse:gacha-cinema-mix',{detail:{phase:'duck'}});assert.equal(app.levels.at(-1),.92*.55*.3);
 app.send('mushiverse:gacha-cinema-mix',{detail:{phase:'freeze'}});assert.equal(app.levels.at(-1),0);
 app.send('mushiverse:gacha-cinema-mix',{detail:{phase:'impact'}});assert.equal(app.levels.at(-1),.92*.55);
 app.send('mushiverse:gacha-audio-close');assert.equal(app.sources.at(-1),source);assert.equal(app.levels.at(-1),.92*.55);
});
