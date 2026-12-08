import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync('www/index.html','utf8');
const css=readFileSync('www/css/app-ui-cleanup.css','utf8');
test('four focused tabs skip generic branding; home stats and profile language are not removed',()=>{
  assert.match(css,/body:is\(\[data-screen="post"\],\[data-screen="collection"\],\[data-screen="map"\]\) \.wrap > header \{ display:none; \}/);
  assert.match(readFileSync('www/css/gacha-entry.css','utf8'),/body\[data-screen="gacha"\] \.wrap > header \{ display:none; \}/);
  assert.match(css,/body\[data-screen="profile"\] \.wrap > header > :is\(\.eyebrow,\.brand,\.sub,\.topstats\)/);
  assert.doesNotMatch(css,/body\[data-screen="(?:home|profile)"\] \.wrap > header \{[^}]*display:none/);
  assert.doesNotMatch(html,/GLOBAL READY|From Japan to the world/);
  for (const id of ['statPosts','statSpecies','globalLanguage','mv116Hud']) assert.match(html,new RegExp(`id="${id}"`));
  for(const tab of ['home','post','gacha','collection','map','profile'])assert.match(html,new RegExp(`data-tab="${tab}"`));
  const map=html.slice(html.indexOf('<section id="map"'),html.indexOf('<nav class="nav"'));
  assert.equal((map.match(/正確な採集地点[^<]*表示しません。/g)||[]).length,1);
  assert.match(map,/投稿の正確な採集地点は表示しません。ピンの数字は市区町村ごとの記録数です。/);
});
test('compact language selector remains labelled and keeps the existing eight choices',()=>{
  assert.match(html,/<label for="globalLanguage">表示言語<\/label><select id="globalLanguage">/);
  const start=html.indexOf('function globalLanguageOptions(){');
  const source=html.slice(start,html.indexOf('function translateGlobalNavigation(',start));
  const label={};
  const select={id:'globalLanguage',labels:[label],replaceChildren(...options){this.options=options;}};
  let locale='ja';
  const context={Option:class{constructor(text,value){Object.assign(this,{text,value});}},globalPreferredLanguage:()=>locale,select};
  for(const lang of ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de']){
    locale=lang;
    runInNewContext(source+'\nconfigureGlobalLanguageSelect(select);',context);
    assert.equal(select.options.length,8);
    assert.equal(select.value,lang);
    assert.equal(label.lang,lang);
    assert.ok(label.textContent.length>1);
  }
});

test('home reaches search and observations before secondary feeds without removing their controls',()=>{
  const home=html.slice(html.indexOf('<section id="home"'),html.indexOf('<section id="post"'));
  const first=['class="mvAdventureActions"','data-en="Latest discoveries"','id="search"','id="areaFilter"','id="bookmarkOnly"','id="feed"','id="loadMore"','id="mv110FollowFeed"','id="ranking"'];
  let after=-1;
  for(const token of first){
    const now=home.indexOf(token);
    assert.ok(now>after,`${token} is in the main-then-secondary sequence`);
    after=now;
  }
  assert.doesNotMatch(home,/Every observation tells a story/);
  for(const id of ['mv110Reload','mv110FollowList','mineOnly','sort'])assert.ok(home.includes(`id="${id}"`));
});
test('profile membership is a native closed disclosure without hiding sound, follow or backup controls',()=>{
  const profile=html.slice(html.indexOf('<section id="profile"'),html.indexOf('<section id="gacha"'));
  assert.match(profile,/<section id="mvMembershipStatus"[^>]*>\s*<details class="mvPlanDetails"><summary>[^<]*会員プラン<\/summary>[\s\S]*?id="mvMembershipLabel"[\s\S]*?id="mvMembershipRefresh"[\s\S]*?rarity\.html#premium[^>]*>[^<]+<\/a><\/details>\s*<\/section>/);
  assert.match(html,/const parent=document.getElementById\('mvMembershipStatus'\);[^\n]*\n[^\n]*\n parent.append\(panel\)/);
  const audio=readFileSync('www/js/screen-ambience.js','utf8');
  assert.match(audio,/'mvMembershipStatus'/);
  assert.match(audio,/else section.prepend\(button\)/);
  for(const id of ['export','import','appSettings','accountControl'])assert.ok(profile.includes(`id="${id}"`));
});

test('recording keeps photo actions and location safeguards above optional weather and notes',()=>{
  const page=html.slice(html.indexOf('<section id="post"'),html.indexOf('<section id="collection"'));
  assert.match(page,/<input id="species"[^>]*required/);
  assert.match(page,/<select id="category" required/);
  assert.match(page,/<input id="date" type="date" required/);
  assert.match(page,/id="mvKidTakePhoto"[^>]*>[\s\S]*?id="mvKidChoosePhoto"/);
  assert.match(page,/id="municipality"[\s\S]*?番地や施設名は入れず、市区町村までにしてください。/);
  assert.match(page,/<details id="mvRecordDetails"><summary id="mvRecordDetailsSummary">[^<]+<\/summary>[\s\S]*?id="weather"[\s\S]*?id="notes"[\s\S]*?<\/details>\s*<div id="draftNote"/);
  assert.doesNotMatch(page,/写真と昆虫の情報を登録しよう。発見場所は市区町村まで/);
  assert.match(html,/\$\('recordForm'\)\.reset\(\);if\(\$\('mvRecordDetails'\)\)\$\('mvRecordDetails'\)\.open=false/);
});
test('restoring a draft automatically opens optional fields only when they have saved values',()=>{
  const start=html.indexOf("const DRAFT_KEY='mushiverse-post-draft-v1'");
  const src=html.slice(start,html.indexOf('for(const id of draftFields){const el=',start));
  assert.ok(src.length>100);
  for(const [draft,open] of [[{species:'架空の虫'},false],[{weather:'晴れ'},true],[{notes:'メモ'},true]]){
    const elements=Object.fromEntries(['species','category','date','pref','municipality','weather','notes','draftNote','mvRecordDetails'].map(id=>[id,{value:'',style:{},open:false}]));
    const storage=new Map([['mushiverse-post-draft-v1',JSON.stringify(draft)]]);
    runInNewContext(src+';restoreDraft();saveDraft();',{localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)},$:id=>elements[id]});
    assert.equal(elements.mvRecordDetails.open,open);
    assert.equal(elements.draftNote.style.display,'block');
    for(const [id,value] of Object.entries(draft))assert.equal(elements[id].value,value);
  }
});

test('map surface precedes secondary stats and keeps filters and opt-in location',()=>{
  const map=html.slice(html.indexOf('<section id="map"'),html.indexOf('<nav class="nav"'));
  const sequence=['mvMapTitle','mapCategory','mapMineOnly','mapFit','mapReset','insectMap','mvMapPrivacy','mapPostList','mv86Locate','mv86LocationStatus','mvMapDetails','mapSummary','areaRanking'];
  let previous=-1;
  for(const id of sequence){
    const next=map.indexOf(`id="${id}"`);
    assert.ok(next>previous,`${id} should appear after its predecessor`);
    previous=next;
  }
  assert.match(map,/<div id="insectMap"[^>]*aria-describedby="mvMapPrivacy"/);
  assert.match(map,/<details class="mvSecondaryDetails" id="mvMapDetails"><summary id="mvMapDetailsSummary"/);
  assert.match(map,/id="mv86LocationStatus" role="status">端末で許可した場合のみ現在地を表示/);
  assert.match(html,/function initLocation\(\)[\s\S]*?b.onclick=\(\)=>\{[\s\S]*?navigator\.geolocation\.getCurrentPosition/);
});

test('wild observations start with filters and keep optional panels and card tab',()=>{
  const collection=html.slice(html.indexOf('<section id="collection"'),html.indexOf('<section id="profile"'));
  const wild=collection.slice(collection.indexOf('<div id="mv90Wild"'),collection.indexOf('<div id="mv90Gacha"'));
  assert.match(wild,/^<div id="mv90Wild"[^>]*><div class="collectionTools">/);
  assert.match(wild,/<details class="mvSecondaryDetails" id="mvWildDetails"><summary id="mvWildDetailsSummary">[^<]+<\/summary>([\s\S]+?)<\/details><div id="collectionList"/);
  const extras=wild.match(/<summary id="mvWildDetailsSummary">[^<]+<\/summary>([\s\S]+?)<\/details>/)[1];
  for(const id of ['discoverySummary','speciesSpotlight','collectionInsights','collectionProgress','targetSpecies','recentlyViewed']){
    assert.ok(extras.includes(`id="${id}"`));
  }
  assert.match(collection,/id="mv90WildTab" role="tab" aria-selected="true" aria-controls="mv90Wild"/);
  assert.match(collection,/id="mv90GachaTab" role="tab" aria-selected="false" aria-controls="mv90Gacha"/);
  assert.match(collection,/id="mv90Gacha" role="tabpanel" aria-labelledby="mv90GachaTab" hidden/);
});

test('map and collection headings, privacy note and disclosures follow all eight languages',()=>{
  const ids=['mvCollectionTitle','mvMapTitle','mvWildDetailsSummary','mvMapDetailsSummary','mvMapPrivacy'];
  const start=html.indexOf('function translateGlobalNavigation(');
  const src=html.slice(start,html.indexOf('function authText(',start));
  const elements=Object.fromEntries(ids.map(id=>[id,{}]));
  const languages=['ja','en','ko','zh-Hans','zh-Hant','es','fr','de'];
  const seen=Object.fromEntries(ids.map(id=>[id,new Set()]));
  for(const lang of languages){
    runInNewContext(src+';translateGlobalNavigation(lang);',{lang,globalLanguageOptions:()=>languages.map(code=>[code]),document:{getElementById:id=>elements[id],querySelector:()=>null}});
    for(const id of ids){
      assert.equal(elements[id].lang,lang);
      assert.ok(elements[id].textContent.length>1);
      seen[id].add(elements[id].textContent);
    }
  }
  for(const id of ids)assert.ok(seen[id].size>=6);
});
