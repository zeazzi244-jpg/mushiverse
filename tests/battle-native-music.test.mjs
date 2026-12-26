import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {TRACKS,harness,flush} from './helpers/approved-battle-audio-fixture.mjs';

function fixture({reject=false,pending=false}={}){
 const history=[],resolvers=[];
 let active=null,last=0;
 const plugin={
  play(request){
   history.push(['play',request]);
   const finish=()=>{
    if(request.command<=last)return {playing:false};
    last=request.command;
    if(reject){active=null;throw Error('native session unavailable');}
    active=request.mode;return {playing:true,mode:active};
   };
   if(pending)return new Promise((resolve,reject)=>resolvers.push(()=>{try{resolve(finish());}catch(e){reject(e);}}));
   return Promise.resolve().then(finish);
  },
  stop(request){history.push(['stop',request]);if(request.command>last){last=request.command;active=null;}return Promise.resolve();},
  duck(request){history.push(['duck',request]);return Promise.resolve();},
  restore(request){history.push(['restore',request]);return Promise.resolve();}
 };
 globalThis.window.Capacitor={isNativePlatform:()=>true,getPlatform:()=> 'ios',
  isPluginAvailable:name=>name==='MushiverseBattleMusic',Plugins:{MushiverseBattleMusic:plugin}};
 return {history,resolvers,active:()=>active};
}
test('iOS native battle audio is registered, resource-local and uses byte-exact approved original assets',()=>{
 const swift=readFileSync('ios/App/App/MushiverseBridgeViewController.swift','utf8');
 const pbx=readFileSync('ios/App/App.xcodeproj/project.pbxproj','utf8');
 assert.match(swift,/registerPluginInstance\(MushiverseBattleMusicPlugin\(\)\)/);
 assert.match(swift,/let jsName = "MushiverseBattleMusic"/);
 assert.match(swift,/Bundle\.main\.url\(forResource: track\.file, withExtension: nil,\s*subdirectory: "public\/assets\/audio"\)/);
 assert.match(swift,/try session\.setActive\(true\)/);
 assert.match(swift,/next\.prepareToPlay\(\), next\.play\(\), next\.isPlaying/);
 assert.match(swift,/next\.numberOfLoops = -1/);
 assert.match(swift,/current\.isPlaying/);
 assert.match(swift,/UIApplication\.willResignActiveNotification/);
 assert.match(swift,/AVAudioSession\.interruptionNotification/);
 assert.doesNotMatch(swift,/setActive\(false/);
 assert.match(pbx,/MushiverseBridgeViewController\.swift in Sources/);
 assert.match(pbx,/public in Resources/);
 for(const [mode,track] of Object.entries(TRACKS)){
  const line=swift.split('\n').find(s=>s.includes('"'+mode+'": Track'));
  assert.ok(line?.includes(track.name)&&line.includes('bytes: '+track.bytes)&&line.includes('duration: '+track.duration));
  const source=readFileSync('assets/audio/'+track.name),web=readFileSync('www/assets/audio/'+track.name);
  assert.equal(createHash('sha256').update(source).digest('hex'),track.digest);
  assert.deepEqual(web,source);
 }
});
test('native iOS BGM does not require WebAudio and follows preparation, normal, pinch, boss, mute and close',async()=>{
 await harness('native-route',async({mod,contexts,fetches,prefs})=>{
  const f=fixture();
  Object.defineProperty(window,'AudioContext',{get(){throw Error('iOS WebAudio blocked');}});
  for(const [mode,options] of [['selection',{selection:true}],['normal',{}],['crisis',{crisis:true}],['boss',{boss:true,crisis:true}]]){
   mod.startBattleMusic(.75,options);await flush();
   assert.equal(f.active(),mode);
  }
  assert.equal(contexts(),0);assert.equal(fetches.length,0);
  assert.deepEqual(f.history.filter(([event])=>event==='play').map(([,r])=>[r.mode,r.volume]),[['selection',.75],['normal',.75],['crisis',.75],['boss',.75]]);
  mod.battleWindupSfx(true);assert.ok(f.history.some(([n,r])=>n==='duck'&&r.depth<1));
  mod.cancelBattleTension();assert.ok(f.history.some(([n])=>n==='restore'));
  mod.setBattleAudioEnabled(false);assert.equal(f.active(),null);
  assert.equal(prefs.get('mushiverse-battle-mute'),'true');
  mod.startBattleMusic();await flush();assert.equal(f.active(),null);
  mod.setBattleAudioEnabled(true);mod.startBattleMusic(undefined,{selection:true});await flush();
  mod.stopBattleSfx({suspend:false,keepSelection:true});assert.equal(f.active(),'selection');
  mod.stopBattleSfx();assert.equal(f.active(),null);
  globalThis.document.hidden=true;mod.startBattleMusic();await flush();assert.equal(f.active(),null);
  globalThis.document.hidden=false;mod.startBattleMusic();await flush();assert.equal(f.active(),'normal');
  mod.stopBattleMusic();assert.equal(f.active(),null);
 });
});
test('native rejection falls back to exact approved WebAudio track rather than silence or substitute',async()=>{
 await harness('native-failure',async({mod,sources,fetches})=>{
  const f=fixture({reject:true});
  mod.startBattleMusic(.75,{selection:true});await flush();await flush();
  assert.equal(f.active(),null);assert.equal(sources.length,1);
  assert.equal(fetches[0].track,TRACKS.selection.name);
  assert.equal(sources[0].starts,1);assert.equal(sources[0].buffer.track,TRACKS.selection.name);
  mod.stopBattleSfx();assert.equal(sources[0].stops,1);
 });
});
test('late native start is superseded by close and cannot restart or invoke stale fallback',async()=>{
 await harness('native-pending-close',async({mod,sources,fetches})=>{
  const f=fixture({pending:true});
  mod.startBattleMusic(.75,{selection:true});mod.startBattleMusic(.75,{selection:true});
  assert.equal(f.resolvers.length,1);
  mod.stopBattleSfx();f.resolvers[0]();await flush();
  assert.equal(f.active(),null);assert.equal(sources.length,0);assert.equal(fetches.length,0);
  mod.startBattleMusic(.75,{boss:true});f.resolvers[1]();await flush();
  assert.equal(f.active(),'boss');mod.stopBattleMusic();
  assert.equal(f.active(),null);
 });
});
