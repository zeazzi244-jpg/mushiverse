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
 battleSfx('hit-dealt');const baseline=peaks[0];assert.ok(Math.abs(baseline-.085*.75*2.7)<.00001);
 const previousPeaks=peaks.length;
 battleSfx('hit-dealt',0,2.2);assert.ok(Math.abs(peaks[previousPeaks]-Math.min(.25,baseline*2.2))<.00001);
 battleSfx('hit-dealt',0,99);assert.ok(peaks.at(-2)<=.25);
 stopBattleSfx();
 }finally{if(prevW===undefined)delete globalThis.window;else globalThis.window=prevW;if(prevD===undefined)delete globalThis.document;else globalThis.document=prevD;}
});

test('battle music has a fast metal loop and stops queued tones',async()=>{
 const prevW=globalThis.window,prevD=globalThis.document,prevI=globalThis.setInterval,prevC=globalThis.clearInterval;
 const starts=[],stops=[],peaks=[];let beat,cleared=0;
 const fake={state:'running',currentTime:0,destination:{},createOscillator(){return {frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){},start(t){starts.push(t)},stop(t){stops.push(t)}}},createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(v){if(v>.001)peaks.push(v)}},connect(){},disconnect(){}}},suspend(){this.state='suspended';return Promise.resolve()}};
 try{globalThis.window={AudioContext:class{constructor(){return fake}}};globalThis.document={hidden:false};
 globalThis.setInterval=(fn,ms)=>{assert.equal(ms,125);beat=fn;return 42};globalThis.clearInterval=id=>{assert.equal(id,42);cleared++};
 const {startBattleMusic,stopBattleMusic,battleSfx,stopBattleSfx}=await import('../js/battle-sfx.mjs?music-loop-test');
 startBattleMusic(.75);assert.ok(starts.length>=7);assert.ok(peaks.every(v=>v<=.095));
 const initial=starts.length;startBattleMusic(.75);assert.equal(starts.length,initial);beat();assert.ok(starts.length>initial);
 battleSfx('hit-dealt',0,2.2);assert.ok(peaks.at(-2)>.15);
 const totalVoices=starts.length;
 assert.equal(stops.filter(t=>t!==undefined).length,totalVoices,'every voice schedules its natural end');
 stopBattleMusic();assert.equal(cleared,1);
 assert.equal(stops.filter(t=>t===undefined).length,totalVoices-2,'music stop cancels music but preserves the two hit effect voices');
 stopBattleMusic();assert.equal(cleared,1);assert.equal(stops.filter(t=>t===undefined).length,totalVoices-2,'repeated music stop is idempotent');
 stopBattleSfx();assert.equal(fake.state,'suspended');
 assert.equal(stops.filter(t=>t===undefined).length,totalVoices,'closing cancels remaining effect voices');
 }finally{if(prevW===undefined)delete globalThis.window;else globalThis.window=prevW;if(prevD===undefined)delete globalThis.document;else globalThis.document=prevD;globalThis.setInterval=prevI;globalThis.clearInterval=prevC;}
});

test('battle sound can recover from an iOS interrupted context and ignores unrelated mute settings',async()=>{
 const prevW=globalThis.window,prevD=globalThis.document,prevI=globalThis.setInterval,prevC=globalThis.clearInterval;
 const prefs=new Map([['mushiverse-gacha-mute','true'],['mushiverse-tap-sounds-enabled','false'],['mushiverse-screen-ambience','false']]);
 const localStorage={getItem:k=>prefs.get(k)??null,setItem:(k,v)=>prefs.set(k,v)};
 const param=()=>({setValueAtTime(){},exponentialRampToValueAtTime(){}});
 let interval=0,starts=0,resumes=0;
 const fake={state:'interrupted',currentTime:0,destination:{},
  createOscillator(){return {frequency:param(),connect(){},disconnect(){},start(){starts++},stop(){}};},
  createGain(){return {gain:param(),connect(){},disconnect(){}};},
  resume(){resumes++;this.state='running';return Promise.resolve();},
  suspend(){this.state='suspended';return Promise.resolve();}
 };
 try{
  globalThis.window={localStorage,AudioContext:class{constructor(){return fake}}};
  globalThis.document={hidden:false};globalThis.setInterval=()=>++interval;globalThis.clearInterval=()=>{};
  const {startBattleMusic,stopBattleSfx,battleAudioEnabled,setBattleAudioEnabled}=await import('../js/battle-sfx.mjs?ios-interruption');
  assert.equal(battleAudioEnabled(),true);
  startBattleMusic();await Promise.resolve();assert.equal(resumes,1);assert.ok(starts>0);
  fake.state='interrupted';startBattleMusic();await Promise.resolve();assert.equal(resumes,2);assert.equal(interval,2);
  setBattleAudioEnabled(false);stopBattleSfx();assert.equal(battleAudioEnabled(),false);
  startBattleMusic();await Promise.resolve();assert.equal(interval,2);
  setBattleAudioEnabled(true);assert.equal(battleAudioEnabled(),true);
  startBattleMusic();await Promise.resolve();assert.equal(interval,3);
  stopBattleSfx();
  assert.equal(prefs.get('mushiverse-gacha-mute'),'true');
  assert.equal(prefs.get('mushiverse-tap-sounds-enabled'),'false');
  assert.equal(prefs.get('mushiverse-screen-ambience'),'false');
 }finally{if(prevW===undefined)delete globalThis.window;else globalThis.window=prevW;if(prevD===undefined)delete globalThis.document;else globalThis.document=prevD;globalThis.setInterval=prevI;globalThis.clearInterval=prevC;}
});
