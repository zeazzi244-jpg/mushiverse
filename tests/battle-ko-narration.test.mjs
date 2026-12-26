import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {playKoNarration,stopKoNarration} from '../js/battle-ko-narration.mjs';

const originals=[
 ['assets/audio/mushiverse_ko_narrator_high_rise_v2.wav',229364,'7dff193e283e36d90610f36a2f556bd451c6e5c47e15c00ce13db184e4c28aba'],
 ['assets/audio/mushiverse_boss_ko_narrator_high_rise_v2.wav',308744,'250abf20b77e9998d57296b3e1cd37b64f818f40b65bb18d303b1b92cd0cec55']
];

test('both user-approved KO WAVs ship byte-identical in the offline bundle',()=>{
 for(const [path,size,digest] of originals){
  const file=readFileSync(path);
  assert.equal(file.length,size);
  assert.equal(createHash('sha256').update(file).digest('hex'),digest);
  assert.equal(file.subarray(0,4).toString(),'RIFF');
  assert.equal(file.subarray(8,12).toString(),'WAVE');
  assert.deepEqual(file,readFileSync('www/'+path));
 }
});

test('normal and boss voice use their own approved WAV once; muted request is silent; stop resets',async()=>{
 const old=globalThis.Audio,created=[];
 globalThis.Audio=class{
  constructor(url){this.url=url;this.listeners={};this.currentTime=0;this.plays=0;this.paused=false;created.push(this);}
  addEventListener(e,fn){this.listeners[e]=fn;}
  play(){this.plays++;return Promise.resolve();}
  pause(){this.paused=true;}
 };
 try{
  assert.equal(playKoNarration({enabled:false}),false);assert.equal(created.length,0);
  assert.equal(playKoNarration(),true);assert.match(created[0].url,/mushiverse_ko_narrator_high_rise_v2\.wav$/);assert.equal(created[0].plays,1);
  created[0].currentTime=1;
  assert.equal(playKoNarration({boss:true}),true);assert.equal(created[0].paused,true);assert.equal(created[0].currentTime,0);
  assert.match(created[1].url,/mushiverse_boss_ko_narrator_high_rise_v2\.wav$/);assert.equal(created[1].plays,1);
  created[0].listeners.ended();assert.equal(created[1].paused,false,'stale completion cannot stop new voice');
  stopKoNarration();assert.equal(created[1].paused,true);assert.equal(created.length,2);
 }finally{stopKoNarration();globalThis.Audio=old;}
});

test('unavailable or rejected media never substitutes a voice or interrupts the result',async()=>{
 const old=globalThis.Audio,oldSynth=globalThis.speechSynthesis,created=[];
 let spoken=0,reject;
 globalThis.speechSynthesis={speak(){spoken++;},cancel(){spoken++;}};
 globalThis.Audio=class{
  constructor(){this.listeners={};this.paused=false;created.push(this);}
  addEventListener(e,fn){this.listeners[e]=fn;}
  play(){return new Promise((_,no)=>{reject=no;});}
  pause(){this.paused=true;}
 };
 try{
  assert.equal(playKoNarration(),true);let fail=reject;
  assert.equal(playKoNarration({boss:true}),true);fail(Error('stale rejected media'));
  await Promise.resolve();await Promise.resolve();assert.equal(created[1].paused,false);
  reject(Error('missing WAV'));await Promise.resolve();await Promise.resolve();
  assert.equal(created[1].paused,true);
  globalThis.Audio=class{constructor(){throw Error('audio unavailable');}};
  assert.equal(playKoNarration(),false);
  globalThis.Audio=undefined;assert.equal(playKoNarration(),false);
  assert.equal(spoken,0,'never replace the approved voice with synthesis');
 }finally{stopKoNarration();globalThis.Audio=old;globalThis.speechSynthesis=oldSynth;}
});
