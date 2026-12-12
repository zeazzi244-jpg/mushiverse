import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync('www/js/alba-seraph-stock.js','utf8');
function mount() {
  const events=new Map(), webEvents=new Map();
  const name={}, state={}, count={}, odds={};
  const paid={after(node){this.nextElementSibling=node;}};
  const nav={onLine:true};
  let clock=0, polls=0, lang='ja', tick;
  const document={readyState:'complete',hidden:false,body:{dataset:{screen:'collection'},classList:{contains:()=>false}},
    querySelectorAll:selector=>({
      '[data-mv-alba-name]':[name],'[data-mv-alba-state]':[state],'[data-mv-alba-count]':[count],'[data-mv-alba-stock-odds]':[odds]
    })[selector],querySelector:()=>paid,createElement:()=>({setAttribute(){},classList:{contains:()=>true}}),
    addEventListener:(k,v)=>events.set(k,v)};
  const window={user:{id:'owner'},setInterval:fn=>{tick=fn;return 1},clearInterval(){tick=undefined},
    addEventListener:(k,v)=>webEvents.set(k,v),mushiverseRefreshAlbaStock:()=>{polls++}};
  runInNewContext(source,{window,document,navigator:nav,Date:{now:()=>clock},
    MutationObserver:class{observe(){}},globalPreferredLanguage:()=>lang});
  return {name,state,count,odds,paid,window,document,nav,events,webEvents,
    stock:window.mushiverseAlbaStock,polls:()=>polls, polling:()=>!!tick,tick:ms=>{clock+=ms;tick?.();},
    language:l=>{lang=l;events.get('mushiverse:language-changed')();}};
}
const snapshot=(issued,enabled=true)=>({cap:3,issued,remaining:3-issued,enabled});
test('confirmed stock distinguishes paused, in-stock and sellout without displaying stale odds',()=>{
  const app=mount();
  assert.equal(app.polls(),1);
  assert.equal(app.state.textContent,'発行状況は未確認');
  assert.equal(app.odds.hidden,true);
  app.stock.update(snapshot(1,false),'owner');
  assert.equal(app.state.textContent,'LR排出停止中');
  assert.match(app.count.textContent,/発行済み 1枚 · 残り 2枚/);
  assert.doesNotMatch(app.paid.nextElementSibling.textContent,/0\.01%/);
  assert.match(app.odds.textContent,/0%（N枠は80%）/);
  app.stock.update(snapshot(1),'owner');
  assert.match(app.paid.nextElementSibling.textContent,/0\.01%/);
  assert.match(app.odds.textContent,/0\.01%。 その条件でNは79\.99%/);
  app.stock.update(snapshot(3,false),'owner');
  assert.equal(app.state.textContent,'世界限定・排出終了');
  assert.match(app.count.textContent,/残り 0枚/);
  assert.match(app.odds.textContent,/0%（N枠は80%）/);
  assert.doesNotMatch(app.paid.nextElementSibling.textContent,/0\.01%/);
  for(const locale of ['en','ko','zh-Hans','zh-Hant','es','fr','de']){
    app.language(locale);
    assert.equal(app.state.lang,locale);
    assert.notEqual(app.state.textContent,'世界限定・排出終了');
    assert.match(app.count.textContent,/0/);
  }
});
test('offline, stale, unverified and cross-account stock never appears as live',()=>{
  const app=mount();
  app.stock.update({cap:3,issued:3,remaining:3,enabled:true},'owner');
  assert.equal(app.count.hidden,true);
  app.stock.update(snapshot(1),'someone-else');
  assert.equal(app.count.hidden,true);
  app.stock.update(snapshot(1),'owner');
  app.tick(66000);
  assert.equal(app.count.hidden,true);
  const previous=app.polls();
  app.nav.onLine=false;
  app.webEvents.get('offline')();
  app.tick(30000);
  assert.equal(app.polls(),previous);
  app.nav.onLine=true;
  app.webEvents.get('online')();
  assert.equal(app.polls(),previous+1);
  app.window.user={id:'someone-else'};
  app.events.get('mushiverse:profile-account')();
  app.stock.update(snapshot(3),'owner');
  assert.equal(app.state.textContent,'発行状況は未確認');
});

test('paid draw probabilities are readable in all eight languages before stock loads', () => {
  const app = mount();
  const messages = new Set();
  for (const language of ['ja', 'en', 'ko', 'zh-Hans', 'zh-Hant', 'es', 'fr', 'de']) {
    app.language(language);
    assert.equal(app.paid.lang, language);
    const text = app.paid.textContent;
    assert.match(text, /SSR 0[.,]1\s*%/);
    assert.match(text, /SR 1[.,]9\s*%/);
    assert.match(text, /R 18\s*%/);
    assert.match(text, /80\s*%/);
    assert.equal(app.odds.hidden, true);
    messages.add(text);
  }
  assert.equal(messages.size, 8);
});

test('backgrounding stops the timer and rapid foreground events reuse the fresh result', () => {
  const app = mount();
  app.document.hidden = true;
  app.events.get('visibilitychange')();
  assert.equal(app.polling(), false);
  app.tick(5000);
  app.document.hidden = false;
  app.events.get('visibilitychange')();
  assert.equal(app.polling(), true);
  assert.equal(app.polls(), 1);
  app.tick(30000);
  assert.equal(app.polls(), 2);
  app.document.body.dataset.screen = 'map';
  app.tick(30000);
  assert.equal(app.polling(), false);
  assert.equal(app.polls(), 2);
});

test('new live drop labels are shown in all eight languages only with fresh, enabled stock', () => {
  const labels = {
    ja: 'LR排出中', en: 'LR drops active', ko: 'LR 획득 가능',
    'zh-Hans': 'LR 掉落开放', 'zh-Hant': 'LR 掉落開放',
    es: 'LR disponible en el gacha', fr: 'LR disponible dans le gacha',
    de: 'LR im Gacha verfügbar',
  };
  for (const [locale, liveLabel] of Object.entries(labels)) {
    const app = mount();
    app.language(locale);
    assert.notEqual(app.state.textContent, liveLabel);
    app.stock.update(snapshot(0), 'owner');
    assert.equal(app.state.lang, locale);
    assert.equal(app.state.textContent, liveLabel);
    assert.match(app.count.textContent, /0/);
    assert.match(app.count.textContent, /3/);
    app.stock.update(snapshot(1, false), 'owner');
    assert.notEqual(app.state.textContent, liveLabel);
    app.stock.update(snapshot(3, false), 'owner');
    assert.notEqual(app.state.textContent, liveLabel);
    if (locale === 'ja') assert.equal(app.state.textContent, '世界限定・排出終了');
    app.stock.update(snapshot(0), 'owner');
    app.tick(66000);
    assert.notEqual(app.state.textContent, liveLabel);
    assert.equal(app.count.hidden, true);
  }
});
