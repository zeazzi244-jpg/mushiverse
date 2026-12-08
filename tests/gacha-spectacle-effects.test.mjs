import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync('www/js/gacha-spectacle-effects.js','utf8');
function reveal(tiers,{eco=false,reduced=false}={}){
  const classes=(values=[])=>{
    const set=new Set(values);
    return {contains:v=>set.has(v),toggle(v,on){if(on)set.add(v);else set.delete(v);}};
  };
  const node=()=>({classList:classes(),dataset:{},style:{setProperty(){}},setAttribute(){},
    getAttribute(){},getClientRects:()=>[{}],addEventListener(){},append(){},prepend(){}});
  const stage=node(), results=node(), overlay=node(), effects=[];
  overlay.querySelector=sel=>sel==='.mv88Stage'?stage:sel==='.mv88Results'?results:null;
  overlay.querySelectorAll=()=>[];
  overlay.append=effect=>effects.push(effect);
  const cards=tiers.map(tier=>({...node(),classList:classes(['mv88Card-'+tier]),querySelector:()=>null}));
  results.querySelectorAll=()=>cards;
  const body={classList:classes(eco?['mvGachaEco']:[])};
  const document={body,head:node(),createElement:node,readyState:'complete',
    getElementById:id=>id==='mv88Reveal'?overlay:null,addEventListener(){}};
  class MutationObserver{constructor(fn){this.fn=fn;}observe(){}}
  const window={matchMedia:()=>({matches:reduced}),getComputedStyle:()=>({visibility:'visible'}),
    addEventListener(){},setTimeout(){}};
  runInNewContext(source,{document,window,MutationObserver});
  return effects;
}

test('a revealed SSR gets one cosmetic crown burst in single and multiple draws',()=>{
  for(const tiers of [['SSR'],['N','SR','SSR','R','SSR']]){
    const effects=reveal(tiers);
    assert.equal(effects.length,1);
    assert.equal(effects[0].dataset.tier,'SSR');
  }
  assert.equal(reveal(['N','SR'])[0].dataset.tier,undefined);
  assert.deepEqual(reveal([]),[]);
});

test('the crown is suppressed under system motion reduction and app eco mode',()=>{
  assert.deepEqual(reveal(['SSR'],{eco:true}),[]);
  assert.deepEqual(reveal(['SSR'],{reduced:true}),[]);
  assert.match(source,/mvGachaEco,.forceReduce[^\n]+mvSpectacleBurst\)\{display:none\}/);
});
