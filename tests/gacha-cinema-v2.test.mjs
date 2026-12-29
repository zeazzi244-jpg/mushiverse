import test from 'node:test';import assert from 'node:assert/strict';import {resolveRevealDurationMs,revealTimeline} from '../js/gacha-cinema-v2.mjs';
test('07 presentation timing exact and independent of wallet/settlement',()=>{
 const rows=[['N',false,450],['R',false,450],['SR',false,800],['SSR',false,800],['N',true,1100],['R',true,1100],['SR',true,1800],['SSR',true,1800],['LR',true,2600]];
 for(const [rarity,isNew,ms] of rows){const card=Object.freeze({rarity,isNew});assert.equal(resolveRevealDurationMs(card),ms);assert.ok(revealTimeline(card).disclose<ms);}
 const alba=Object.freeze({rarity:'LR',name:'アルバセラフ',isNew:true,edition:3});assert.equal(resolveRevealDurationMs(alba),4200);assert.equal(revealTimeline(alba).freeze,350);assert.equal(revealTimeline(alba).disclose,1500);
});

test('LR freeze begins exactly 350 ms before visible reveal; neutral lower cards never freeze',()=>{
 for(const card of [{rarity:'LR',name:'LR'},{rarity:'LR',name:'アルバセラフ'}]){const p=revealTimeline(card);assert.equal(p.disclose-p.freezeAt,350);}
 assert.equal(revealTimeline({rarity:'SSR',isNew:true}).freeze,0);
});
