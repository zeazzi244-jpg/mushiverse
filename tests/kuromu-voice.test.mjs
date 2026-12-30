import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
const source=read('js/kuromu-voice.js').toString();
function fixture({native=false,nativeReject=false,nativeOutcomes=[],webAudio=false}={}){
 const handlers={},winHandlers={},values=new Map(),played=[],stopped=[],timers=new Map(),mix=[];let seq=0;
 const doc={hidden:false,body:{dataset:{screen:'gacha'}},guide:{open:true},dialogs:new Set(['battle','online']),
  getElementById:id=>id==='mvKuromuGuide'?doc.guide:null,
  querySelector:selector=>doc.dialogs.has(selector.includes('Online')?'online':'battle')?{}:null,
  addEventListener:(n,f)=>{(handlers[n]??=[]).push(f)},dispatchEvent:e=>{for(const f of handlers[e.type]??[])f(e)}};
 class Audio {
  constructor(url){this.url=url;}
  addEventListener(){}
  play(){played.push({file:this.url,volume:this.volume});return Promise.resolve();}
  pause(){stopped.push({file:this.url});}
 }
 const ls={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v))};
 const win={addEventListener:(n,f)=>{(winHandlers[n]??=[]).push(f)}};
 if(native)win.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{MushiverseKuromuVoice:{
  play:p=>{played.push(p);return nativeReject?Promise.reject(Error('native unavailable')):Promise.resolve(nativeOutcomes.shift()??{playing:true,duration:1})},
  stop:p=>{stopped.push(p);return Promise.resolve()}
 }}};
 if(webAudio)win.AudioContext=class{constructor(){this.state='running';this.destination={}} resume(){return Promise.resolve()} decodeAudioData(bytes){return Promise.resolve(bytes)} createGain(){return{gain:{value:0},connect(){},disconnect(){}}} createBufferSource(){return{connect(){},disconnect(){},start(){played.push({cue:'web-buffer'})},stop(){stopped.push({cue:'web-buffer'})}}}};
 doc.addEventListener('mushiverse:kuromu-battle-mix',e=>mix.push(e.detail.active));
 const ctx={window:win,document:doc,localStorage:ls,Audio,fetch:async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(2)}),CustomEvent:class{constructor(type,init){this.type=type;this.detail=init?.detail}},Event:class{constructor(type){this.type=type}},setTimeout:(f,ms)=>{const id=++seq;timers.set(id,{f,ms});return id},clearTimeout:id=>timers.delete(id),Date};
 vm.runInNewContext(source,ctx);
 const event=(type,detail)=>doc.dispatchEvent({type,detail});
 const advance=()=>{const jobs=[...timers];for(const [id,j] of jobs){if(timers.delete(id))j.f()}};
 const cue=()=>played.map(x=>x.cue??x.file.split('/').at(-1).replace('kuromu-','').replace('.mp3',''));
 return {api:win.mushiverseKuromuVoice,doc,values,played,stopped,event,advance,cue,mix};
}
test('only confirmed opened capsules announce rare cards once, never a hidden capsule or summary',()=>{
 const x=fixture();x.event('mushiverse:gacha-audio-start');
 assert.deepEqual(x.cue(),['gacha']);
 x.event('mushiverse:gacha-confirmed-high-rarity',{rarity:'SSR',count:10});
 assert.deepEqual(x.cue(),['gacha']);
 x.event('mushiverse:gacha-capsule-card',{rarity:'SSR',index:1,count:10});
 x.event('mushiverse:gacha-capsule-card',{rarity:'SSR',index:1,count:10});
 x.event('mushiverse:gacha-capsule-card',{rarity:'N',index:2,count:10});
 x.event('mushiverse:gacha-capsule-card',{rarity:'LR',index:3,count:10});
 assert.deepEqual(x.cue(),['gacha','ssr','lr']);
 x.event('mushiverse:rarity-reveal',{rarity:'LR',count:10,manualComplete:true});
 assert.deepEqual(x.cue(),['gacha','ssr','lr']);
 x.event('mushiverse:gacha-audio-close');
 x.event('mushiverse:gacha-capsule-card',{rarity:'LR',index:4,count:10});
 assert.deepEqual(x.cue(),['gacha','ssr','lr']);assert.ok(x.stopped.length>=3);
});
test('skip, freeze, route, hidden, mute, and account switches stop optional voice',()=>{
 const x=fixture();
 x.event('mushiverse:gacha-audio-start');x.event('mushiverse:gacha-cinema-mix',{phase:'freeze'});assert.equal(x.stopped.length,1);
 x.event('mushiverse:rarity-reveal',{rarity:'LR',skipped:true});assert.deepEqual(x.cue(),['gacha']);
 x.event('mushiverse:gacha-audio-start');x.doc.hidden=true;x.event('visibilitychange');assert.equal(x.api.play('gacha','gacha'),false);
 x.doc.hidden=false;x.doc.body.dataset.screen='profile';x.values.set('mushiverse-global-sfx-enabled-v1','false');assert.equal(x.api.play('battle_start','home'),false);
 x.values.set('mushiverse-global-sfx-enabled-v1','true');x.values.set('mushiverse-global-bgm-enabled-v1','false');assert.equal(x.api.play('battle_start','home'),true);
 x.api.setEnabled(false);assert.equal(x.api.play('battle_start','home'),false);x.api.setEnabled(true);
 x.doc.guide.open=false;assert.equal(x.api.play('battle_start','home'),false);
 x.event('mushiverse:profile-account');assert.ok(x.stopped.length>=3);
});
test('native voice commands are serialized; delayed voice cannot restart after close or mute',async()=>{
 const x=fixture({native:true});x.doc.body.dataset.screen='collection';x.api.play('battle_start','battle');await Promise.resolve();
 x.api.play('special','battle');await Promise.resolve();
 assert.deepEqual(x.cue(),['battle_start','special']);
 assert.ok(x.played[0].command<x.stopped[0].command&&x.stopped[0].command<x.played[1].command);
 x.api.play('victory','battle',{delay:2400,guard:()=>true});x.event('mushiverse:battle-audio-close');x.advance();
 assert.deepEqual(x.cue(),['battle_start','special']);
 x.values.set('mushiverse-battle-mute','true');assert.equal(x.api.play('special','battle'),false);
 x.values.set('mushiverse-battle-mute','false');x.api.play('victory','online',{delay:750,guard:()=>false});x.advance();assert.deepEqual(x.cue(),['battle_start','special']);
});
test('battle fallback remains unlocked after the gesture and restores its independent mix on close',async()=>{
 const x=fixture({native:true,nativeReject:true,webAudio:true});x.doc.body.dataset.screen='collection';x.api.primeBattle();
 await new Promise(r=>setImmediate(r));x.api.play('battle_start','battle');await new Promise(r=>setImmediate(r));
 assert.deepEqual(x.cue(),['battle_start','web-buffer']);assert.equal(x.played[0].scope,'battle');assert.equal(x.played[0].volume,.9375);assert.deepEqual(x.mix,[true]);
 x.event('mushiverse:battle-audio-close');assert.deepEqual(x.mix,[true,false]);assert.ok(x.stopped.some(v=>v.cue==='web-buffer'));
 x.values.set('mushiverse-battle-mute','true');assert.equal(x.api.play('special','battle'),false);
});
test('source hooks use confirmed battle transitions, not input guesses; and retain KO narration',()=>{
 const cpu=read('js/battle-v1-preview.mjs').toString(),online=read('js/online-room-ui.js').toString();
 assert.match(cpu,/play\('battle_start','battle'\)/);assert.match(cpu,/impact\.skillUsed&&impact\.outcome===1&&audio&&battleEffectsEnabled/);
 assert.match(cpu,/playKoNarration\(\{boss:game\.boss===true,enabled:audio\}\)/);
 assert.match(cpu,/play\('victory','battle',\{guard:.*!isKoNarrationPlaying\(\)/);
 assert.match(cpu,/if\(isKoNarrationPlaying\(\)\)\{if\(now\(\)<endBy\)victoryVoiceTimer=setTimeout\(speak,250\)/);
 assert.match(online,/current\.phase==='finished'&&current\.finishReason==='ko'/);
 assert.match(online,/ownUsed&&m\.phase==='playing'&&prev\?\.phase==='playing'&&prev\.id===m\.id&&prev\.lastRound\?\.turn!==rr\.turn/);assert.match(online,/play\('special','online'\)/);
 assert.match(online,/m\.phase==='playing'&&prev\?\.phase==='ready'/);
});
test('only approved six local assets are included, exact bytes in published web bundle',()=>{
 const manifest=JSON.parse(read('assets/audio/kuromu/manifest.json'));
 assert.equal(manifest.version,'D');
 assert.equal(Object.keys(manifest.clips).length,6);
 const swift=read('ios/App/App/MushiverseBridgeViewController.swift').toString();
 for(const [cue,c] of Object.entries(manifest.clips)){
   const raw=read('assets/audio/kuromu/'+c.name);
   assert.equal(raw.length,c.bytes);assert.equal(createHash('sha256').update(raw).digest('hex'),c.sha256);
   assert.deepEqual(read('www/assets/audio/kuromu/'+c.name),raw);
   assert.ok(swift.includes('"'+cue+'": Clip(file: "'+c.name+'", bytes: '+c.bytes+', duration:'));
 }
 assert.ok(read('www/index.html').toString().includes('js/kuromu-voice.js'));
 assert.match(swift,/registerPluginInstance\(MushiverseKuromuVoicePlugin\(\)\)/);
 assert.match(swift,/baseVolume \* min\(duckDepth, voiceDepth\)/);
 assert.match(swift,/self\.setBattleMix\(scope == "battle" \|\| scope == "online"\)/);
 assert.match(swift,/audioPlayerDidFinishPlaying/);
});

test('native refusal recovers every new live cue, including a later match; stale/inactive commands never replay',async()=>{
 const x=fixture({native:true,webAudio:true,nativeOutcomes:[{playing:true,duration:1},{playing:false},{playing:false},{playing:true,duration:1},{playing:false,reason:'stale'},{playing:false,reason:'inactive'}]});
 const flush=()=>new Promise(r=>setImmediate(r));
 x.doc.body.dataset.screen='collection';x.api.primeBattle();await flush();
 x.api.play('battle_start','battle');await flush();x.advance();
 x.api.play('special','battle');await flush();
 assert.deepEqual(x.cue(),['battle_start','special','web-buffer']);
 x.event('mushiverse:battle-audio-close');assert.deepEqual(x.mix,[true,false]);
 x.api.primeBattle();await flush();
 x.api.play('battle_start','battle');await flush();
 assert.deepEqual(x.cue(),['battle_start','special','web-buffer','battle_start','web-buffer']);
 x.api.play('victory','battle');await flush();x.advance();
 x.api.play('battle_start','battle');await flush();
 x.api.play('special','battle');await flush();
 assert.deepEqual(x.cue(),['battle_start','special','web-buffer','battle_start','web-buffer','victory','battle_start','special']);
 assert.deepEqual(x.mix,[true,false,true,false]);
});
test('refusal received after closing, muting or replacing the cue does not restart speech',async()=>{
 for(const cancel of ['close','mute','replace']){
  const x=fixture({native:true,webAudio:true,nativeOutcomes:[{playing:false}]});
  x.doc.body.dataset.screen='collection';x.api.primeBattle();await new Promise(r=>setImmediate(r));
  x.api.play('battle_start','battle');
  if(cancel==='close')x.event('mushiverse:battle-audio-close');
  if(cancel==='mute'){x.values.set('mushiverse-battle-mute','true');x.event('mushiverse:global-sound-settings')}
  if(cancel==='replace')x.api.play('special','battle');
  await new Promise(r=>setImmediate(r));
  assert.deepEqual(x.cue(),cancel==='replace'?['battle_start','special']:['battle_start']);
  assert.deepEqual(x.mix,[]);
 }
});
test('native voice retries session acquisition for fresh active cues; no latched interruption flag',()=>{
 const swift=read('ios/App/App/MushiverseBridgeViewController.swift').toString().split('// One independent, optional character voice channel.')[1];
 assert.match(swift,/applicationState == \.active/);
 assert.match(swift,/try session\.setActive\(true\)/);
 assert.doesNotMatch(swift,/!self\.interrupted|private var interrupted/);
 assert.match(swift,/reason": "stale"/);
 assert.match(swift,/reason": "inactive"/);
});
