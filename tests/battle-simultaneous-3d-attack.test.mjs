import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const html=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
const source=html.slice(html.indexOf('function playEffects(dealt,taken,special,rarity){'),html.indexOf('let ownedCards=[]'));
function effects(dealt,taken,special=false,rarity='SSR'){
 const classes=new Set(),arena={classList:{add:(...items)=>items.forEach(x=>classes.add(x))},dataset:{},offsetWidth:0};
 const fn=runInNewContext(source+';playEffects',{el:()=>arena,clearEffects(){},setTimeout(){},effectTimer:null,window:{mushiverseAttackStyleFor:()=> 'charge'},current:()=>({}),signature:()=>({motion:'thunder'})});
 fn(dealt,taken,special,rarity);return classes;
}
test('legacy simultaneous damage retains both 2D attack/hit courses, not removed 3D animation',()=>{
 assert.deepEqual(effects(10,8),new Set(['attack-by-player','hit-enemy','attack-by-enemy','hit-player']));
});
test('enemy-only damage and special 2D effects remain correctly sided',()=>{
 assert.deepEqual(effects(0,8),new Set(['attack-by-enemy','hit-player']));
 assert.deepEqual(effects(40,0,true,'LR'),new Set(['attack-by-player','hit-enemy','special-effect','mv-special-impact','platinum']));
});
