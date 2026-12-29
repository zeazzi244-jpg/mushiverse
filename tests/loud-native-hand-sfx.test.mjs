import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
let serial=0;
async function fixture({native=true,respond=()=>Promise.resolve({playing:true})}={}){
 const calls=[],stops=[],peaks=[],oscillators=[];
 const map=new Map();
 const localStorage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,String(value))};
 const plugin={play:async()=>({playing:true}),stop:async()=>{},playHand:args=>{calls.push(args);return respond(args)},stopHand:async args=>{stops.push(args)}};
 class FakeAudio {
  state='running';currentTime=0;destination={};
  createOscillator(){
   const osc={type:null,frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){},start(){},stop(){}};
   oscillators.push(osc);return osc;
  }
  createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(value){peaks.push(value)}},connect(){},disconnect(){}}}
  suspend(){this.state='suspended';return Promise.resolve()}
 }
 globalThis.window={localStorage,AudioContext:FakeAudio,Capacitor:native?{isNativePlatform:()=>true,getPlatform:()=> 'ios',isPluginAvailable:()=>true,Plugins:{MushiverseBattleMusic:plugin}}:undefined};
 globalThis.document={hidden:false};
 const mod=await import('../js/battle-sfx.mjs?native-hand-test='+ ++serial);
 return {mod,calls,stops,peaks,oscillators,map};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test('all three manual hand cues select exactly one loud native signal and no WebAudio duplicate',async()=>{
 const f=await fixture();
 for(const kind of ['rps-rock','rps-scissors','rps-paper']){f.mod.battleSfx(kind);await settle()}
 assert.deepEqual(f.calls.map(x=>x.kind),['rps-rock','rps-scissors','rps-paper']);
 assert.ok(f.calls.every(x=>x.volume===1));
 assert.ok(f.calls[2].command>f.calls[1].command&&f.calls[1].command>f.calls[0].command);
 assert.equal(f.oscillators.length,0);
 f.mod.stopBattleEffects();await settle();assert.equal(f.stops.length,1);assert.ok(f.stops[0].command>f.calls[2].command);
});
test('lower user-selected battle volume remains proportional, not forced to maximum',async()=>{
 const f=await fixture();
 f.map.set('mushiverse-battle-volume','0.25');
 f.mod.battleSfx('rps-paper');await settle();
 assert.ok(Math.abs(f.calls[0].volume-.335)<1e-9);
});
test('global SFX off, local battle mute, hidden document all prohibit native hand cues',async()=>{
 const f=await fixture();
 f.map.set('mushiverse-global-sfx-enabled-v1','false');f.mod.battleSfx('rps-rock');
 f.map.delete('mushiverse-global-sfx-enabled-v1');f.map.set('mushiverse-battle-mute','true');f.mod.battleSfx('rps-scissors');
 f.map.delete('mushiverse-battle-mute');document.hidden=true;f.mod.battleSfx('rps-paper');
 assert.equal(f.calls.length,0);assert.equal(f.oscillators.length,0);
});
test('native rejection falls back once to bounded louder web transients',async()=>{
 const f=await fixture({respond:()=>Promise.reject(Error('unavailable'))});
 f.mod.battleSfx('rps-rock');await settle();
 assert.equal(f.calls.length,1);assert.equal(f.oscillators.length,2);
 assert.ok(Math.max(...f.peaks)>=.39&&Math.max(...f.peaks)<=.40);
});
test('a superseded tap or muted pending native fallback stays silent',async()=>{
 const pending=[];
 const f=await fixture({respond:()=>new Promise(resolve=>pending.push(resolve))});
 f.mod.battleSfx('rps-rock');f.mod.battleSfx('rps-scissors');pending[0]({playing:false});await settle();
 assert.equal(f.oscillators.length,0);
 f.mod.stopBattleEffects();pending[1]({playing:false});await settle();
 assert.equal(f.oscillators.length,0);
});
test('older and nonnative app still play the three distinct WebAudio cues within headroom',async()=>{
 const f=await fixture({native:false});
 for(const kind of ['rps-rock','rps-scissors','rps-paper'])f.mod.battleSfx(kind);
 assert.equal(f.calls.length,0);assert.equal(f.oscillators.length,6);assert.ok(Math.max(...f.peaks)<=.40);
});
test('native plugin has dedicated hand player, command guards, peak limit, duck and interrupt cleanup',()=>{
 const s=readFileSync('ios/App/App/MushiverseBridgeViewController.swift','utf8');
 const b=s.slice(s.indexOf('@objc(MushiverseBattleMusicPlugin)'),s.indexOf('// Dedicated screen BGM.'));
 for(const check of [/CAPPluginMethod\(name: "playHand"/,/CAPPluginMethod\(name: "stopHand"/,/var handPlayer: AVAudioPlayer\?/,/command > self.lastHandCommand/,/AVAudioPlayer\(data: wave\)/,/sample \/ peak \* 0\.92 \* 32767/,/self.duckPlayer\(seconds: 0\.24, depth: 0\.15\)/,/self\?\.stopHandPlayer\(\)/]){
  assert.match(b,check);
 }
});
