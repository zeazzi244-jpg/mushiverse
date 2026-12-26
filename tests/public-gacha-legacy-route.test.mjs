import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

test('real shipped legacy pick reaches SR at 30/60/90 and SSR at 100, not the account ledger',()=>{
 const html=readFileSync('www/index.html','utf8');
 const pick=html.slice(html.indexOf('function pick(){'),html.indexOf('function draw(n){'));
 assert.match(pick,/function pick\(\)/);
 const state={srPity:0,ssrPity:0};
 const pools=Object.fromEntries(['N','R','SR','SSR'].map(t=>[t,[[t,null,null,t]]]));
 const cards=runInNewContext(pick+';Array.from({length:100},pick)',{state,pools,Math:{floor:Math.floor,random:()=>0.9},Date});
 assert.deepEqual(Array.from(cards,(c,i)=>[i+1,c.rarity]).filter(([,tier])=>tier!=='N'),[[30,'SR'],[60,'SR'],[90,'SR'],[100,'SSR']]);
 assert.equal(state.srPity,0);assert.equal(state.ssrPity,0);
 assert.match(html,/端末ガチャのみ：SR以上確定まであと/);
});
