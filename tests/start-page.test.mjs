import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const html = readFileSync('www/start.html','utf8');
const script = readFileSync('www/js/start-page.js','utf8');
const inviteUrl = 'https://zeazzi244-jpg.github.io/mushiverse/start.html';

function welcome({languages,language,share,clipboard}={}) {
  const byId = {};
  function element() {
    const events = {};
    return {hidden:true,events,children:[],addEventListener(name,fn){events[name]=fn;},
      replaceChildren(...items){this.textContent='';this.children=items;},
      append(...items){this.children.push(...items);}};
  }
  for (const id of ['locale','language','share','share-section','msg']) byId[id]=element();
  const labels=Array.from(html.matchAll(/data-copy="([^"]+)"/g), ([,key])=>({dataset:{copy:key}}));
  const document={getElementById:id=>byId[id],querySelectorAll:()=>labels,documentElement:{},createElement:element};
  runInNewContext(script,{document,navigator:{languages,language,share,clipboard},URL,
    location:{href:inviteUrl+'?unused=private#fragment'}});
  return {document,byId,labels};
}

test('the packed landing page links to play without JavaScript and has no automatic network destinations',()=>{
  assert.match(html,/<html lang="ja">/);
  assert.match(html,/<a id="play"[^>]+href="\.\/index\.html"[^>]*>ブラウザーで遊ぶ<\/a>/);
  assert.match(html,/<script src="\.\/js\/start-page\.js"><\/script>/);
  assert.doesNotMatch(script,/\b(fetch|localStorage|sessionStorage|cookie|sendBeacon)\b/);
  assert.ok(readFileSync('www/index.html','utf8').includes('MUSHIVERSE'));
});

test('supported browser languages and manual switching localize every visible string',()=>{
  const cases=[
    ['ja-JP','ja','ブラウザーで遊ぶ'],['en-GB','en','Play in your browser'],
    ['ko-KR','ko','브라우저에서 플레이'],['zh-SG','zh-Hans','在浏览器中游玩'],
    ['zh-HK','zh-Hant','在瀏覽器中遊玩'],['zh-Hans-TW','zh-Hans','在浏览器中游玩'],
    ['es-MX','es','Jugar en el navegador'],['fr-CA','fr','Jouer dans le navigateur'],
    ['de-AT','de','Im Browser spielen']
  ];
  for(const [browser,lang,play] of cases) {
    const {document,byId,labels}=welcome({languages:['und',browser]});
    assert.equal(document.documentElement.lang,lang);
    assert.equal(labels.find(item=>item.dataset.copy==='play').textContent,play);
    assert.ok(labels.every(item=>typeof item.textContent==='string'&&item.textContent.trim()));
    assert.equal(document.title,labels.find(item=>item.dataset.copy==='title').textContent);
    assert.equal(byId.locale.hidden,false);
  }
  const {document,byId,labels}=welcome({language:'it-IT'});
  assert.equal(document.documentElement.lang,'ja');
  byId.language.value='en';
  byId.language.events.change();
  assert.equal(document.documentElement.lang,'en');
  assert.equal(labels.find(item=>item.dataset.copy==='play').textContent,'Play in your browser');
});

test('intentional sharing uses the clean landing link; cancellation is silent and clipboard failures expose the same link',async()=>{
  let shared;
  const native=welcome({language:'en',share:async value=>{shared=value;throw {name:'AbortError'};}});
  await native.byId.share.events.click();
  assert.equal(shared.title,'MUSHIVERSE');
  assert.equal(shared.url,inviteUrl);
  assert.equal(native.byId.msg.textContent,'');
  assert.equal(native.byId.msg.children.length,0);
  const copy=welcome({language:'en',clipboard:{writeText:async url=>assert.equal(url,inviteUrl)}});
  await copy.byId.share.events.click();
  assert.equal(copy.byId.msg.textContent,'Link copied.');
  const fallback=welcome({language:'en'});
  await fallback.byId.share.events.click();
  assert.equal(fallback.byId.msg.children.at(-1).href,inviteUrl);
});
