import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const head=readFileSync('www/index.html','utf8');
const source=readFileSync('www/js/collector-showcase.js','utf8');
function fixture(){
  const storageData=new Map(), opened=[];
  const storage={getItem:key=>storageData.get(key),setItem:(key,value)=>storageData.set(key,value)};
  const create=tag=>({tag,dataset:{},children:[],attrs:{},
    append(...items){this.children.push(...items);},replaceChildren(...items){this.children=items;},
    querySelector(sel){return this.children.find(child=>'.'+child.className===sel);},
    setAttribute(key,value){this.attrs[key]=value;},addEventListener(_,handler){this.click=handler;}
  });
  const document={createElement:create};
  const window={user:{id:'a'},mushiverseCardArt:()=>create('img')};
  runInNewContext(source,{document,window});
  return {host:create('article'),api:window.mushiverseCollectorShowcase,window,storage,storageData,opened};
}
test('only unique canonical cards count; foreign entries, duplicates and unowned favorites do not decorate',()=>{
  const {api}=fixture();
  const canonical=[['A','N'],['B','R'],['C','SSR'],['D','SR']];
  const cards=[{name:'A',rarity:'SSR'},{name:'A'},{name:'B'},{name:'アルバセラフ',rarity:'LR'}];
  const data=api.summarize(canonical,cards,new Set(['A','C','アルバセラフ']));
  assert.deepEqual([data.count,data.total,data.tier,data.title,data.achieved],[2,4,'R',1,1]);
  assert.deepEqual(Array.from(data.favoriteCards,c=>c.name),['A']);
  assert.match(api.unlockLabel(data,'ja'),/1種/);
  assert.match(api.catalogueLabel(data,'ja'),/森の観察者.*実績 1 \/ 2/);
  const max=api.summarize(canonical,canonical.map(([name])=>({name})),new Set(['A','B','C','D']));
  assert.equal(max.title,4);
  assert.equal(max.tier,'SSR');
  assert.deepEqual(Array.from(max.favoriteCards,c=>c.name),['C','D','B']);
  assert.match(api.unlockLabel(max,'en'),/Complete the catalogue/);
});
test('favorite showcase is off initially, private by current account, and opens only an owned favorite',()=>{
  const {api,host,window,storage,storageData,opened}=fixture();
  const data=api.summarize([['A','N'],['B','SSR']],[{name:'B'}],new Set(['A','B']));
  const paint=(lang='ja')=>api.renderProfile(host,data,lang,storage,window.user.id,card=>opened.push(card.name));
  paint();
  const detail=host.children[0];
  assert.equal(detail.dataset.tier,'SSR');
  assert.equal(detail.children.at(-1).hidden,true);
  assert.match(detail.children[1].textContent,/森の観察者/);
  const toggle=detail.children.at(-2);
  paint();
  assert.equal(detail.children.at(-2),toggle,'unchanged progress must retain DOM focus');
  toggle.click();
  assert.equal(toggle.attrs['aria-pressed'],'true');
  assert.equal(storageData.get('mushiverse-show-favorites:user:a'),'true');
  const favorite=detail.children.at(-1).children[0];
  assert.equal(favorite.dataset.tier,'SSR');
  favorite.click();
  assert.deepEqual(opened,['B']);
  window.user={id:'b'};
  toggle.click();
  assert.equal(storageData.has('mushiverse-show-favorites:user:b'),false);
  paint('en');
  assert.equal(detail.children.at(-1).hidden,true);
  assert.equal(detail.children[0].textContent,'Collector achievements');
});
test('eight languages show achievements; index refreshes presentation on confirmed draw, account and locale',()=>{
  const {api,host,storage}=fixture();
  const data=api.summarize([['A','N']],[{name:'A'}],new Set());
  const titles=[];
  for(const lang of ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de']){
    api.renderProfile(host,data,lang,storage,'a');
    assert.equal(host.children[0].lang,lang);
    titles.push(host.children[0].children[0].textContent);
    assert.ok(api.unlockLabel(data,lang));
  }
  assert.equal(titles[3],titles[4]); // These characters are identical in both Chinese writing systems.
  assert.equal(new Set(titles).size,7);
  assert.match(head,/<script src="js\/collector-showcase\.js"><\/script>/);
  assert.match(head,/showcase\.renderProfile\(\$\('mv86ProfileCard'\)/);
  assert.match(head,/showcase\.catalogueLabel\(showcase\.summarize\(species,cards,favorites\),lang\)/);
  assert.match(head,/for\(const event of \['mushiverse:gacha-drawn','mushiverse:profile-account'\]\)/);
});

test('rarity sets use canonical rarity and unique ownership; only complete nonempty sets earn badges',()=>{
  const {api,host,storage,storageData}=fixture();
  const canonical=[['A','N'],['A','SSR'],['B','N'],['C','R'],['D','SSR'],['L','LR']];
  const data=api.summarize(canonical,[{name:'A',rarity:'SSR'},{name:'A'},{name:'C'},{name:'L'},{name:'foreign'}],new Set());
  assert.deepEqual(Array.from(data.raritySets,({rarity,count,total})=>[rarity,count,total]),[
    ['N',1,2],['R',1,1],['SSR',0,1]
  ]);
  const localized=new Set();
  for(const locale of ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de']){
    api.renderProfile(host,data,locale,storage,'a');
    const panel=host.children[0];
    const details=panel.children.filter(child=>child.tag==='details').at(-1);
    localized.add(details.children[0].textContent);
    assert.deepEqual(details.children[1].children.map(row=>row.children.length),[1,2,1]);
    const badge=details.children[1].children[1].children[1];
    assert.equal(badge.className,'mvCollectorSetBadge');
    assert.match(badge.textContent,/^✓ .*R/);
  }
  assert.equal(localized.size,8);
  assert.equal(storageData.size,0);
});
