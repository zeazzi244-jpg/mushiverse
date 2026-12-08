import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';

function addCatalogue(window,names){
  window.mushiverseGachaCatalogue=names.map(name=>[name]);
  const context={window};
  for(const module of ['collection-tools','collection-language']){
    runInNewContext(readFileSync('www/js/'+module+'.js','utf8'),context);
  }
}

test('a single draw and a ten-draw keep their first-discovery badges and ignore duplicate activations', () => {
  const html=readFileSync('www/index.html','utf8');
  const code=html.slice(html.indexOf('function draw(n){'),html.indexOf('function installGachaCrank(){'));
  const elements=new Map();
  const events=new Map();
  let focused;
  let motionMode='forceReduce';
  const create=tag=>({
   tag,dataset:{},children:[],style:{setProperty(){}},
   classList:{add(){},contains:k=>k===motionMode},setAttribute(){},focus(){focused=this;},
   append(...v){this.children.push(...v);for(const el of v)if(el.id)elements.set(el.id,el)},
   before(){},replaceChildren(...nodes){this.children=nodes},remove(){elements.delete(this.id)},
   querySelector(){return create('span')},querySelectorAll(){return this.fields??[]},addEventListener(name,fn){this[name]=fn},
  });
  const document={body:create('body'),activeElement:create('button'),createElement:create,getElementById:id=>elements.get(id),addEventListener(name,listener){events.set(name,listener)},removeEventListener(name){events.delete(name)},dispatchEvent(){}};
  const filter=Object.assign(create('select'),{value:'owned'});
  const page=Object.assign(create('select'),{value:'4'});
  const search=Object.assign(create('input'),{value:'old search'});
  const cards={click(){
   assert.equal(document.body.dataset.screen,'collection');
   assert.deepEqual([filter.value,page.value,search.value],['missing','0','']);
  }};
  elements.set('mv90Filter',filter);
  elements.set('mv90Page',page);
  elements.set('mv90Search',search);
  elements.set('mv90GachaTab',cards);
  document.querySelector=selector=>selector==='nav [data-tab="collection"]'?{
   click(){document.body.dataset.screen='collection'}
  }:null;
  const window={mushiverseCardArt:()=>create('div')};
  addCatalogue(window,['A','B',...Array.from({length:10},(_,i)=>'Extra '+i)]);
  const state={coins:500,tickets:0,cards:[],history:[]};
  let i=0;
  const ctx={window,document,state,working:false,render(){},save:()=>true,COST:50,el:()=>null,pick:()=>({name:i++%2?'B':'A',rarity:'N'}),displayCards:cards=>cards,Event,CustomEvent,message(){},clearTimeout,clearInterval};
  runInNewContext(code+'\ndraw(1);draw(1);',ctx);
  assert.equal(state.coins,450);
  assert.equal(state.cards.length,1);
  function badges(){
   const inner=elements.get('mv88Reveal').children[0];
   return inner.children.find(n=>n.className==='mv88Results').children.map(c=>c.children.some(n=>n.className==='mv88New'));
  }
  assert.deepEqual(Array.from(badges()),[true]);
  const goal=()=>elements.get('mv88Reveal').children[0].children.find(x=>x.className==='mv88CollectionGoal');
  assert.equal(goal().hidden,false);
  assert.equal(goal().textContent,'次の目標は10種。あと9種！');
  const fields=Array.from({length:3},()=>({...create('button'),closest:()=>null}));
  elements.get('mv88Reveal').fields=fields;
  events.get('keydown')({key:'Tab',shiftKey:true,preventDefault(){}});
  assert.equal(focused,fields[2]);
  events.get('keydown')({key:'Tab',shiftKey:false,preventDefault(){}});
  assert.equal(focused,fields[0]);
  const buttons=elements.get('mv88Reveal').children[0].children.find(n=>n.className==='mvGachaNext');
  buttons.children.find(n=>n.textContent==='未所持カードを見る').click();
  assert.equal(focused,filter);
  assert.equal(elements.has('mv88Reveal'),false);
  assert.equal(state.coins,450);
  assert.equal(state.cards.length,1);
  motionMode='mvGachaEco';
  runInNewContext('draw(10);draw(10);',ctx);
  assert.deepEqual(Array.from(badges()),[true,false,false,false,false,false,false,false,false,false]);
  assert.equal(goal().textContent,'次の目標は10種。あと8種！');
  assert.equal(state.coins,0);
  assert.equal(state.cards.length,11);
  assert.equal(state.history.length,2);
  assert.ok(state.cards.every(c=>!('isNew' in c)));
  window.user={id:'another-account'};
  events.get('mushiverse:profile-account')();
  assert.equal(elements.has('mv88Reveal'),false);
  assert.equal(events.has('mushiverse:profile-account'),false);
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
    assert.ok(t('missingCards'));
    assert.notEqual(t('missingCards'),t('owned'));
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
  const shouldConfirm=top==='SSR'&&variant===0;
  let visualChoices=0;
  const elements=new Map(),timeouts=[],intervals=[],art=[];
  const node=()=>({
   style:{setProperty(){}},dataset:{},children:[],classList:{add(){},contains(){return false}},
   setAttribute(){},focus(){},before(){},addEventListener(){},
   append(...v){this.children.push(...v);v.forEach(el=>el.id&&elements.set(el.id,el));},
   querySelector(){return node();},replaceChildren(...v){this.children=v;}
  });
  const draw=Object.freeze(top==='N'?[Object.freeze({name:'A',rarity:top})]:
   Array.from({length:10},(_,i)=>Object.freeze({name:'Card '+i,rarity:i===3?top:'N'})));
  const document={body:node(),activeElement:node(),getElementById:id=>elements.get(id),createElement:node,
   addEventListener(){},dispatchEvent(){}};
  const window={mushiverseCardArt:(name,rarity)=>{art.push([name,rarity]);return node();}};
  addCatalogue(window,['A','Owned elsewhere']);
  window.user={id:'initial'};
  runInNewContext(source+';showGachaReveal(draw);',{window,document,draw,Event,CustomEvent,
   Math:{floor:Math.floor,min:Math.min,random:()=>{visualChoices++;return (variant+.01)/4;}},
   state:{coins:500,tickets:0,cards:[{name:'A'}]},displayCards:cards=>cards,COST:50,setTimeout:fn=>timeouts.push(fn),clearTimeout(){},
   setInterval:fn=>intervals.push(fn),clearInterval(){}});
  const overlay=elements.get('mv88Reveal');
  const goal=overlay.children[0].children.find(x=>x.className==='mv88CollectionGoal');
  assert.equal(goal.hidden,true);
  assert.equal(goal.textContent,undefined);
  const stage=overlay.children[0].children.find(x=>x.className==='mv88Stage');
  const cabinet=stage.children.find(x=>x.className==='mv88CapsuleScene');
  const capsule=cabinet.children.find(x=>x.className==='mv88CapsuleOrb');
  assert.equal(stage.hidden,true);
  assert.equal(capsule.dataset.capsuleTone,undefined);
  timeouts.shift()();
  assert.equal(capsule.dataset.capsuleTone,'neutral');
  assert.equal(capsule.dataset.capsuleSignal,'normal');
  assert.equal(visualChoices,1);
  const label=overlay.children[0].children.find(x=>x.className==='mv88Phase');
  assert.doesNotMatch(label.textContent,/SSR確定/);
  intervals[0]();assert.equal(capsule.dataset.capsuleTone,shouldConfirm?'SSR':'charge');
  assert.equal(capsule.dataset.capsuleSignal,shouldConfirm?'confirmed':'normal');
  assert.equal(label.textContent.includes('SSR確定！'),shouldConfirm);
  intervals[0]();assert.equal(capsule.dataset.capsuleTone,top);
  assert.equal(cabinet.dataset.capsuleTone,undefined);
  assert.equal(stage.dataset.capsuleTone,undefined);
  assert.equal(art.length,0);
  if(variant===3)window.user={id:'changed'};
  timeouts.shift()();
  assert.equal(goal.hidden,variant===3);
  if(variant!==3)assert.match(goal.textContent,/あと1種/);
  assert.equal(stage.hidden,true);
  assert.deepEqual(art,draw.map(c=>[c.name,c.rarity]));
 }
});

test('one shared goal ignores unlisted card names and handles completed and missing catalogues',()=>{
  const window={};
  addCatalogue(window,['A','B','B']);
  const tools=window.mushiverseCollectionTools;
  const prog=tools.catalogueProgress(window.mushiverseGachaCatalogue,new Set(['A','Unlisted LR']));
  assert.equal(prog.owned,1);
  assert.equal(prog.total,2);
  assert.equal(prog.goal,2);
  for(const locale of ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de']){
    const copy=window.mushiverseCollectionLanguage.forLocale(locale);
    assert.equal(copy.lang,locale);
    assert.match(copy.goalLabel(prog),/1/);
    assert.equal(copy.goalLabel(tools.catalogueProgress([['A']],new Set(['A']))),copy.text('complete'));
    assert.equal(copy.goalLabel(tools.catalogueProgress([],new Set(['A']))),'');
  }
});

test('missing navigation leaves the old filters alone when there is no available collection tab',()=>{
  const html=readFileSync('www/index.html','utf8');
  const start=html.indexOf('function openMissingCatalogue(){');
  const source=html.slice(start,html.indexOf('function showGachaReveal(',start));
  const fields={mv90Filter:{value:'owned'},mv90Search:{value:'favorite'},mv90Page:{value:'3'},
    mv90GachaTab:{click(){assert.fail('must not activate cards while navigation is blocked');}}};
  const document={querySelector:()=>({click(){}}),getElementById:id=>fields[id],body:{dataset:{screen:'gacha'}}};
  assert.equal(runInNewContext(source+'\nopenMissingCatalogue()', {document}),null);
  assert.deepEqual([fields.mv90Filter.value,fields.mv90Page.value,fields.mv90Search.value],['owned','3','favorite']);
});
