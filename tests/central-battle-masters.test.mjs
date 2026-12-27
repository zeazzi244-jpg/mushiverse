import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('independent battle music/effects masters, exact grant, lesson, battle, crisis and victory cues',async()=>{
 const stored=new Map(),calls=[],notes=[];
 const p=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(){},cancelScheduledValues(){}});
 const node=()=>({connect(output){return output},disconnect(){}});
 class Context {
  constructor(){this.state='running';this.currentTime=1;this.destination={};}
  createGain(){return {...node(),gain:p()};}
  createOscillator(){return {...node(),frequency:p(),start(){notes.push(1)},stop(){}};}
  suspend(){this.state='suspended';return Promise.resolve();}
 }
 const storage={getItem:key=>stored.get(key)??null,setItem:(key,value)=>stored.set(key,value)};
 globalThis.document={hidden:false};
 globalThis.window={localStorage:storage,AudioContext:Context,Capacitor:{isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{MushiverseBattleMusic:{
  play:async args=>{calls.push(['play',args.mode]);return {playing:true}},
  stop:async()=>{calls.push(['stop']);return {ok:true}}
 }}}};
 const audio=await import('../js/battle-sfx.mjs');
 try{
  stored.set('mushiverse-global-bgm-enabled-v1','false');
  assert.equal(audio.battleMusicEnabled(),false);assert.equal(audio.battleEffectsEnabled(),true);
  audio.startBattleMusic(undefined,{intro:true});assert.equal(calls.length,0);
  audio.battleSfx('win');assert.equal(notes.length,4,'approved distinct victory effect stays audible');
  stored.set('mushiverse-global-sfx-enabled-v1','false');
  stored.set('mushiverse-global-bgm-enabled-v1','true');
  audio.stopBattleEffects();
  audio.battleSfx('win');assert.equal(notes.length,4,'effect master suppresses victory after mute');
  for(const [mode,options] of [['intro',{intro:true}],['selection',{selection:true}],['normal',{}],['crisis',{crisis:true}]]){
   audio.startBattleMusic(undefined,options);await Promise.resolve();assert.deepEqual(calls.at(-1),['play',mode]);
   assert.equal(audio.battleEffectsEnabled(),false);assert.equal(audio.battleMusicEnabled(),true);
  }
  stored.set('mushiverse-global-bgm-enabled-v1','false');audio.stopBattleMusic();
  assert.equal(audio.battleAudioEnabled(),false);assert.deepEqual(calls.at(-1),['stop']);
 }finally{audio.stopBattleSfx();delete globalThis.document;delete globalThis.window;}
 const swift=readFileSync('ios/App/App/MushiverseBridgeViewController.swift','utf8');
 assert.ok(swift.includes('"intro": Track(file: "mushiverse-iron-vault.mp3", bytes: 1281546'));
});
