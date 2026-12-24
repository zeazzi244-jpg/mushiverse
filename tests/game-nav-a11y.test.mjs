import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

test('four game controls follow visual/reading order with current page and modal state; click handlers preserved',()=>{
 const b=(id,tab,hidden=false)=>({id,dataset:{tab},hidden,attrs:{},click(){return id||tab;},setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];}});
 const old=b('old','home',true),battle=b('mvBattleNav'),gacha=b('','gacha'),cards=b('','collection'),home=b('','profile');
 const nav={nodes:[old,battle,gacha,cards,home],querySelector(s){return s==='#mvBattleNav'?battle:this.nodes.find(n=>s===('[data-tab="'+n.dataset.tab+'"]'));},append(button){this.nodes=this.nodes.filter(n=>n!==button);this.nodes.push(button);}};
 const document={readyState:'complete',body:{dataset:{screen:'profile',gameMode:'gacha-battle'}},querySelector:()=>nav};
 const observers=[];
 runInNewContext(readFileSync(new URL('../js/game-nav-a11y.js',import.meta.url),'utf8'),{document,MutationObserver:class{constructor(fn){observers.push(fn);}observe(){}}});
 assert.deepEqual(nav.nodes.filter(n=>!n.hidden),[home,battle,gacha,cards]);assert.equal(home.attrs['aria-current'],'page');assert.equal(battle.attrs['aria-haspopup'],'dialog');
 assert.equal(battle.click(),'mvBattleNav');
 document.body.dataset.screen='gacha';observers[0]();assert.equal(gacha.attrs['aria-current'],'page');assert.equal(home.attrs['aria-current'],undefined);
 document.body.dataset.screen='collection';observers[0]();assert.equal(cards.attrs['aria-current'],'page');assert.equal(gacha.attrs['aria-current'],undefined);
});
test('release entry includes the a11y navigation and suppresses obsolete duplicate CSS labels',()=>{
 const html=readFileSync('index.html','utf8'),css=readFileSync('css/game-nav-a11y.css','utf8');
 assert.match(html,/src="js\/game-nav-a11y\.js"/);
 assert.match(html,/href="css\/game-nav-a11y\.css"/);
 assert.match(css,/nav\.nav>button::after\{content:none!important;display:none!important\}/);
 assert.match(css,/min-height:56px!important/);
});
