import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const battle=readFileSync(new URL('../battle-v2.html',import.meta.url),'utf8');
const art=battle.slice(battle.indexOf('function renderArt(id,card){'),battle.indexOf('function clearEffects()'));
function fixture(){
 const node={dataset:{},children:[],replaceChildren(...children){this.children=children}};
 const document={createElement(tag){return {tag,listeners:{},addEventListener(name,fn){this.listeners[name]=fn}}}};
 const render=runInNewContext(art+';renderArt',{el:()=>node,document,cardImage:c=>c.src??''});
 return {node,render};
}
test('2D card training shows original card art or visible name if an asset is missing',()=>{
 const {node,render}=fixture();
 render('trainingArt',{name:'昆虫A',rarity:'N',src:'/assets/cards/a.webp'});
 assert.equal(node.children[0].tag,'img');assert.equal(node.children[0].alt,'昆虫A');
 node.children[0].listeners.error();
 assert.equal(node.children[0].textContent,'昆虫A');
 render('trainingArt',{name:'昆虫B',rarity:'R'});
 assert.equal(node.children[0].className,'art-fallback');assert.equal(node.children[0].textContent,'昆虫B');
});
test('late failed image cannot overwrite a different selected card or recreate a GPU model',()=>{
 const {node,render}=fixture();
 render('trainingArt',{name:'甲虫A',rarity:'N',src:'/assets/cards/a.webp'});
 const prior=node.children[0];
 render('trainingArt',{name:'甲虫B',rarity:'SSR',src:'/assets/cards/b.webp'});
 prior.listeners.error();
 assert.equal(node.children[0].alt,'甲虫B');
 assert.doesNotMatch(art,/canvas|WebGL|activeBattleModels|createBattleModel/);
});
