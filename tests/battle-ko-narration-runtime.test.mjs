import test from 'node:test';
import assert from 'node:assert/strict';
import {playKoNarration,stopKoNarration} from '../js/battle-ko-narration.mjs';

test('normal and boss KO choose separate approved WAVs; muting stops playback',async()=>{
 const oldAudio=globalThis.Audio;
 const created=[];
 class FakeAudio{
  constructor(url){this.url=url;this.paused=false;this.listeners={};created.push(this);}
  addEventListener(event,cb){this.listeners[event]=cb;}
  play(){return Promise.resolve();}
  pause(){this.paused=true;}
 }
 globalThis.Audio=FakeAudio;
 try{
  playKoNarration({boss:false});
  assert.match(created.at(-1).url,/mushiverse_ko_narrator_high_rise_v2\.wav$/);
  const first=created.at(-1);
  playKoNarration({boss:true});
  assert.equal(first.paused,true);
  assert.match(created.at(-1).url,/mushiverse_boss_ko_narrator_high_rise_v2\.wav$/);
  stopKoNarration();
  assert.equal(created.at(-1).paused,true);
  playKoNarration({enabled:false});
  assert.equal(created.length,2);
 }finally{stopKoNarration();globalThis.Audio=oldAudio;}
});

test('missing WAV falls back without throwing or replaying after cancellation',async()=>{
 const oldAudio=globalThis.Audio;
 const oldSynth=globalThis.speechSynthesis;
 const oldUtterance=globalThis.SpeechSynthesisUtterance;
 const utterances=[];
 class FakeAudio{
  constructor(){this.listeners={};}
  addEventListener(event,cb){this.listeners[event]=cb;}
  play(){return Promise.reject(new Error('missing file'));}
  pause(){}
 }
 globalThis.Audio=FakeAudio;
 globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
 globalThis.speechSynthesis={cancel(){},speak(u){utterances.push(u);}};
 try{
  playKoNarration({boss:true});
  await Promise.resolve();await Promise.resolve();
  assert.equal(utterances.length,1);
  assert.equal(utterances[0].text,'K. O.!');
 }finally{stopKoNarration();globalThis.Audio=oldAudio;globalThis.speechSynthesis=oldSynth;globalThis.SpeechSynthesisUtterance=oldUtterance;}
});
