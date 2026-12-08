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
  assert.match(map,/現在地は表示しません。市区町村の代表地点付近/);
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
