import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {TRACKS,harness,flush} from './helpers/approved-battle-audio-fixture.mjs';

test('approved DREAD ARENA MP3 is byte-identical in source and offline bundle',()=>{
 const track=TRACKS.boss,path='assets/audio/'+track.name,source=readFileSync(path);
 assert.equal(source.length,track.bytes);assert.equal(createHash('sha256').update(source).digest('hex'),track.digest);
 assert.deepEqual(readFileSync('www/'+path),source);
 assert.match(readFileSync('js/battle-sfx.mjs','utf8'),/new URL\('\.\.\/assets\/audio\/mushiverse-dread-arena\.mp3',import\.meta\.url\)/);
});
test('normal battles use only their approved normal WAV',async()=>{
 await harness('boss-normal',async({mod,sources,fetches,notes})=>{
  mod.startBattleMusic(.75,{boss:false});await flush();
  assert.equal(sources.length,1);assert.equal(fetches.length,1);assert.equal(fetches[0].track,TRACKS.normal.name);
  assert.equal(sources[0].buffer.track,TRACKS.normal.name);assert.equal(notes.length,0);
 });
});
test('boss loop has independent gain, shared music duck bus and no overlap',async()=>{
 await harness('boss-switch',async({mod,ctx,sources,fetches,contexts})=>{
  mod.startBattleMusic(.75);await flush();mod.startBattleMusic(.75,{boss:true});
  mod.startBattleMusic(.75,{boss:true,crisis:true});await flush();
  assert.equal(sources.length,2);assert.equal(sources[0].stops,1);assert.equal(contexts(),1);
  assert.equal(fetches[1].track,TRACKS.boss.name);const src=sources[1];
  assert.equal(src.starts,1);assert.equal(src.loop,true);assert.equal(src.loopStart,0);assert.equal(src.loopEnd,TRACKS.boss.duration);
  assert.equal(src.output.gain.values[0][0],.24);const bus=src.output.output;assert.equal(bus.output,ctx.destination);
  mod.battleWindupSfx(true);assert.ok(bus.gain.targets.some(([v])=>v===.17));
  mod.startBattleMusic(.75,{boss:true});await flush();assert.equal(sources.length,2);
  mod.startBattleMusic(.75,{boss:false});await flush();assert.equal(src.stops,1);assert.ok(src.disconnected);
  assert.equal(sources.length,3);assert.equal(sources[2].buffer.track,TRACKS.normal.name);
 });
});
test('mute, close, background and resumed boss play release old sources',async()=>{
 await harness('boss-life',async({mod,ctx,fetches,sources,prefs})=>{
  mod.startBattleMusic(.75,{boss:true});await flush();mod.setBattleAudioEnabled(false);assert.equal(sources[0].stops,1);
  mod.stopBattleSfx();assert.equal(ctx.state,'suspended');mod.startBattleMusic(undefined,{boss:true});await flush();assert.equal(sources.length,1);
  mod.setBattleAudioEnabled(true);assert.equal(prefs.get('mushiverse-battle-mute'),'false');mod.startBattleMusic(undefined,{boss:true});await flush();assert.equal(sources.length,2);
  globalThis.document.hidden=true;mod.stopBattleSfx();assert.equal(sources[1].stops,1);assert.equal(ctx.state,'suspended');
  mod.startBattleMusic(undefined,{boss:true});await flush();assert.equal(sources.length,2);
  globalThis.document.hidden=false;mod.startBattleMusic(undefined,{boss:true});await flush();
  assert.equal(sources.length,3);assert.equal(fetches.length,3);mod.stopBattleSfx();assert.equal(sources[2].stops,1);
 });
});
test('stale boss fetch/decode is aborted on mode switch or close',async()=>{
 await harness('boss-fetch-cancel',async({mod,sources,fetches,fetchResolvers,decodes})=>{
  mod.startBattleMusic(.75,{boss:true});mod.startBattleMusic(.75);
  assert.equal(fetches[0].signal.aborted,true);fetchResolvers[0]();await flush();assert.equal(decodes(),0);
  fetchResolvers[1]();await flush();assert.equal(sources.length,1);assert.equal(sources[0].buffer.track,TRACKS.normal.name);
 },{deferredFetch:true});
 await harness('boss-decode-cancel',async({mod,sources,decodes,decodeResolvers,ctx})=>{
  mod.startBattleMusic(.75,{boss:true});await flush();assert.equal(decodes(),1);mod.stopBattleSfx();decodeResolvers[0]();await flush();
  assert.equal(sources.length,0);assert.equal(ctx.state,'suspended');
 },{deferredDecode:true});
});
test('failed approved local audio never substitutes another song or repeats fetch on render',async()=>{
 await harness('boss-bad-decode',async({mod,fetches,sources,notes})=>{
  mod.startBattleMusic(.75,{boss:true});await flush();
  assert.equal(fetches.length,1);assert.equal(sources.length,0);
  for(let i=0;i<3;i++)mod.startBattleMusic(.75,{boss:true});await flush();assert.equal(fetches.length,1);assert.equal(notes.length,0);
  mod.battleSfx('hit-dealt');assert.equal(notes.length,2);
 },{decodeFailure:true});
 await harness('boss-bad-size',async({mod,sources,decodes})=>{
  mod.startBattleMusic(.75,{boss:true});await flush();assert.equal(decodes(),0);assert.equal(sources.length,0);
 },{badSize:true});
});
test('entry reveals crisis only on visible HP contact, keeps approved boss dedicated and stops at KO',()=>{
 const entry=readFileSync('js/battle-v1-preview.mjs','utf8');
 assert.match(entry,/if\(!game\|\|phase==='ready'\)startBattleMusic\(undefined,\{selection:true,retryPending\}\)/);
 assert.match(entry,/phase==='ready'[^\n]+startBattleMusic\(undefined,\{boss:game\.boss===true\}\)[^\n]+enter\('battle'/);
 assert.match(entry,/phase==='impact'&&impactStep!=='contact'\?impactBefore:null/);
 assert.match(entry,/card\.hp>0&&card\.hp\/card\.maxHp<=\.30/);
 assert.match(entry,/startBattleMusic\(undefined,\{boss:game\.boss===true,crisis,retryPending\}\)/);
 assert.match(entry,/if\(impact\.knockout&&game\.winner\)stopBattleMusic\(\)/);
 assert.match(entry,/boss=storyStage\?\.boss===true/);
 assert.match(entry,/boss=next\.boss/);
});
