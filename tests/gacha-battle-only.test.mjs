import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('only Home, Battle, Gacha and Cards are playable navigation; field screens are inert',()=>{
  assert.match(html,/<body[^>]*data-game-mode="gacha-battle"/);
  const nav=html.match(/<nav class="nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  assert.ok(nav);
  const visible=[...nav.matchAll(/<button\b[^>]*>/g)].map(m=>m[0]).filter(s=>!/\bhidden\b/.test(s));
  assert.equal(visible.length,4);
  for(const name of ['profile','gacha','collection'])assert.ok(visible.some(s=>s.includes('data-tab="'+name+'"')));
  assert.ok(visible.some(s=>s.includes('id="mvBattleNav"')));
  for(const id of ['home','post','map'])assert.match(html,new RegExp('<section id="'+id+'" class="hide" inert>'));
});
test('removed field mission, winter observation and camera scripts are not initialized',()=>{
  assert.doesNotMatch(html,/<script\b[^>]*(mv82-quests|mvKidPhotoScript|mv110-follow-feed|weekly-field-missions\.js|winter-field-event\.js)/);
  assert.doesNotMatch(html,/function render(?:DailyFieldMission|MissionBoard)\(/);
  assert.doesNotMatch(html,/rewards\.append\(panel\)/);
  assert.match(html,/async function load\(\)\{if\(document\.body\.dataset\.gameMode==='gacha-battle'\)return;/);
});
test('card collection and profile use card data, not observation counts',()=>{
  assert.match(html,/<div id="mv90Wild"[^>]*hidden inert>/);
  assert.match(html,/<div id="mv90Gacha" role="tabpanel" aria-label="カードコレクション">/);
  assert.match(html,/function activate\(\)\{const isGacha=true;/);
  const profile=html.slice(html.indexOf('async function refreshFollowers(){'),html.indexOf("document.addEventListener('mushiverse:profile-account'",html.indexOf('async function refreshFollowers(){')));
  assert.doesNotMatch(profile,/insect_posts|mv86RecentPosts/);
  const hud=html.match(/<script id="mv116HudLogic">([\s\S]*?)<\/script>/)?.[1];
  assert.match(hud,/mushiversePlayerBattleProgress/);
  assert.doesNotMatch(hud,/mushiverseGameProfileProgress|カード収集/);
  assert.match(hud,/mushiverse:story-progress/);
  assert.match(html,/id="mv116Rank">プレイヤーLv\. 1/);
  assert.doesNotMatch(hud,/window\.records|投稿/);
  assert.match(html,/id="mv86Posts">0<\/b><small>所持カード/);
});
test('core game and account protections remain wired',()=>{
  for(const script of ['js/card-battle.js','js/paid-gacha-wallet.js','js/auth-session-storage.js','js/account-deletion.js','js/alba-seraph-stock.js','js/gacha-immersive-stage.js'])assert.ok(html.includes('src="'+script+'"'),script);
  assert.match(html,/mushiverse-v77-game:/);
});
test('the shipped game-only Home does not hide the story entry',()=>{
  // The home module mounts a direct #profile child, so the production
  // game-only allowlist must include it (a DOM-only battle test missed this).
  for(const path of ['../index.html','../www/index.html']){
    const source=readFileSync(new URL(path,import.meta.url),'utf8');
    const css=source.match(/<style id="mvGameOnlyMode">([\s\S]*?)<\/style>/)?.[1];
    assert.ok(css,path);
    const allowlist=css.match(/#profile\s*>\s*:not\(([^)]+)\)/)?.[1].split(',').map(s=>s.trim());
    assert.ok(allowlist?.includes('#mvStoryHome'),path+' must allow the story section');
    assert.ok(!allowlist.includes('#recordCalendar'),'legacy field panels remain hidden');
    assert.match(source,/<script type="module" src="js\/story-home\.mjs"><\/script>/);
  }
  const story=readFileSync(new URL('../js/story-home.mjs',import.meta.url),'utf8');
  assert.match(story,/section\.id='mvStoryHome'/);
  assert.match(story,/intro\.insertAdjacentElement\('afterend',section\)/);
});
