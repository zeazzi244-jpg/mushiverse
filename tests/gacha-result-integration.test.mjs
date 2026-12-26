import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';

test('a single draw and a ten-draw keep their first-discovery badges and ignore duplicate activations', () => {
  const html=readFileSync('www/index.html','utf8');
  const code=html.slice(html.indexOf('function draw(n){'),html.indexOf('function installGachaCrank(){'));
  const elements=new Map();
  const events=new Map();
  let focused;
  let motionMode='forceReduce';
  const create=tag=>({
   tag,dataset:{},children:[],style:{setProperty(){}},
   classList:{add(){},toggle(){},contains:k=>k===motionMode},setAttribute(){},focus(){focused=this;},
   append(...v){this.children.push(...v);for(const el of v)if(el.id)elements.set(el.id,el)},
   before(){},replaceChildren(...nodes){this.children=nodes},remove(){elements.delete(this.id)},
   querySelector(){return create('span')},querySelectorAll(){return this.fields??[]},addEventListener(){},
  });
  const document={body:create('body'),activeElement:create('button'),createElement:create,getElementById:id=>elements.get(id),addEventListener(name,listener){events.set(name,listener)},removeEventListener(name){events.delete(name)},dispatchEvent(){}};
  const window={mushiverseCardArt:()=>create('div')};
  const state={coins:500,tickets:0,cards:[],history:[]};
  let i=0;
  const timers=[];
  const ctx={window,document,state,working:false,render(){return true;},save:()=>true,COST:50,el:()=>null,pick:()=>({name:i++%2?'B':'A',rarity:'N'}),displayCards:cards=>cards,Event,CustomEvent,message(){},setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length;},clearTimeout,clearInterval};
  runInNewContext(readFileSync('www/js/battle-card-strength.js','utf8')+code+'\ndraw(1);draw(1);',ctx);
  assert.equal(state.coins,450);
  assert.equal(state.cards.length,1);
  function badges(){
   const inner=elements.get('mv88Reveal').children[0];
   return inner.children.find(n=>n.className==='mv88Results').children.map(c=>c.children.some(n=>n.className==='mv88New'));
  }
  assert.equal(elements.get('mv88Reveal').children[0].children.find(n=>n.className==='mv88Results').hidden,true);
  assert.equal(timers.length,1);
  assert.equal(timers[0].ms,1200);
  assert.equal(elements.get('mv88Reveal').children[0].children.find(n=>n.className==='mv88Stage').children[0].children[0].dataset.capsuleTone,'N');
  timers.shift().fn();
  assert.deepEqual(Array.from(badges()),[true]);
  const fields=Array.from({length:3},()=>({...create('button'),closest:()=>null}));
  elements.get('mv88Reveal').fields=fields;
  events.get('keydown')({key:'Tab',shiftKey:true,preventDefault(){}});
  assert.equal(focused,fields[2]);
  events.get('keydown')({key:'Tab',shiftKey:false,preventDefault(){}});
  assert.equal(focused,fields[0]);
  window.mvCloseGachaReveal();
  motionMode='mvGachaEco';
  runInNewContext('draw(10);draw(10);',ctx);
  assert.equal(timers.length,1);
  assert.equal(timers[0].ms,1200);
  timers.shift().fn();
  assert.equal(elements.get('mv88Reveal').dataset.openedCount,'1');
  assert.equal(timers[0].ms,1800);
  timers.shift().fn();
  assert.equal(elements.get('mv88Reveal').dataset.openedCount,'2');
  assert.equal(timers[0].ms,550);
  // Escape skips the already-awarded capsule, never charging again.
  events.get('keydown')({key:'Escape',preventDefault(){}});
  assert.deepEqual(Array.from(badges()),[true,false,false,false,false,false,false,false,false,false]);
  assert.equal(state.coins,0);
  assert.equal(state.cards.length,11);
  assert.equal(state.history.length,2);
  timers.shift().fn(); // even a late callback cannot reveal/debit twice
  assert.equal(state.cards.length,11);
  assert.equal(state.coins,0);
  assert.ok(state.cards.every(c=>!('isNew' in c)));
});


test('localized result controls retain their labels and costs in all eight languages', () => {
  const html = readFileSync('www/index.html', 'utf8');
  const deluxe = readFileSync('www/js/gacha-deluxe-reveal.js', 'utf8');
  const dictionary = deluxe.slice(deluxe.indexOf('const languages='), deluxe.indexOf('const reduceMotion='));
  const api = deluxe.match(/^window\.mushiverseGachaResultText=.*$/mu)[0];
  for (const [locale, expectedSkip] of [
    ['ja','演出をスキップして結果を見る'], ['en','Skip animation and view results'],
    ['ko','연출을 건너뛰고 결과 보기'], ['zh-Hans','跳过动画并查看结果'],
    ['zh-Hant','略過動畫並查看結果'], ['es','Saltar animación y ver resultados'],
    ['fr','Passer l’animation et voir les résultats'], ['de','Animation überspringen und Ergebnisse sehen']
  ]) {
    const window = {};
    const context = {window, document:{documentElement:{lang:'en'}}, globalPreferredLanguage:()=>locale};
    runInNewContext(dictionary + api, context);
    const t = window.mushiverseGachaResultText;
    assert.equal(t('skip'), expectedSkip);
    assert.ok(t('again').includes('50'));
    assert.ok(t('ten').includes('450'));
    assert.ok(t('need', 17).includes('17'));
    assert.notEqual(t('dialog'), t('back'));
    assert.ok(t('capsuleColor'));
    assert.equal(t('notAKey'), undefined);
    assert.ok(t('phase', 2).includes('2'));
    assert.notEqual(t('forest'), t('moon'));
    assert.notEqual(t('legendaryHatch'), t('rareHatch'));
    assert.match(t('ssrConfirmed'),/SSR/);
    assert.notEqual(t('ssrConfirmed'),'ssrConfirmed');
    if(locale!=='ja')assert.notEqual(t('prelude'), 'ハンドルを回して、カプセルを取り出す…');
  }
  // Assert the actual dialog uses localized copy, while its handlers still call the existing draw entry point.
  assert.match(html, /aria-label',gachaResultText\('dialog'/);
  assert.match(html, /btn\.textContent=gachaResultText\('skip'.*?aria-label',btn\.textContent/);
  assert.match(html, /btn\.textContent=gachaResultText\('back'.*?aria-label',btn\.textContent/);
  assert.match(html, /gachaResultText\('again'.*?close\(false\);draw\(1\)/);
  assert.match(html, /gachaResultText\('ten'.*?close\(false\);draw\(10\)/);
});

test('the capsule is neutral before showing a genuinely awarded tier; the cabinet and cards stay unchanged',()=>{
 const html=readFileSync('www/index.html','utf8');
 const start=html.indexOf('function gachaResultText('), end=html.indexOf('function installGachaCrank()',start);
 const source=html.slice(start,end);
 assert.doesNotMatch(source,/mvGachaSilhouette|🪲|🦋/u);
 assert.match(source,/mv88MachinePaint.*forest-machine\.webp/);
 assert.doesNotMatch(source,/machineTone|machineSignal/);
 for(const [top,variant] of ['N','R','SR','SSR'].flatMap(tier=>[0,1,2,3].map(scene=>[tier,scene]))){
  const shouldConfirm=top==='SSR';
  let visualChoices=0;
  const elements=new Map(),timeouts=[],intervals=[],art=[],events=[];
  const node=()=>({
   style:{setProperty(){}},dataset:{},children:[],classList:{add(){},toggle(name,enabled){if(name==='mv88GoldScene')this.gold=enabled},contains(){return false}},
   setAttribute(){},focus(){},before(){},addEventListener(){},
   append(...v){this.children.push(...v);v.forEach(el=>el.id&&elements.set(el.id,el));},
   querySelector(){return node();},replaceChildren(...v){this.children=v;}
  });
  const draw=Object.freeze(top==='N'?[Object.freeze({name:'A',rarity:top})]:
   Array.from({length:10},(_,i)=>Object.freeze({name:'Card '+i,rarity:i===3?top:'N'})));
  const document={body:node(),activeElement:node(),getElementById:id=>elements.get(id),createElement:node,
   addEventListener(){},dispatchEvent(event){events.push(event)}};
  const window={mushiverseCardArt:(name,rarity)=>{art.push([name,rarity]);return node();},
   mushiverseCreateConfirmMechanism:tier=>({...node(),className:'mvGachaConfirmMechanism',dataset:{confirmTier:tier},hidden:true}),
   mushiverseOpenConfirmMechanism:role=>{role.hidden=false;return true}};
  runInNewContext(readFileSync('www/js/battle-card-strength.js','utf8')+source+';showGachaReveal(draw);',{window,document,draw,Event,CustomEvent,
   Math:{floor:Math.floor,min:Math.min,max:Math.max,round:Math.round,random:()=>{visualChoices++;return (variant+.01)/4;}},
   state:{coins:500,tickets:0},COST:50,setTimeout:fn=>timeouts.push(fn),clearTimeout(){},
   setInterval:fn=>intervals.push(fn),clearInterval(){}});
  const overlay=elements.get('mv88Reveal');
  assert.equal(overlay.classList.gold,undefined,'the intro must not disclose the rarity');
  const stage=overlay.children[0].children.find(x=>x.className==='mv88Stage');
  const cabinet=stage.children.find(x=>x.className==='mv88CapsuleScene');
  const grid=cabinet.children.find(x=>x.className==='mv88CapsuleGrid');
  const capsules=grid?grid.children.map(cell=>cell.children[0]):cabinet.children.filter(x=>x.className==='mv88CapsuleOrb');
  assert.equal(capsules.length,draw.length);assert.equal(Boolean(grid),draw.length===10);
  assert.equal(stage.hidden,true);
  assert.equal(cabinet.children.filter(x=>x.className==='mvGachaConfirmMechanism').length,0);
  assert.equal(events.filter(e=>e.type==='mushiverse:gacha-confirmed-high-rarity').length,0);
  for(const capsule of capsules)assert.equal(capsule.dataset.capsuleTone,undefined);
  timeouts.shift()();
  for(const capsule of capsules){assert.equal(capsule.dataset.capsuleTone,'neutral');assert.equal(capsule.dataset.capsuleSignal,'normal');}
  assert.equal(overlay.classList.gold,false);
  assert.equal(visualChoices,1);
  const label=overlay.children[0].children.find(x=>x.className==='mv88Phase');
  assert.doesNotMatch(label.textContent,/SSR確定/);
  intervals[0]();
  for(let i=0;i<capsules.length;i++){
   const confirmed=shouldConfirm&&draw[i].rarity==='SSR';
   assert.equal(capsules[i].dataset.capsuleTone,confirmed?'SSR':'charge');
   assert.equal(capsules[i].dataset.capsuleSignal,confirmed?'confirmed':'normal');
  }
  assert.equal(overlay.classList.gold,shouldConfirm);
  assert.equal(label.textContent.includes('SSR確定！'),shouldConfirm);
  assert.equal(cabinet.children.filter(x=>x.className==='mvGachaConfirmMechanism').length,shouldConfirm?1:0);
  const signals=()=>events.filter(e=>e.type==='mushiverse:gacha-confirmed-high-rarity');
  assert.equal(signals().length,shouldConfirm?1:0);
  if(shouldConfirm){assert.equal(signals()[0].detail.rarity,'SSR');assert.equal(signals()[0].detail.count,draw.length);}
  intervals[0]();
  assert.deepEqual(Array.from(capsules,c=>c.dataset.capsuleTone),draw.map(c=>c.rarity));
  if(grid)assert.deepEqual(Array.from(grid.children,cell=>cell.children[1].textContent),draw.map(c=>c.rarity));
  assert.equal(overlay.classList.gold,top==='SSR');
  assert.equal(cabinet.dataset.capsuleTone,undefined);
  assert.equal(stage.dataset.capsuleTone,undefined);
  assert.equal(art.length,0);
  assert.equal(signals().length,shouldConfirm?1:0);
  timeouts.shift()();
  if(draw.length===10){
   assert.equal(stage.hidden,false);
   assert.equal(overlay.dataset.openedCount,'1');
   for(let i=1;i<=10;i++)timeouts.shift()();
   assert.equal(overlay.dataset.openedCount,'10');
   assert.deepEqual(art.slice(0,10),draw.map(c=>[c.name,c.rarity]));
  }
  assert.equal(stage.hidden,true);
  assert.deepEqual(art.slice(-draw.length),draw.map(c=>[c.name,c.rarity]));
 }
});
