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
