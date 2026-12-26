import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
const source=readFileSync('www/js/login-bonus-preview.js','utf8');
function fixture(){
  const window={},events=new Map(),summary={},progress={},calls=[];
  const details={open:false,querySelector:name=>name==='summary'?summary:null,
    addEventListener(name,run){assert.ok(!events.has(name));events.set(name,run)}};
  let builds=0;
  const schedule={children:[],closest:name=>name==='details'?details:null,
    replaceChildren(...items){this.children=items;builds++}};
  const document={createElement(tag){assert.equal(tag,'li');return {setAttribute(k,v){this[k]=v}}}};
  runInNewContext(source,{window,document});
  const reward=day=>{calls.push(day);return day===365?30:day===30?20:7;};
  const render=options=>window.mushiverseLoginBonusPreview.render({
    completed:29,total:365,claimed:false,reward,schedule,progress,locale:'en',...options
  });
  return {window,render,summary,progress,calls,schedule,builds:()=>builds,
    toggle(open){details.open=open;events.get('toggle')()}};
}
test('the existing reward callback supplies the amounts, and collapsed previews do not build rows',()=>{
  const f=fixture();
  f.render({});
  assert.deepEqual(f.calls,[30]);
  assert.match(f.progress.textContent,/Today · Day 30 · 20 coins/);
  assert.equal(f.summary.textContent,'View 365 days of rewards');
  assert.equal(f.builds(),0);
  f.toggle(true);
  assert.equal(f.schedule.children.length,365);
  assert.match(f.schedule.children[0].textContent,/Day 1 · 7 coins · Claimed/);
  assert.equal(f.schedule.children[29]['aria-current'],'step');
  assert.equal(f.schedule.children[28]['aria-current'],undefined);
  assert.match(f.schedule.children[364].textContent,/Day 365 · 30 coins$/);
  f.toggle(false);
  f.render({claimed:true});
  assert.match(f.progress.textContent,/Next · Day 30/);
  f.toggle(true);
  assert.equal(f.builds(),1);
});
test('the preview uses eight locales and shows the next cycle without writing progress',()=>{
  const f=fixture();
  f.render({});
  f.toggle(true);
  for(const [locale,wording] of [['ja','次の周回'],['en','Next cycle'],['ko','다음 주기'],['zh-Hans','下一轮'],
    ['zh-Hant','下一輪'],['es','Próximo ciclo'],['fr','Prochain cycle'],['de','Nächster Zyklus']]){
    f.render({locale,completed:365,claimed:true});
    assert.equal(f.schedule.lang,locale);
    assert.equal(f.progress.lang,locale);
    assert.ok(f.progress.textContent.includes(wording));
    assert.ok(f.progress.textContent.includes('365'));
    assert.equal(f.schedule.children.filter(item=>item['aria-current']).length,0);
  }
  f.render({locale:'en',completed:1,claimed:true});
  assert.match(f.progress.textContent,/Claimed 1 \/ 365 days · Next · Day 2 · 7 coins/);
  assert.equal(f.schedule.children[1]['aria-current'],'step');
});

test('an account change clears stale rows while collapsed before showing the new schedule',()=>{
  const f=fixture();
  f.render({ownerKey:'alice'});
  f.toggle(true);
  f.toggle(false);
  f.render({ownerKey:'bob',completed:0});
  assert.equal(f.schedule.children.length,0);
  f.toggle(true);
  assert.doesNotMatch(f.schedule.children[0].textContent,/Claimed/);
  assert.equal(f.schedule.children[0]['aria-current'],'step');
});

test('the login calendar follows the seasonal status without changing its reward', () => {
  const f=fixture();
  let status='Christmas Forest Survey · Starts in 2d';
  f.window.mushiverseWinterEvent={seasonStatus:()=>status};
  f.render({});
  assert.ok(f.progress.textContent.endsWith(status));
  status='';
  f.render({});
  assert.ok(f.progress.textContent.endsWith('Day 30 · 20 coins'));
  assert.deepEqual(f.calls,[30,30]);
});

test('the completed calendar labels the next cycle as tomorrow or claimable today',()=>{
  const f=fixture();
  f.render({locale:'en',completed:365,claimed:true});
  assert.match(f.progress.textContent,/Next cycle · Next · Day 1/);
  f.render({locale:'en',completed:365,claimed:false});
  assert.match(f.progress.textContent,/Next cycle · Today · Day 1/);
});

test('the real saved claim completes 365 reward days, survives reload, and starts the next cycle once',()=>{
  const html=readFileSync('www/index.html','utf8');
  const start=html.indexOf('<script id="mv-v77-game">');
  const section=html.slice(start,html.indexOf('</script>',start));
  const block=(from,to)=>{
    const a=section.indexOf(from), b=section.indexOf(to,a);
    assert.ok(a>=0&&b>a,from);
    return section.slice(a,b);
  };
  const logic=[
    block('const PREFIX=', 'const INSECTS='),
    block('const today=', 'function renderBonusSchedule('),
    block('function claim(){if(working)', 'function pick()')
  ].join('\n');
  const saved=new Map();const events=[];
  let day=0;
  class Clock extends Date {
    constructor(...args){super(...(args.length?args:[+new Date(2026,11,4+day,12)]))}
  }
  const environment={
    window:{user:{id:'annual-test'}}, Date:Clock, Event,
    localStorage:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)},
    document:{dispatchEvent:event=>events.push(event.type)}, el:()=>null
  };
  const open=()=>runInNewContext(logic+`
    let working=false,state=null,lastUserKey='',walletReadable=false,walletSnapshot=null;
    syncWallet();
    function render(){return syncWallet();}
    ({claim, status:()=>state})
  `,{...environment});
  let page=open();
  for(day=0;day<365;day++){
    if(day%60===0)page=open();
    const was=page.status().coins;
    page.claim();
    const n=day+1;
    assert.equal(page.status().coins-was,n===365?30:n%30===0?20:12);
    assert.equal(page.status().bonusDay,n);
  }
  assert.equal(page.status().coins,4494);
  assert.equal(events.length,365);
  day=364;
  page=open();
  page.claim();
  assert.equal(page.status().coins,4494);
  assert.equal(page.status().bonusDay,365);
  assert.equal(events.length,365);
  day=366; // A missed calendar day resets the streak, not the earned-cycle position.
  page.claim();
  page.claim();
  assert.equal(page.status().coins,4506);
  assert.equal(page.status().bonusDay,1);
  assert.equal(page.status().streak,1);
  assert.equal(events.length,366);
});
