import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source = readFileSync('www/js/weekly-field-missions.js', 'utf8');

function screen(language = 'es', initialDate = new Date(2026, 11, 6, 21, 0)) {
  const events = new Map(), queries = [];
  let now = initialDate, timerId = 0;
  const timers = new Map();
  let kidMode = false, postOpened = 0;
  const interactions = new WeakMap();
  const node = () => ({
    children: [], dataset:{}, append(...values) { this.children.push(...values); },
    replaceChildren(...values) { this.children = values; },
    setAttribute(key, value) { this[key] = value; },
    contains(value) { return this.children.some(child => child === value || child.contains(value)); },
    addEventListener(name, callback) { interactions.set(this, [name, callback]); },
    click() { const handler=interactions.get(this); if(handler?.[0]==='click')handler[1](); },
    focus() { document.activeElement=this; }
  });
  const panel = node(), postHeading = node();
  const window = {
    user: {id: 'alice'},
    setTimeout(callback,delay) { timers.set(++timerId,{callback,at:now.getTime()+delay});return timerId; },
    clearTimeout(id) { timers.delete(id); },
    addEventListener(name, callback) { events.set(name, callback); },
    db: {
      from(table) {
        const conditions = {table};
        return {
          select() { return this; },
          eq(key, value) { conditions[key] = value; return this; },
          gte(key, value) { conditions.first = [key, value]; return this; },
          lte(key, value) { conditions.last = [key, value]; return this; },
          order() { return this; },
          limit() { return new Promise(resolve => queries.push({conditions, resolve})); }
        };
      }
    }
  };
  const document = {
    readyState: 'complete',
    getElementById: id => id === 'weeklyQuest' ? panel : null,
    createElement: node,
    querySelector(selector) {
      if (selector === 'nav [data-tab="post"]') return {click(){
        document.body.dataset.screen='post'; postOpened++;
      }};
      if (selector === '#post .mvSectionIntro h1') return postHeading;
      return null;
    },
    addEventListener: (name, callback) => events.set(name, callback),
    body: {dataset: {screen: 'profile'}, classList: {contains: name => name === 'mv128Kids' && kidMode}}
  };
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [now.getTime()])); }
  }
  runInNewContext(source, {window, document, Date: Clock, globalPreferredLanguage: () => language});
  const open = () => {
    document.body.dataset.screen = 'home';
    return events.get('mushiverse:home-opened')();
  };
  return {window, panel, queries, events, open, postHeading, document, postOpened:()=>postOpened,
    timerCount:()=>timers.size,
    fireMidnight() { assert.equal(timers.size,1); const [[id,timer]]=timers; timers.delete(id); now=new Date(timer.at); timer.callback(); return now; }, nextDay: () => { now = new Date(2026, 11, 7, 0, 1); },
    kids: () => { kidMode = true; }, values: () => panel.children[2].children.map(child => child.textContent)};
}

test('weekly goals use the signed-in account and local calendar days, then reset on Monday', async () => {
  const app = screen();
  assert.equal(app.queries.length, 0);
  const first = app.open();
  const [{conditions, resolve}] = app.queries;
  assert.deepEqual(conditions, {
    table: 'insect_posts', user_id: 'alice', first: ['observed_at', '2026-11-30'],
    last: ['observed_at', '2026-12-06']
  });
  resolve({data: [
    {observed_at: '2026-11-29', insect_name: 'Ignored', image_url: 'photo'},
    {observed_at: '2026-11-30', insect_name: ' Beetle '},
    {observed_at: '2026-12-06', insect_name: 'ＢＥＥＴＬＥ'},
    {observed_at: '2026-12-07', insect_name: 'Future', image_url: 'photo'}
  ], count: 4});
  await first;
  assert.equal(app.panel.lang, 'es');
  assert.deepEqual(app.values().map(value => value.slice(-5)), ['2 / 3', '1 / 2', '0 / 1', '2 / 2']);
  app.nextDay();
  const next = app.open();
  const newWeek = app.queries[1];
  assert.deepEqual(newWeek.conditions.first, ['observed_at', '2026-12-01']);
  newWeek.resolve({data: [{observed_at:'2026-12-06',insect_name:'B'}], count: 1});
  await next;
  assert.deepEqual(app.values().map(value => value.slice(-5)), ['0 / 3', '0 / 2', '0 / 1', '0 / 2']);
});

test('late account responses are discarded and children never issue a missions query', async () => {
  const app = screen();
  const old = app.open();
  app.window.user = {id: 'bob'};
  app.events.get('mushiverse:profile-account')();
  assert.equal(app.queries[1].conditions.user_id, 'bob');
  app.queries[0].resolve({data: [{observed_at: '2026-12-06', insect_name: 'A'}], count: 1});
  await old;
  assert.equal(app.panel.children[2].textContent, 'Cargando el progreso…');
  app.kids();
  await app.open();
  assert.equal(app.panel.hidden, true);
  assert.equal(app.queries.length, 2);
  app.queries[1].resolve({data: [], count: 0});
  await Promise.resolve();
  assert.deepEqual(app.panel.children, []);
});

test('French and German missions show localized goals and progress', async () => {
  for (const [language, goal] of [['fr','Consignez trois observations'],['de','Erfasse drei Beobachtungen']]) {
    const app = screen(language);
    const pending = app.open();
    app.queries[0].resolve({data: [], count: 0});
    await pending;
    assert.equal(app.panel.lang, language);
    assert.ok(app.values()[0].includes(goal));
  }
});

test('reconnection refreshes immediately and ignores the request stalled before going offline',async()=>{
  const app=screen('en');
  const initial=app.open();
  app.queries[0].resolve({data:[{observed_at:'2026-12-06',insect_name:'A'}],count:1});
  await initial;
  const delayed=app.open();
  assert.equal(app.queries.length,2);
  app.events.get('offline')();
  assert.match(app.panel.children.at(-1).textContent,/Offline/);
  assert.match(app.values()[0],/1 \/ 3/);
  await app.open();
  assert.equal(app.queries.length,2);
  const connected=app.events.get('online')();
  assert.equal(app.queries.length,3);
  app.queries[2].resolve({data:[{observed_at:'2026-12-06',insect_name:'A'},{observed_at:'2026-12-06',insect_name:'B'}],count:2});
  await connected;
  app.queries[1].resolve({data:[],count:0});
  await delayed;
  assert.match(app.values()[0],/2 \/ 3/);
  assert.notEqual(app.panel.children.at(-1).role,'status');
});

test('daily, weekly and monthly goals share an account-level read but use distinct calendar boundaries',async()=>{
  const app=screen('en');
  const request=app.open();
  app.queries[0].resolve({data:[
    {observed_at:'2026-11-30',insect_name:'November'},
    {observed_at:'2026-12-01',insect_name:'Earlier'},
    {observed_at:'2026-12-06',insect_name:'Today'}
  ],count:3});
  await request;
  assert.equal(app.queries.length,1);
  assert.match(app.values()[0],/3 \/ 3/);
  const daily=app.panel.children.find(node=>node.dataset.period==='day');
  const monthly=app.panel.children.find(node=>node.dataset.period==='month');
  assert.match(daily.children[1].children[0].textContent,/1 \/ 1/);
  assert.match(monthly.children[1].children[0].textContent,/2 \/ 10/);
  assert.match(monthly.children[1].children[1].textContent,/2 \/ 3/);
});

test('missions roll over on local midnight without reopening the Home screen', async () => {
  const app=screen('en',new Date(2026,11,31,23,59,59));
  const pending=app.open();
  app.queries[0].resolve({data:[{observed_at:'2026-12-31',insect_name:'Year end'}],count:1});
  await pending;
  assert.match(app.panel.children.find(n=>n.dataset.period==='day').children[1].children[0].textContent,/1 \/ 1/);
  const midnight=app.fireMidnight();
  assert.deepEqual([midnight.getFullYear(),midnight.getMonth(),midnight.getDate(),midnight.getHours()],[2027,0,1,0]);
  assert.equal(app.queries.length,2);
  assert.deepEqual(app.queries[1].conditions.last,['observed_at','2027-01-01']);
  assert.deepEqual(app.queries[1].conditions.first,['observed_at','2026-12-28']);
  assert.match(app.panel.children.at(-1).textContent,/Loading/);
  app.queries[1].resolve({data:[{observed_at:'2026-12-31',insect_name:'Year end'}],count:1});
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(app.values()[0],/1 \/ 3/);
  assert.match(app.panel.children.find(n=>n.dataset.period==='day').children[1].children[0].textContent,/0 \/ 1/);
  assert.match(app.panel.children.find(n=>n.dataset.period==='month').children[1].children[0].textContent,/0 \/ 10/);
});

test('offline local midnight removes stale period figures without making a request', async () => {
  const app=screen('en');
  const pending=app.open();
  app.queries[0].resolve({data:[{observed_at:'2026-12-06',insect_name:'A'}],count:1});
  await pending;
  app.events.get('offline')();
  const midnight=app.fireMidnight();
  assert.equal(midnight.getHours(),0);
  assert.equal(app.queries.length,1);
  assert.equal(app.panel.children.some(n=>n.dataset.period==='day'),false);
  assert.match(app.panel.children.at(-1).textContent,/Offline/);
});

test('pagehide clears the active timer and the restored home view resumes midnight rollover',async()=>{
  const app=screen('en');
  const pending=app.open();
  assert.equal(app.timerCount(),1);
  app.events.get('pagehide')();
  assert.equal(app.timerCount(),0);
  app.events.get('pageshow')({persisted:true});
  assert.equal(app.timerCount(),1);
  assert.equal(app.queries.length,1);
  app.queries[0].resolve({data:[],count:0});
  await pending;
});

test('daily action takes an unfinished mission to the actual record screen without submitting',async()=>{
  for(const [language,label] of [['ja','今日の観察を記録する'],['en','Log today’s observation'],
    ['ko','오늘의 관찰 기록하기'],['zh-Hans','记录今天的观察'],['zh-Hant','記錄今天的觀察'],
    ['es','Registra una observación de hoy'],['fr','Consigner une observation aujourd’hui'],['de','Heutige Beobachtung erfassen']]){
    const app=screen(language);
    const pending=app.open();
    assert.equal(app.panel.children.some(node=>node.dataset.period==='day'),false);
    app.queries[0].resolve({data:[],count:0});
    await pending;
    const day=app.panel.children.find(node=>node.dataset.period==='day');
    const action=day.children[2];
    assert.equal(action.type,'button');
    assert.equal(action.textContent,label);
    action.click();
    assert.equal(app.document.body.dataset.screen,'post');
    assert.equal(app.document.activeElement,app.postHeading);
    assert.equal(app.postOpened(),1);
    assert.equal(app.queries.length,1);
  }
});

test('daily action does not navigate offline, after rollover, or for a completed or changed account',async()=>{
  const app=screen('en',new Date(2026,11,6,23,59,59));
  const pending=app.open();
  app.queries[0].resolve({data:[],count:0});
  await pending;
  const day=()=>app.panel.children.find(node=>node.dataset.period==='day');
  const action=day().children[2];
  action.focus();
  app.events.get('mushiverse:language-changed')();
  assert.equal(app.document.activeElement,day().children[2]);
  app.window.user={id:'bob'};
  day().children[2].click();
  assert.equal(app.postOpened(),0);
  app.window.user={id:'alice'};
  const stale=day().children[2];
  app.events.get('offline')();
  assert.equal(day().children[2],undefined);
  stale.click();
  assert.equal(app.postOpened(),0);
  const online=app.events.get('online')();
  app.queries[1].resolve({data:[],count:0});
  await online;
  const oldAction=day().children[2];
  app.fireMidnight();
  oldAction.click();
  assert.equal(app.postOpened(),0);
  app.queries[2].resolve({data:[{observed_at:'2026-12-07',insect_name:'A'}],count:1});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(day().children[2].textContent,'Today’s mission complete!');
  assert.notEqual(day().children[2].dataset.missionDayAction,'true');
});

test('monthly boundaries and separately earned weekly and monthly completions are visible', async () => {
  const app=screen('ja',new Date(2027,1,28,15));
  const pending=app.open();
  const makeRows=(from,count)=>Array.from({length:count},(_,i)=>({
    observed_at:'2027-02-'+String(from+i).padStart(2,'0'),
    insect_name:['A','B','C'][i%3],image_url:'photo'
  }));
  const month=()=>app.panel.children.find(n=>n.dataset.period==='month');
  const weeklyComplete=()=>app.panel.children.find(n=>n.dataset.periodComplete==='week');
  const monthlyComplete=()=>month().children.find(n=>n.dataset.periodComplete==='month');
  app.queries[0].resolve({data:makeRows(25,3),count:3});
  await pending;
  assert.match(weeklyComplete().textContent,/今週/);
  assert.equal(monthlyComplete(),undefined);
  assert.equal(month().children[2].textContent,new Intl.DateTimeFormat('ja',{month:'short',day:'numeric'})
    .formatRange(new Date(2027,1,1),new Date(2027,1,28)));
  const next=app.open();
  app.queries[1].resolve({data:makeRows(1,10),count:10});
  await next;
  assert.equal(weeklyComplete(),undefined);
  assert.match(monthlyComplete().textContent,/今月/);
  assert.equal(app.queries.length,2);
});
