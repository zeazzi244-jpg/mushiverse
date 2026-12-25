import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {signatureFor} from '../js/battle-special-signatures.mjs';
const sfx=readFileSync(new URL('../js/battle-sfx.mjs',import.meta.url),'utf8');
const page=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
test('each original signature motion has a distinct synthesized sound cue',()=>{
 for(const motion of ['thunder','slash','quake','cyclone','flare','starlight']){
  assert.ok(sfx.includes("kind==='special-"+motion+"'"),motion);
 }
});
test('special sound plays at impact, not before reveal',()=>{
 assert.match(page,/playCue\(special\?'special-'\+signature\(p\)\.motion:/);
 const start=page.indexOf('function resolve(');
 const resolve=page.slice(start,page.indexOf("document.querySelectorAll('[data-move]')",start));
 const reveal=resolve.indexOf("playCue('rps-reveal')"),impact=resolve.indexOf("impactTimer=setTimeout"),sound=resolve.indexOf("playCue(special?'special-'+signature(p).motion:");
 assert.ok(reveal>=0&&impact>reveal&&sound>impact);
});
test('signature names and sound identifiers remain stable for each card',()=>{
 const a=signatureFor({name:'双隆角ヴァルト'});
 assert.equal(signatureFor({name:'双隆角ヴァルト'}).motion,a.motion);
 assert.ok(sfx.includes("kind==='special-"+a.motion+"'"));
});
