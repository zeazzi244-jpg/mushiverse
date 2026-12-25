import assert from 'node:assert/strict';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {readFileSync,existsSync} from 'node:fs';
const code=readFileSync('js/gacha-confirm-mechanism.js','utf8');
function fixture(){
 const node=()=>({className:'',dataset:{},children:[],isConnected:false,hidden:false,
  setAttribute(k,v){this[k]=v},append(...items){this.children.push(...items)}});
 const body=node(),flags=new Set();body.classList={contains:v=>flags.has(v)};
 const doc={hidden:false,body,createElement:node};
 let reduced=false;
 const window={matchMedia:()=>({matches:reduced})};
 runInNewContext(code,{window,document:doc});
 return {window,doc,flags,reduce:()=>{reduced=true}};
}
test('mechanical role recognizes only SSR and LR, never a lower rarity or unknown value',()=>{
 const {window}=fixture();
 for(const tier of ['N','R','SR','charge','neutral','ssr',null])assert.equal(window.mushiverseCreateConfirmMechanism(tier),null);
 for(const tier of ['SSR','LR']){
  const role=window.mushiverseCreateConfirmMechanism(tier);
  assert.equal(role.dataset.confirmTier,tier);assert.equal(role.hidden,true);
  assert.equal(role['aria-hidden'],'true');assert.equal(role.children.length,4);
  assert.equal(role.children.at(-1).children[0].textContent,tier);
 }
});
test('role activation is connected, visible, single-shot and reduced-motion safe',()=>{
 const f=fixture(),role=f.window.mushiverseCreateConfirmMechanism('SSR');
 assert.equal(f.window.mushiverseOpenConfirmMechanism(role),false);
 role.isConnected=true;f.doc.hidden=true;
 assert.equal(f.window.mushiverseOpenConfirmMechanism(role),false);
 f.doc.hidden=false;f.flags.add('forceReduce');
 assert.equal(f.window.mushiverseOpenConfirmMechanism(role),false);
 f.flags.clear();assert.equal(f.window.mushiverseOpenConfirmMechanism(role),true);
 assert.equal(role.hidden,false);assert.equal(f.window.mushiverseOpenConfirmMechanism(role),false);
 const q=fixture(),next=q.window.mushiverseCreateConfirmMechanism('LR');next.isConnected=true;q.reduce();
 assert.equal(q.window.mushiverseOpenConfirmMechanism(next),false);
});
test('component assets are local, decorative, and contain no wallet or draw logic',()=>{
 const css=readFileSync('assets/gacha/confirm-mechanism.css','utf8');
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/data-confirm-tier=LR/);
 for(const asset of ['confirm-mechanism-wing.svg','confirm-mechanism-core.svg']){
  assert.ok(existsSync('www/assets/gacha/'+asset));
  const svg=readFileSync('www/assets/gacha/'+asset,'utf8');assert.doesNotMatch(svg,/<script|href=|<image/i);
 }
 assert.doesNotMatch(code,/Math\.random|localStorage|state\.coins|state\.cards|\.invoke\(/);
});
