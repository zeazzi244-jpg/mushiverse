import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync('js/duel-sound.js','utf8');
test('Battle audio is opt-in, honors mute, and releases contexts and timers on background',()=>{
 let opened=0,closed=0,active=0,hidden,hidePage;
 const focus=[],prefs=new Map();
 const window={addEventListener(name,fn){if(name==='pagehide')hidePage=fn},AudioContext:class{
  constructor(){opened++;this.currentTime=0} resume(){return Promise.resolve()} close(){closed++;return Promise.resolve()}
  createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}}}
  createOscillator(){return {frequency:{},connect(){},start(){},stop(){}}}
 }};
 const document={hidden:false,addEventListener(name,fn){if(name==='visibilitychange')hidden=fn},dispatchEvent:event=>focus.push(event.detail)};
 runInNewContext(source,{window,document,localStorage:{getItem:k=>prefs.get(k)??null},setInterval(){active=1;return 1},
  clearInterval(){active=0},clearTimeout(){},CustomEvent:class{constructor(name,args){this.detail=args.detail}}});
 const audio=window.mushiverseDuelSound;
 assert.equal(opened,0);
 prefs.set('mushiverse-gacha-mute','true');audio.start();assert.equal(opened,0);
 prefs.clear();audio.start();audio.start();assert.equal(opened,1);assert.equal(active,1);
 document.hidden=true;hidden();assert.equal(closed,1);assert.equal(active,0);
 audio.start();assert.equal(opened,1);document.hidden=false;
 audio.start();hidePage();assert.deepEqual(focus,[true,false,true,false]);assert.equal(closed,2);
});
test('win and loss use distinct, terminating musical phrases',()=>{
  let scheduled, interval, notes=[];
  const window={addEventListener(){},AudioContext:class{
    currentTime=0;
    resume(){return Promise.resolve()}
    close(){return Promise.resolve()}
    createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}}}
    createOscillator(){return {frequency:{},connect(){},start(){notes.push(this.frequency.value)},stop(){}}}
  }};
  const doc={hidden:false,addEventListener(){},dispatchEvent(){}};
  runInNewContext(source,{window,document:doc,localStorage:{getItem:()=>null},
    clearTimeout(){scheduled=null},setTimeout(fn){scheduled=fn;return 1},
    setInterval(fn){interval=fn;return 1},clearInterval(){interval=null},CustomEvent:class{}});
  const audio=window.mushiverseDuelSound;
  audio.start();notes=[];
  audio.cue(true,false,true);
  assert.deepEqual(notes,[392,494,587,784]);
  assert.equal(interval,null);
  scheduled();
  audio.start();notes=[];
  audio.cue(false,false,true);
  assert.deepEqual(notes,[349,294,233,175]);
  assert.equal(interval,null);
});
