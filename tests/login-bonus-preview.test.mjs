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
