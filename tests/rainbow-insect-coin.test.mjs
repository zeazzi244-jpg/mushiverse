import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync('www/index.html','utf8');
const visual=readFileSync('www/js/coin-celebration.js','utf8');
const css=readFileSync('www/assets/rainbow-insect-coin.css','utf8');
const ios='ios/App/App/Assets.xcassets/RainbowInsectCoin.imageset/';
test('web and native use the same vector, keeping decorative icons out of spoken prices',()=>{
  const svg=readFileSync('www/assets/rainbow-insect-coin.svg','utf8');
  assert.equal(svg,readFileSync(ios+'RainbowInsectCoin.svg','utf8'));
  const manifest=JSON.parse(readFileSync(ios+'Contents.json','utf8'));
  assert.equal(manifest.images[0].filename,'RainbowInsectCoin.svg');
  for (const color of ['ff5e79','ffad65','fff494','8ef4a9','64dafa','d384fe']) assert.ok(svg.includes('#'+color));
  assert.match(html,/mv116HudCoin"><span class="mvRainbowCoin" data-glow><img src="assets\/rainbow-insect-coin\.svg" alt="ムシバースコイン"/);
  assert.match(html,/id="mv134CoinStore"|section\.id='mv134CoinStore'/);
  assert.doesNotMatch(html,/mv117Gold|mv117Edge/);
  for (const id of ['mv77BonusProgress','mv77BonusSchedule','mv77Claim','mv77Draw','mv77Ten','mvPaidCoinBalance','mvPaidBalance','mvPaidCoinSingle']) assert.ok(css.includes('#'+id),id);
  const swift=readFileSync('ios/App/App/MushiverseCoinShopView.swift','utf8');
  assert.match(swift,/Image\("RainbowInsectCoin"\)[\s\S]*\.accessibilityHidden\(true\)/);
  assert.ok(swift.includes('Text(product.displayPrice)'));
  assert.match(css,/\.mvGachaPrice:not\(:empty\)::before/);
  assert.match(css,/#mv77DrawHint:not\(\[hidden\]\):not\(:empty\)::before/);
});

test('the existing daily-bonus grant only signals a strictly successful save and does not replay',()=>{
  const body=html.slice(html.indexOf('function claim(){if(working)'),html.indexOf('function pick()'));
  assert.ok(body.startsWith('function claim()'));
  for (const scenario of [
    {claimed:false,saveResult:true,working:false,expected:[55,1]},
    {claimed:true,saveResult:true,working:false,expected:[45,0]},
    {claimed:false,saveResult:false,working:false,expected:[45,0]},
    {claimed:false,saveResult:true,working:true,expected:[45,0]},
  ]) {
    const events=[];
    const app={
      working:scenario.working, state:{coins:45,bonusDay:0,lastClaim:scenario.claimed?'2026-12-08':''}, BONUS_DAYS:365,
      today:()=> '2026-12-08', dayNumber:()=>0, bonusCoins:()=>10,
      save:()=>scenario.saveResult, render(){return true;}, message(){},
      Event:class {constructor(name){this.type=name}}, document:{dispatchEvent:e=>events.push(e.type)}
    };
    runInNewContext(body+'\nclaim()',app);
    assert.deepEqual([app.state.coins,events.length],scenario.expected);
    if(events.length) assert.deepEqual(events,['mushiverse:coin-reward']);
  }
});

function scene({osReduced=false,appSetting='',muted=false}={}){
  let now;
  const events=new Map(), windowEvents=new Map(), layers=[], notes=[];
  const node=()=>({style:{setProperty(){}},append(child){(this.children??=[]).push(child)},setAttribute(){},remove(){this.removed=true}});
  const body={...node(),classList:{contains:name=>name===appSetting},append(layer){layers.push(layer)}};
  const document={hidden:false, body, createElement:node, getElementById:()=>null,
    addEventListener:(name,listener)=>events.set(name,listener)};
  class AudioContext{
    constructor(){this.state='running';this.currentTime=2;}
    createOscillator(){const note={starts:0,stops:0,frequency:{setValueAtTime(hz){note.hz=hz}},connect(){},disconnect(){},
      start(){note.starts++},stop(){note.stops++}};notes.push(note);return note;}
    createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}};}
  }
  const window={AudioContext, matchMedia:()=>({matches:osReduced}),innerWidth:320,innerHeight:568,
    addEventListener:(name,listener)=>windowEvents.set(name,listener)};
  runInNewContext(visual,{window,document,localStorage:{getItem:key=>muted&&key==='mushiverse-tap-sounds-enabled'?'false':null},
    setTimeout(fn){now=fn;return 1},clearTimeout(){}});
  return {events,windowEvents,layers,notes,document,expire:()=>now()};
}

test('reward effect is a bounded noninteractive burst with a dedicated three-note cue and cleanup',()=>{
  const a=scene();
  a.events.get('mushiverse:coin-reward')();
  assert.deepEqual(a.notes.map(n=>n.hz),[659.25,880,1174.66]);
  assert.equal(a.layers[0].children.filter(n=>n.className==='mvCoinSpark').length,12);
  a.expire();
  assert.equal(a.layers[0].removed,true);
  a.windowEvents.get('pagehide')();
  assert.ok(a.notes.every(n=>n.stops===2));
  a.document.hidden=true;
  a.events.get('mushiverse:coin-reward')();
  assert.equal(a.layers.length,1);
  assert.equal(a.notes.length,3);
});

test('Reduce Motion and eco mode suppress all burst particles; mute preserves the visual without sound',()=>{
  for(const settings of [{osReduced:true},{appSetting:'forceReduce'},{appSetting:'mvGachaEco'}]){
    const a=scene(settings);
    a.events.get('mushiverse:coin-reward')();
    assert.equal(a.layers.length,0);
  }
  const a=scene({muted:true});
  a.events.get('mushiverse:coin-reward')();
  assert.equal(a.layers.length,1);
  assert.equal(a.notes.length,0);
  assert.match(css,/@media \(prefers-reduced-motion:reduce\)[\s\S]*\.mvCoinBurst.*display:none/);
});
