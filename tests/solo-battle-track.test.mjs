import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createSoloBattleTrack,SOLO_BATTLE_TRACK} from '../js/solo-battle-track.mjs';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function setup({reject=false}={}){
 const player={paused:true,currentTime:0,plays:0,pauses:0,
  play(){this.plays++;if(reject&&this.plays===1)return Promise.reject(Error('gesture required'));this.paused=false;return Promise.resolve();},
  pause(){this.pauses++;this.paused=true;}};
 let builds=0;let source;
 const c=createSoloBattleTrack({factory:src=>{builds++;source=src;return player},volume:()=>.5});
 return {c,player,builds:()=>builds,source:()=>source};
}
test('one local selected track loops; repeated hand taps do not restart it',async()=>{
 const t=setup();t.c.start();t.c.start();await flush();t.c.start();
 assert.equal(t.builds(),1);assert.equal(t.player.plays,1);assert.equal(t.source(),SOLO_BATTLE_TRACK);assert.equal(t.player.loop,true);assert.equal(t.player.volume,.5);
 t.player.currentTime=12;t.c.stop();assert.equal(t.player.paused,true);assert.equal(t.player.currentTime,12);
 t.c.start();await flush();assert.equal(t.player.plays,2);t.c.stop({reset:true});assert.equal(t.player.currentTime,0);
});
test('blocked playback can retry on next gesture without breaking the battle',async()=>{
 const t=setup({reject:true});t.c.start();await flush();assert.equal(t.player.paused,true);t.c.start();await flush();assert.equal(t.player.plays,2);assert.equal(t.player.paused,false);
 t.c.stop();assert.equal(t.player.paused,true);
});
test('offline bundle includes exact owner-selected MP3 and independent gacha song',()=>{
 const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
 const path='assets/audio/battle-mindgame-heavy-bass.mp3';
 assert.equal(hash(path),'4a2856fa2b2977695278657feda3e4932ce6a52a7725df877965a14503a1b4cc');
 assert.equal(hash('www/'+path),hash(path));assert.equal(hash('www/assets/audio/gacha-bubble-pop.mp3'),hash('assets/audio/gacha-bubble-pop.mp3'));
});
test('zero volume does not call play even when iOS ignores the element volume property',async()=>{
 let plays=0;const media={paused:true,play(){plays++;return Promise.resolve()},pause(){}};
 Object.defineProperty(media,'volume',{set(){throw new Error('not supported')}});
 const track=createSoloBattleTrack({factory:()=>media,volume:()=>0});track.start();await flush();
 assert.equal(plays,0);
});
test('a late play promise after close cannot revive muted audio',async()=>{
 let finish,pauses=0;const media={paused:true,play(){return new Promise(resolve=>{finish=()=>{this.paused=false;resolve()}})},pause(){this.paused=true;pauses++}};
 const track=createSoloBattleTrack({factory:()=>media});track.start();track.stop({reset:true});finish();await flush();
 assert.equal(media.paused,true);assert.ok(pauses>=2);
});
