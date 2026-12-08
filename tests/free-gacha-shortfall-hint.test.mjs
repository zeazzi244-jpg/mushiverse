import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync('index.html','utf8');
const source=html.slice(html.indexOf('function bonusCoins(day){'),html.indexOf('function renderBonusSchedule(claimed){'));
const settings=html.match(/COST=(\d+),DAILY_LOGIN_COINS=(\d+),BONUS_DAYS=(\d+)/);
const [COST,DAILY_LOGIN_COINS,BONUS_DAYS]=settings.slice(1).map(Number);
const scenarios=[
  [COST,0,Math.ceil(COST/DAILY_LOGIN_COINS)],
  [19,29,1],
  [20,28,2],
  [31,364,2],
  [1,365,1],
  [0,4,0],
];
test('free draw hint counts actual claim rewards across milestones and the yearly restart',()=>{
  for(const [shortfall,completed,expected] of scenarios){
    assert.equal(runInNewContext(source+'\nbonusClaimsForCoins(shortfall,completed)',{shortfall,completed,DAILY_LOGIN_COINS,BONUS_DAYS}),expected);
  }
});

test('the drawn tab hint updates on claim/locale changes and disappears for a ticket or sufficient balance',()=>{
  let writes=0;
  const node={hidden:true,_text:'',get textContent(){return this._text},set textContent(v){writes++;this._text=v}};
  const state={coins:31,tickets:0,bonusDay:29};
  let locale='en';
  const context={el:id=>{assert.equal(id,'mv77DrawHint');return node},state,COST,DAILY_LOGIN_COINS,BONUS_DAYS,
    gachaResultText:(key,_fallback,count)=>locale+':'+key+(count==null?'':':'+count)};
  runInNewContext(source+'\nrenderSingleDrawHint(false)',context);
  assert.equal(node.hidden,false);
  assert.equal(node.textContent,'en:need:19 en:earn en:bonusClaims:1');
  runInNewContext('renderSingleDrawHint(false)',context);
  assert.equal(writes,1);
  locale='ja';
  runInNewContext('renderSingleDrawHint(true)',context);
  assert.equal(node.textContent,'ja:need:19 ja:bonusClaimed ja:bonusClaims:1');
  state.tickets=1;
  runInNewContext('renderSingleDrawHint(false)',context);
  assert.equal(node.hidden,true);
  assert.equal(node.textContent,'');
  state.tickets=0; state.coins=COST;
  runInNewContext('renderSingleDrawHint(false)',context);
  assert.equal(node.hidden,true);
  assert.match(html,/id="mv77DrawHint"[^>]*role="status"/);
  assert.match(html,/mushiverse:language-changed[^\n]+renderSingleDrawHint\(claimed\)/);
});

test('eight languages include claim timing and interpolate remaining claims',()=>{
  const js=readFileSync('js/gacha-deluxe-reveal.js','utf8');
  for(const key of ['bonusClaimed','bonusClaims']){
    const line=js.split('\n').find(x=>x.includes('result_'+key+':'));
    const messages=JSON.parse(line.slice(line.indexOf('['),line.lastIndexOf(']')+1));
    assert.equal(messages.length,8);
    for(const message of messages) assert.equal(message.includes('{n}'),key==='bonusClaims');
  }
});
