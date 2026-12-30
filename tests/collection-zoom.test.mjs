import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

test('collection artwork zoom and close controls work in all eight languages', () => {
  const html=readFileSync('www/index.html','utf8');
  const start=html.indexOf('function detail(name,rarity,count,number,opener)');
  const helperStart=html.indexOf('function combatCardMap()');
  const helperEnd=html.indexOf('let previousCollector;',helperStart);
  assert.ok(helperStart>=0&&helperEnd>helperStart);
  const script=html.slice(helperStart,helperEnd)+html.slice(start,html.indexOf('let galleryObserver;',start));
  const dictionary=readFileSync('www/js/collection-language.js','utf8');
  for(const lang of ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de']){
   const elements=new Map();
   let focused; const opener={isConnected:true,focus(){focused='opener'}};
   const replacement={dataset:{cardName:'テスト'},focus(){focused='replacement'}};
   elements.set('mv90CardList',{querySelectorAll:()=>[replacement]});
   elements.set('mv90Search',{focus(){focused='search'}});
   const createElement=tag=>({
    tag,children:[],attrs:{},dataset:{},setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]},
    append(...c){this.children.push(...c)},replaceChildren(){this.children=[]},
    showModal(){this.open=true},close(){this.open=false;this.onclose?.()},addEventListener(){},focus(){}
   });
   const window={mushiverseCollectionTools:{readFavorites:()=>new Set()},mushiverseCardArt:()=>createElement('div')};
   const document={createElement,body:{append(el){elements.set(el.id,el)}}};
   runInNewContext(dictionary+readFileSync('www/js/battle-card-strength.js','utf8')+script+'\ndetail("テスト","SR",0,27,opener)',{window,document,$:id=>elements.get(id),copy:()=>window.mushiverseCollectionLanguage.forLocale(lang),favoritesKey:()=>'fixture',localStorage:{},opener,emojiFor:()=>''});
   const dialog=elements.get('mv90Dialog');
   const art=dialog.children.find(n=>n.className==='mv90ArtZoom');
   assert.equal(dialog.lang,lang);
   assert.equal(dialog.attrs['aria-describedby'],'mv90DialogSummary');
   assert.equal(dialog.children[2].id,'mv90DialogSummary');
   assert.match(dialog.children[2].textContent,/No\.027/);
   assert.equal(art.dataset.owned,'false');
   assert.ok(dialog.children.find(n=>n.className==='mv90PowerPanel'));
   assert.ok(art.attrs['aria-label']);
   assert.equal(art.attrs['aria-pressed'],'false');
   const initialLabel=art.attrs['aria-label'];
   const hint=art.children.find(n=>n.className==='mv90ZoomHint');
   assert.equal(hint.textContent,initialLabel);
   for(let i=0;i<3;i++){
    art.onclick();assert.equal(art.attrs['aria-pressed'],'true');
    assert.notEqual(art.attrs['aria-label'],initialLabel);
    assert.equal(hint.textContent,art.attrs['aria-label']);
    art.onclick();assert.equal(art.attrs['aria-pressed'],'false');
    assert.equal(art.attrs['aria-label'],initialLabel);
    assert.equal(hint.textContent,initialLabel);
   }
   dialog.children[0].onclick();assert.equal(dialog.open,false);
   assert.equal(focused,'opener');
   opener.isConnected=false;dialog.onclose();assert.equal(focused,'replacement');
   elements.delete('mv90CardList');dialog.onclose();assert.equal(focused,'search');
  }
});
