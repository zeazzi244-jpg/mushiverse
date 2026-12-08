import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync, existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const normal = {card_id:1, rarity:'N'};
const legendary = edition => ({card_id:101, rarity:'LR', edition});
const receipt = (results, more={}) => ({ok:true, replayed:false, draw_id:'fixture-receipt', results, ...more});

function setup({eco=false, os=false, locale='ja'} = {}) {
  const calls = [];
  const documentEvents = new Map(), windowEvents = new Map(), timers = new Map();
  let focused, nextTimer = 0;
  const delays=[];
  function node(tag) {
    const events = new Map();
    return {
      tag, children:[], dataset:{}, attrs:{}, classes:new Set(),
      classList:{contains(k){return this.owner.classes.has(k)},add(k){this.owner.classes.add(k)}},
      setAttribute(k,v){this.attrs[k]=v},
      append(...items){this.children.push(...items);for(const item of items)item.parent=this},
      remove(){this.parent.children=this.parent.children.filter(child=>child!==this)},
      focus(){focused=this},
      showModal(){this.open=true},
      close(){this.open=false;events.get('close')?.()},
      addEventListener(n,fn){events.set(n,fn)},
      click(){events.get('click')?.()}
    };
  }
  const create = tag => { const value=node(tag); value.classList.owner=value; return value; };
  const body = create('body');
  if (eco) body.classes.add('mvGachaEco');
  const origin = create('button');
  origin.isConnected=true;
  const document = {currentScript:{src:'capacitor://localhost/js/alba-seraph-reveal.js'}, body, activeElement:origin, createElement:create,
    addEventListener:(name,fn)=>documentEvents.set(name,fn), dispatchEvent:event=>calls.push(event.type)};
  const window = {user:{id:'owner'}, addEventListener:(name,fn)=>windowEvents.set(name,fn),
    matchMedia:()=>({matches:os}), mushiverseGachaHaptic:kind=>calls.push(kind)};
  runInNewContext(readFileSync('www/js/alba-seraph-reveal.js','utf8'), {window,document,URL,Event,CustomEvent,
    globalPreferredLanguage:()=>locale, setTimeout:(fn,delay)=>{delays.push(delay);timers.set(++nextTimer,fn);return nextTimer}, clearTimeout:id=>timers.delete(id)});
  return {window,document,documentEvents,windowEvents,calls,timers,delays,origin,focused:()=>focused, show:window.mushiverseShowAlbaSeraph};
}
const child = (dialog,cls)=>dialog.children.find(n=>n.className===cls);

test('a confirmed ten-draw shows all valid global serials after skipping once', () => {
  const app=setup({locale:'en'});
  const result=receipt([legendary(1),legendary(3),...Array(8).fill(normal)]);
  assert.equal(app.show(result,'owner'),true);
  const [dialog]=app.document.body.children;
  const button=child(dialog,'mvAlbaRevealButton');
  assert.equal(button.textContent,'Skip animation');
  const confirmation=child(dialog,'mvAlbaRevealRank');
  assert.equal(confirmation.textContent,'LR confirmed!');
  assert.equal(dialog.attrs['aria-describedby'],confirmation.id);
  const cabinet=child(dialog,'mvAlbaRevealMachine');
  assert.equal(cabinet.hidden,false);
  assert.equal(cabinet.attrs['aria-hidden'],'true');
  assert.match(cabinet.children[0].src,/assets\/gacha\/forest-machine\.webp$/u);
  assert.equal(child(cabinet,'mvAlbaRevealCapsule').attrs['aria-hidden'],'true');
  const shell=child(child(cabinet,'mvAlbaRevealCapsule'),'mvAlbaCapsuleArt');
  assert.match(shell.src,/assets\/gacha\/capsule-illustration\.svg$/u);
  assert.equal(shell.alt,'');
  assert.doesNotMatch(readFileSync('www/css/alba-seraph-reveal.css','utf8'),/\.mvAlbaRevealMachine i(?:\s|\{)/);
  assert.match(readFileSync('www/css/alba-seraph-reveal.css','utf8'),/\.mvAlbaRevealCapsule::after[\s\S]*?mvAlbaCapsulePearl/u);
  assert.equal(child(dialog,'mvAlbaRevealCard').hidden,true);
  button.click();
  assert.equal(cabinet.hidden,true);
  assert.equal(child(dialog,'mvAlbaRevealSerial').textContent,'Only 3 worldwide · Serial 001/003 / 003/003');
  assert.match(child(dialog,'mvAlbaRevealCard').children[0].src,/assets\/cards\/albaseraph\.webp$/u);
  assert.equal(app.timers.size,1); // Only the brief LR haptic tail remains.
  assert.equal(app.calls.filter(n=>n==='mushiverse:rarity-reveal').length,1);
  const stalePulse=[...app.timers.values()][0];
  button.click();
  stalePulse();
  assert.equal(app.calls.includes('light'),false);
  assert.equal(app.timers.size,0);
  assert.equal(app.document.body.children.length,0);
  assert.equal(app.focused(),app.origin);
  assert.equal(app.show(result,'owner'),false);
  assert.equal(existsSync('www/assets/cards/albaseraph.webp'),true);
});

test('battery saver and reduced motion reveal immediately and silently', () => {
  for(const options of [{eco:true},{os:true}]){
    const app=setup(options);
    assert.equal(app.show(receipt([legendary(2)]),'owner'),true);
    const [dialog]=app.document.body.children;
    assert.equal(dialog.dataset.mode,'still');
    assert.equal(child(dialog,'mvAlbaRevealScene').hidden,true);
    assert.equal(child(dialog,'mvAlbaRevealMachine').hidden,true);
    assert.equal(child(dialog,'mvAlbaRevealMachine').children.length,0);
    assert.equal(child(dialog,'mvAlbaRevealRank').textContent,'LR確定！');
    assert.match(child(dialog,'mvAlbaRevealSerial').textContent,/002\/003/u);
    assert.equal(app.timers.size,0);
    assert.deepEqual(app.calls,[]);
  }
});

test('ordinary, replayed, malformed and another-account receipts never open the reveal', () => {
  const app=setup();
  for(const r of [receipt([normal]),receipt([legendary(1)],{replayed:true}),receipt([legendary(4)]),
    receipt([{card_id:100,rarity:'LR',edition:1}]),receipt([legendary(1),legendary(1),...Array(8).fill(normal)]),
    receipt([legendary(1)],{ok:false})]) assert.equal(app.show(r,'owner'),false);
  assert.equal(app.show(receipt([legendary(1)]),'other'),false);
  assert.equal(app.document.body.children.length,0);
});

test('an account switch closes a pending reveal without sound or private data', () => {
  const app=setup();
  app.show(receipt([legendary(1)]),'owner');
  const stale=[...app.timers.values()][0];
  app.window.user.id='other';
  app.documentEvents.get('mushiverse:profile-account')();
  stale();
  assert.equal(app.document.body.children.length,0);
  assert.equal(app.timers.size,0);
  assert.deepEqual(app.calls,['mushiverse:gacha-audio-close']);
});

test('the LR haptic tail runs once while the same reveal remains visible',()=>{
  const app=setup();
  assert.equal(app.show(receipt([legendary(1)]),'owner'),true);
  const runNext=()=>{const [[id,fn]]=[...app.timers];app.timers.delete(id);fn();};
  runNext();
  assert.equal(app.calls.filter(n=>n==='heavy').length,1);
  const native=readFileSync('ios/App/App/MushiverseBridgeViewController.swift','utf8');
  const cooldown=Number(native.match(/now - self\.lastImpact >= (\d+\.\d+)/)[1])*1000;
  assert.ok(app.delays.at(-1)>cooldown,'the delayed light echo must survive the native debounce');
  assert.match(native,/!ProcessInfo\.processInfo\.isLowPowerModeEnabled/);
  runNext();
  assert.equal(app.calls.filter(n=>n==='light').length,1);
  assert.equal(app.calls.filter(n=>n==='mushiverse:rarity-reveal').length,1);
});
