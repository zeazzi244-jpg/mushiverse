import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

test('the LR guide opens from its card, localizes, zooms and navigates to the owner catalogue',()=>{
  const events=new Map();
  const html=readFileSync('www/index.html','utf8');
  for(const id of ['collection','gacha','profile']) {
    const offset=html.indexOf('id="'+id+'"');
    assert.ok(offset>=0);
    assert.match(html.slice(offset,offset+6000),/data-mv-alba-guide-open/u);
  }
  const nodes=['subtitle','rarity','limit','lore','close','catalogue','zoom','art'];
  let focus, calls=0, lang='ja';
  function node(name){
    return {dataset:{albaGuide:name},isConnected:true,
      addEventListener(type,fn){this[type]=fn},setAttribute(k,v){this[k]=v;},focus(){focus=this}};
  }
  const controls=Object.fromEntries(nodes.map(n=>[n,node(n)])),launcher=node('launch'), summary=node('summary');
  const tab={click(){calls++;}};
  const entry={querySelector:()=>summary,scrollIntoView(){}};
  const dialog={...node('dialog'),querySelectorAll:()=>Object.values(controls),
    showModal(){this.open=true;},close(){this.open=false;this.closeEvent();},
    addEventListener(event,fn){this[event+'Event']=fn;}};
  const document={getElementById:()=>dialog,querySelectorAll:()=>[launcher],
    querySelector:q=>q.startsWith('nav')?tab:entry,addEventListener:(e,fn)=>events.set(e,fn)};
  let renders=0,reads=0;
  const window={mushiverseAlbaStock:{render(){renders++;},refresh(){reads++;}},addEventListener(){}};
  runInNewContext(readFileSync('www/js/alba-seraph-guide.js','utf8'),{document,window,globalPreferredLanguage:()=>lang});
  assert.match(launcher.textContent,/伝承/);
  launcher.click();
  assert.equal(dialog.open,true);
  assert.equal(focus,controls.close);
  assert.equal(renders,1);
  assert.equal(reads,1);
  controls.zoom.click();
  assert.equal(dialog.dataset.zoom,'true');
  assert.equal(controls.zoom['aria-pressed'],'true');
  for(const l of ['en','ko','zh-Hans','zh-Hant','es','fr','de']){
    lang=l;
    events.get('mushiverse:language-changed')();
    assert.equal(dialog.lang,l);
    assert.ok(controls.lore.textContent.length>25);
  }
  controls.art.click();
  assert.equal(dialog.dataset.zoom,'false');
  assert.equal(controls.zoom['aria-pressed'],'false');
  assert.equal(focus,controls.zoom);
  controls.zoom.click();
  controls.close.click();
  assert.equal(focus,launcher);
  assert.equal(dialog.dataset.zoom,'false');
  launcher.click();
  controls.catalogue.click();
  assert.equal(dialog.open,false);
  assert.equal(entry.open,true);
  assert.equal(calls,1);
  assert.equal(focus,summary);
});
