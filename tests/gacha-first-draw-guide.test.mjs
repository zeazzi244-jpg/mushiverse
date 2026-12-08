import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync('www/index.html','utf8');
const script=readFileSync('www/js/gacha-first-draw.js','utf8');
function setup(){
  const calls=[];
  const node=()=>({attrs:{},events:{},children:[],replaceChildren(...n){this.children=n},
    append(...n){this.children.push(...n);},setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]},
    addEventListener(k,f){this.events[k]=f}});
  const root=node();
  const targets=Object.fromEntries(['mv77Draw','mv77Claim'].map(id=>[id,{disabled:false,
    focus(opts){calls.push([id,'focus',opts.preventScroll]);},scrollIntoView(opts){calls.push([id,'scroll',opts.block]);},
    click(){throw new Error('The tutorial must not claim, draw or purchase');}
  }]));
  const window={};
  const document={getElementById:id=>id==='mvFirstDrawGuide'?root:targets[id],createElement:node};
  runInNewContext(script,{window,document});
  return {root,targets,calls,render:window.mushiverseGachaFirstDraw.render};
}
const base={hasCard:false,claimed:false,needsCoins:true,locale:'ja'};

test('bundled gacha connects the first-draw guide to the existing saved-card and affordable-draw state',()=>{
  assert.match(html,/<section id="mvFirstDrawGuide"[^>]+hidden><\/section><div id="mv86GachaMount"/);
  assert.match(html,/href="css\/gacha-first-draw\.css"/);
  assert.match(html,/src="js\/gacha-first-draw\.js"/);
  assert.match(html,/mushiverseGachaFirstDraw\?\.render\(\{claimed,needsCoins,hasCard:cards\.some/);
  assert.match(html,/const cards=displayCards\(state\.cards\);\s*renderSingleDrawHint\(claimed,needsCoins\);\s*renderFirstDrawGuide\(claimed,needsCoins,cards\)/);
});
test('guide highlights the next step and only focuses existing actions',()=>{
  const app=setup();
  app.render(base);
  const [,list,status,button]=app.root.children;
  assert.equal(list.children[0].attrs['aria-current'],'step');
  assert.match(status.textContent,/購入は不要/);
  button.events.click();
  assert.deepEqual(app.calls,[['mv77Claim','scroll','center'],['mv77Claim','focus',true]]);
  app.render({...base,claimed:true});
  assert.match(status.textContent,/明日/);
  assert.equal(button.hidden,true);
  button.events.click();
  assert.equal(app.calls.length,2);
  app.render({...base,needsCoins:false});
  assert.equal(list.children[0].attrs['aria-current'],undefined);
  assert.equal(list.children[1].attrs['aria-current'],'step');
  assert.match(status.textContent,/図鑑/);
  assert.equal(button.hidden,false);
  app.targets.mv77Draw.disabled=true;
  button.events.click();
  assert.equal(app.calls.length,2);
  app.targets.mv77Draw.disabled=false;
  button.events.click();
  assert.deepEqual(app.calls.at(-1),['mv77Draw','focus',true]);
});
test('guide hides after collecting a card, reopens for a beginner and localizes in all eight languages',()=>{
  const app=setup();
  app.render({...base,hasCard:true});
  assert.equal(app.root.hidden,true);
  assert.equal(app.root.children.length,0);
  const titles=new Set();
  for(const locale of ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de']){
    app.render({...base,locale,needsCoins:false});
    assert.equal(app.root.hidden,false);
    assert.equal(app.root.lang,locale);
    const [title,list,status,button]=app.root.children;
    assert.ok([title,...list.children,status,button].every(node=>node.textContent.length>2));
    titles.add(status.textContent);
  }
  assert.equal(titles.size,8);
  const action=app.root.children[3];
  app.render({...base,hasCard:true});
  action.events.click();
  assert.equal(app.calls.length,0);
  app.render({...base,needsCoins:false,locale:'de'});
  assert.equal(app.root.hidden,false);
  action.events.click();
  assert.deepEqual(app.calls.at(-1),['mv77Draw','focus',true]);
});
