import test from 'node:test';
import assert from 'node:assert/strict';

// The sound module is deliberately browser-only at playback time; the test
// supplies a minimal Web Audio fake to verify timing without a sound device.
test('battle SFX schedules delayed KO and victory tones and suspends on close',async()=>{
  const previousWindow=globalThis.window,previousDocument=globalThis.document;
  const starts=[],stops=[];
  const param=()=>({setValueAtTime(){},exponentialRampToValueAtTime(){}});
  const fake={
    state:'running',currentTime:10,destination:{},
    createOscillator(){return {frequency:param(),connect(){},disconnect(){},start(t){starts.push(t);},stop(t){stops.push(t);}};},
    createGain(){return {gain:param(),connect(){},disconnect(){}};},
    suspend(){this.state='suspended';return Promise.resolve();},
    resume(){this.state='running';return Promise.resolve();}
  };
  try{
    globalThis.window={AudioContext:class{constructor(){return fake;}}};
    globalThis.document={hidden:false};
    const {battleSfx,stopBattleSfx}=await import('../js/battle-sfx.mjs');
    battleSfx('ko',.17);
    assert.equal(starts.length,2);
    assert.ok(starts.every(t=>t>=10.17));
    battleSfx('win',.42);
    assert.equal(starts.length,6);
    assert.ok(starts.slice(2).every(t=>t>=10.42));
    assert.equal(stops.length,6);
    stopBattleSfx();
    assert.equal(fake.state,'suspended');
    assert.equal(stops.length,12,'all six queued oscillator voices should be cancelled on mute');
  }finally{
    if(previousWindow===undefined)delete globalThis.window;else globalThis.window=previousWindow;
    if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;
  }
});

test('mute cancels a pending AudioContext resume before any note starts',async()=>{
  const previousWindow=globalThis.window,previousDocument=globalThis.document;
  const starts=[];
  let completeResume;
  const param=()=>({setValueAtTime(){},exponentialRampToValueAtTime(){}});
  const fake={
    state:'suspended',currentTime:0,destination:{},
    createOscillator(){return {frequency:param(),connect(){},disconnect(){},start(t){starts.push(t);},stop(){}};},
    createGain(){return {gain:param(),connect(){},disconnect(){}};},
    resume(){return new Promise(resolve=>{completeResume=()=>{this.state='running';resolve();};});},
    suspend(){this.state='suspended';return Promise.resolve();}
  };
  try{
    globalThis.window={AudioContext:class{constructor(){return fake;}}};
    globalThis.document={hidden:false};
    const {battleSfx,stopBattleSfx}=await import('../js/battle-sfx.mjs?resume-cancel-test');
    battleSfx('special');
    assert.equal(typeof completeResume,'function');
    stopBattleSfx();
    completeResume();
    await Promise.resolve();
    assert.equal(starts.length,0,'a stale resume must not play a muted special');
    assert.equal(fake.state,'suspended','a stale resume must release the audio engine');
  }finally{
    if(previousWindow===undefined)delete globalThis.window;else globalThis.window=previousWindow;
    if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;
  }
});

test('optional louder effect gain is capped and does not change default sound',async()=>{
 const prevW=globalThis.window,prevD=globalThis.document;const peaks=[];
 const param=()=>({setValueAtTime(){},exponentialRampToValueAtTime(v){if(v>.001)peaks.push(v)}});
 const fake={state:'running',currentTime:0,destination:{},createOscillator(){return {frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){},start(){},stop(){}}},createGain(){return {gain:param(),connect(){},disconnect(){}}},suspend(){this.state='suspended';return Promise.resolve()}};
 try{globalThis.window={AudioContext:class{constructor(){return fake}}};globalThis.document={hidden:false};
 const {battleSfx,stopBattleSfx}=await import('../js/battle-sfx.mjs?level-cap-test');
 battleSfx('hit-dealt');const baseline=peaks[0];assert.ok(Math.abs(baseline-.085*.75*2.1)<.00001);
 assert.equal(peaks.length,2,'winning damage has two distinct voices');
 battleSfx('hit-dealt',0,1.4);assert.ok(Math.abs(peaks[2]-baseline*1.4)<.00001);
 battleSfx('hit-dealt',0,99);assert.equal(peaks.at(-2),.25);
 const n=peaks.length;battleSfx('hit-received');assert.equal(peaks.length,n+2);assert.ok(peaks[n]<baseline);
 stopBattleSfx();
 }finally{if(prevW===undefined)delete globalThis.window;else globalThis.window=prevW;if(prevD===undefined)delete globalThis.document;else globalThis.document=prevD;}
});

test('approved normal loop stops separately from queued sound effects',async()=>{
 const {harness,flush,TRACKS}=await import('./helpers/approved-battle-audio-fixture.mjs');
 await harness('regression-loop',async({mod,notes,sources,fetches})=>{
  mod.startBattleMusic(.75);await flush();assert.equal(sources.length,1);assert.equal(sources[0].buffer.track,TRACKS.normal.name);
  mod.startBattleMusic(.75);await flush();assert.equal(sources.length,1);assert.equal(fetches.length,1);
  mod.battleSfx('hit-dealt',0,2.2);assert.equal(notes.length,2);
  mod.stopBattleMusic();assert.equal(sources[0].stops,1);assert.ok(notes.every(n=>n.stopCount===1));
  mod.stopBattleSfx();assert.ok(notes.every(n=>n.stopCount===2));
 });
});
test('battle audio recovers from an iOS interrupted context and ignores unrelated mute settings',async()=>{
 const {harness,flush}=await import('./helpers/approved-battle-audio-fixture.mjs');
 await harness('regression-interrupted',async({mod,ctx,sources,prefs})=>{
  prefs.set('mushiverse-gacha-mute','true');prefs.set('mushiverse-tap-sounds-enabled','false');prefs.set('mushiverse-screen-ambience','false');
  assert.equal(mod.battleAudioEnabled(),true);
  ctx.state='interrupted';mod.startBattleMusic();await flush();assert.equal(sources.length,1);
  ctx.state='interrupted';mod.startBattleMusic();await flush();assert.equal(sources.length,2);assert.equal(sources[0].stops,1);assert.equal(ctx.state,'running');
  mod.setBattleAudioEnabled(false);mod.stopBattleSfx();assert.equal(mod.battleAudioEnabled(),false);
  mod.startBattleMusic();await flush();assert.equal(sources.length,2);
  mod.setBattleAudioEnabled(true);mod.startBattleMusic();await flush();assert.equal(sources.length,3);mod.stopBattleSfx();
  assert.equal(prefs.get('mushiverse-gacha-mute'),'true');assert.equal(prefs.get('mushiverse-tap-sounds-enabled'),'false');assert.equal(prefs.get('mushiverse-screen-ambience'),'false');
 });
});
