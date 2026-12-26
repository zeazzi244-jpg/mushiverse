import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {TRACKS,harness,flush} from './helpers/approved-battle-audio-fixture.mjs';

test('all three approved original WAVs are byte-identical in source and offline bundle',()=>{
 for(const mode of ['selection','normal','crisis']){
  const track=TRACKS[mode],path='assets/audio/'+track.name;
  const bytes=readFileSync(path);assert.equal(bytes.length,track.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),track.digest);
  assert.deepEqual(readFileSync('www/'+path),bytes);
 }
});
test('approved selection WAV retains exactly one loop through READY cleanup, with a duckable bus',async()=>{
 await harness('selection-score',async({mod,ctx,sources,fetches,contexts})=>{
  mod.startBattleMusic(.75,{selection:true});mod.startBattleMusic(.75,{selection:true});await flush();
  assert.equal(contexts(),1);assert.equal(fetches.length,1);assert.equal(sources.length,1);
  const src=sources[0];assert.equal(src.buffer.track,TRACKS.selection.name);
  assert.equal(src.buffer.duration,TRACKS.selection.duration);assert.equal(src.loop,true);assert.equal(src.starts,1);
  assert.equal(src.output.gain.values[0][0],.46*.75);assert.equal(src.output.output.output,ctx.destination);
  mod.battleSfx('select');mod.stopBattleSfx({suspend:false,keepSelection:true});
  assert.equal(src.stops,0);mod.startBattleMusic(.75,{selection:true});await flush();assert.equal(sources.length,1);
 });
});
test('selection, normal, crisis, boss priority and recovery play exclusive exact WAV/MP3 loops',async()=>{
 await harness('selection-switch',async({mod,sources,fetches,notes})=>{
  const modes=[[{selection:true,boss:true,crisis:true},'selection'],[{},'normal'],[{crisis:true},'crisis'],[{boss:true,crisis:true},'boss'],[{},'normal'],[{selection:true},'selection']];
  for(let i=0;i<modes.length;i++){
   const [opts,key]=modes[i];mod.startBattleMusic(.75,opts);await flush();
   assert.equal(sources.length,i+1);assert.equal(sources[i].buffer.track,TRACKS[key].name);assert.equal(sources[i].loop,true);
   assert.equal(fetches[i].track,TRACKS[key].name);
   assert.ok(sources.slice(0,i).every(s=>s.stops===1&&s.disconnected));assert.equal(sources[i].stops,0);
  }
  assert.equal(notes.length,0,'no fabricated guitar/EDM fallback oscillator');
 });
});
test('first iOS pending resume does not replay selection after close or override next combat mode',async()=>{
 await harness('selection-close',async({mod,ctx,sources,resumes})=>{
  mod.startBattleMusic(.75,{selection:true});assert.equal(resumes.length,1);
  mod.stopBattleSfx();resumes[0]();await flush();
  assert.equal(sources.length,0);assert.equal(ctx.state,'suspended');
 },{pending:true});
 await harness('selection-pending-switch',async({mod,ctx,sources,resumes})=>{
  mod.startBattleMusic(.75,{selection:true});mod.startBattleMusic(.75);
  assert.equal(resumes.length,2);resumes[1]();await flush();
  assert.equal(sources.length,1);assert.equal(sources[0].buffer.track,TRACKS.normal.name);
  resumes[0]();await flush();assert.equal(sources.length,1);assert.equal(ctx.state,'running');
 },{pending:true});
 await harness('selection-pending-keep',async({mod,sources,resumes})=>{
  mod.startBattleMusic(.75,{selection:true});
  mod.stopBattleSfx({suspend:false,keepSelection:true});mod.startBattleMusic(.75,{selection:true});
  assert.equal(resumes.length,1);resumes[0]();await flush();assert.equal(sources.length,1);
 },{pending:true});
});
test('mute, background and explicit stop cancel selection and only restart in valid foreground',async()=>{
 await harness('selection-lifecycle',async({mod,ctx,sources,prefs,contexts})=>{
  prefs.set('mushiverse-battle-mute','true');mod.startBattleMusic(undefined,{selection:true});assert.equal(contexts(),0);
  mod.setBattleAudioEnabled(true);mod.startBattleMusic(undefined,{selection:true});await flush();assert.equal(sources.length,1);
  mod.setBattleAudioEnabled(false);assert.equal(sources[0].stops,1);mod.stopBattleSfx();assert.equal(ctx.state,'suspended');
  mod.setBattleAudioEnabled(true);globalThis.document.hidden=true;mod.startBattleMusic(undefined,{selection:true});await flush();assert.equal(sources.length,1);
  globalThis.document.hidden=false;mod.startBattleMusic(undefined,{selection:true});await flush();
  assert.equal(sources.length,2);mod.stopBattleSfx();assert.equal(sources[1].stops,1);
 });
});
test('a later trusted gesture retries pending or synchronous iOS resume without duplicate loops',async()=>{
 await harness('selection-retry-pending',async({mod,sources,resumes})=>{
  mod.startBattleMusic(.75,{selection:true});mod.startBattleMusic(.75,{selection:true,retryPending:true});
  mod.startBattleMusic(.75,{selection:true,retryPending:true});assert.equal(resumes.length,2);
  resumes[1]();await flush();assert.equal(sources.length,1);resumes[0]();await flush();assert.equal(sources.length,1);
 },{pending:true});
 await harness('selection-retry-closed',async({mod,ctx,sources,resumes})=>{
  mod.startBattleMusic(.75,{selection:true});mod.startBattleMusic(.75,{selection:true,retryPending:true});
  mod.stopBattleSfx();resumes[1]();await flush();assert.equal(sources.length,0);assert.equal(ctx.state,'suspended');
  resumes[0]();await flush();assert.equal(sources.length,0);assert.equal(ctx.state,'suspended');
 },{pending:true});
 await harness('selection-sync-reject',async({mod,ctx,sources})=>{
  ctx.state='suspended';assert.doesNotThrow(()=>mod.startBattleMusic(.75,{selection:true}));assert.equal(sources.length,0);
  mod.startBattleMusic(.75,{selection:true,retryPending:true});await flush();assert.equal(sources.length,1);
 },{throwFirstResume:true});
});
