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
