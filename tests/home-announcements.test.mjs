import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {selectHomeAnnouncements} from '../js/home-announcements.mjs';
import {HOME_ANNOUNCEMENTS} from '../js/home-announcement-data.mjs';

const now=Date.parse('2026-12-29T00:00:00Z');
const item=(overrides={})=>({
 id:'fixture-1',published:true,kind:'update',
 publishedAt:'2026-12-28T00:00:00Z',
 titles:{ja:'テスト用タイトル',en:'Fixture title'},
 bodies:{ja:'テスト用本文',en:'Fixture body'},
 ...overrides
});

test('bundled official notice source starts empty; no fabricated releases or maintenance',()=>{
 assert.deepEqual(HOME_ANNOUNCEMENTS,[]);
 assert.ok(Object.isFrozen(HOME_ANNOUNCEMENTS));
 assert.deepEqual(selectHomeAnnouncements(HOME_ANNOUNCEMENTS,now),[]);
});
test('only approved, currently published and unexpired notices are eligible',()=>{
 const entries=[
  item({id:'approved'}),
  item({id:'draft',published:false}),
  item({id:'not-boolean',published:'true'}),
  item({id:'future',publishedAt:'2026-12-30T00:00:00Z'}),
  item({id:'expired',expiresAt:'2026-12-29T00:00:00Z'}),
  item({id:'at-date',publishedAt:'2026-12-29T00:00:00Z'}),
  item({id:'unapproved',published:null}),
  item({id:'active',kind:'maintenance',expiresAt:'2026-12-30T00:00:00Z'})
 ];
 assert.deepEqual(selectHomeAnnouncements(entries,now).map(x=>x.id),['at-date','active','approved']);
});
test('malformed dates, kinds, IDs, duplicates, or missing notice text fail closed',()=>{
 const entries=[
  item({id:'bad date'}),
  item({id:'bad-time',publishedAt:'2026-02-30T00:00:00Z'}),
  item({id:'bad-expiry',expiresAt:'not-a-date'}),
  item({id:'negative-expiry',expiresAt:'2026-12-27T00:00:00Z'}),
  item({id:'unknown-kind',kind:'sale'}),
  item({id:'no-title',titles:{ja:'',en:''}}),
  item({id:'no-body',bodies:{ja:' ',en:' '}}),
  item({id:'long',titles:{ja:'a'.repeat(101),en:'a'.repeat(101)}}),
  item({id:'duplicate'}),item({id:'duplicate',published:false}),null
 ];
 assert.deepEqual(selectHomeAnnouncements(entries,now),[]);
 assert.deepEqual(selectHomeAnnouncements(null,now),[]);
 assert.deepEqual(selectHomeAnnouncements([item()],NaN),[]);
});
test('Japanese default, translated content, and clear locale fallback',()=>{
 const i=item({titles:{ja:'日本語',en:'English',ko:'한국어'},bodies:{ja:'日本語本文',en:'English body',ko:'한국어 본문'}});
 assert.equal(selectHomeAnnouncements([i],now)[0].title,'日本語');
 assert.equal(selectHomeAnnouncements([i],now,'ja')[0].body,'日本語本文');
 assert.equal(selectHomeAnnouncements([i],now,'ko')[0].title,'한국어');
 assert.equal(selectHomeAnnouncements([i],now,'es')[0].title,'English');
 assert.equal(selectHomeAnnouncements([i],now,'unknown')[0].title,'日本語');
});
test('sort newest first, bound rendering, and preserve plain text without altering entries',()=>{
 const entries=Array.from({length:24},(_,i)=>item({id:'test-'+String(i).padStart(2,'0'),publishedAt:'2026-12-'+String(i+1).padStart(2,'0')+'T00:00:00Z'}));
 const snapshot=JSON.stringify(entries);
 const actual=selectHomeAnnouncements(entries,now);
 assert.equal(actual.length,20);assert.equal(actual[0].id,'test-23');assert.equal(actual[19].id,'test-04');assert.equal(JSON.stringify(entries),snapshot);
 assert.equal(selectHomeAnnouncements([item({titles:{ja:'<img src=x onerror=alert(1)>'}})],now)[0].title,'<img src=x onerror=alert(1)>');
});
test('Home panel code introduces no network/asset/identity/write side path',()=>{
 const js=readFileSync('js/home-announcements.mjs','utf8');
 assert.match(js,/hud\.after\(section\)/);
 assert.ok(!/\b(?:fetch|XMLHttpRequest|localStorage|sessionStorage|supabase|innerHTML|insertAdjacentHTML|eval)\b/.test(js));
 const html=readFileSync('index.html','utf8');
 assert.equal((html.match(/src="js\/home-announcements\.mjs"/g)||[]).length,1);
 assert.equal((html.match(/href="css\/home-announcements\.css"/g)||[]).length,1);
});
