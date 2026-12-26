import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

test('profile images survive a reload and account changes preserve each owner and the legacy profile', () => {
  const html = readFileSync('www/index.html', 'utf8');
  const source = html.match(/const legacyKey='mushiverse-profile-v86';[\s\S]*?(?=function initProfile)/)[0];
  const legacy = 'mushiverse-profile-v86';
  const stored = new Map([[legacy, '{"name":"previous","cover":"old-photo"}']]);
  const localStorage = {
    getItem: key => stored.get(key),
    setItem: (key, value) => stored.set(key, value)
  };
  const window = {};
  const open = () => runInNewContext(source + '\n({profileKey,load,save})', {window,localStorage});
  let profile = open();
  window.user = {id:'a'};
  assert.equal(profile.save(profile.profileKey(), {avatar:'photo-a',cover:'cover-a'}), true);
  profile = open();
  assert.equal(profile.load().cover, 'cover-a');
  window.user = {id:'b'};
  assert.equal(profile.load().avatar, undefined);
  delete window.user;
  assert.equal(profile.load().cover, undefined);
  assert.equal(profile.load(legacy).cover, 'old-photo');
  window.user = {id:'a'};
  assert.equal(profile.load().avatar, 'photo-a');
});

test('HUD uses the currently selected local display name, never another profile or email',()=>{
 const html=readFileSync('www/index.html','utf8');
 const source=html.match(/function hudDisplayName\(u,restoring=false\)\{[\s\S]*?(?=\nfunction refresh\(\))/)[0];
 const stored=new Map([
  ['mushiverse-profile-v86:user:a','{"name":" 採集家A " }'],
  ['mushiverse-profile-v86:user:b','{"name":"採集家B"}'],
  ['mushiverse-profile-v86:guest','{"name":"ゲスト名"}'],
  ['mushiverse-profile-v86','{"name":"旧アカウント"}']
 ]);
 const get=runInNewContext(source+'\nhudDisplayName',{localStorage:{getItem:k=>stored.get(k)}});
 assert.equal(get({id:'a',user_metadata:{display_name:'別名'}}),'採集家A');
 assert.equal(get({id:'b'}),'採集家B');
 assert.equal(get({id:'c',email:'secret@example.invalid'}),'プレイヤー');
 assert.equal(get({id:'c',user_metadata:{display_name:'メタ名'}}),'メタ名');
 assert.equal(get(null),'ゲスト名');
 assert.equal(get({id:'a'},true),'ログイン確認中…');
 stored.set('mushiverse-profile-v86:user:a','not-json');
 assert.equal(get({id:'a'}),'プレイヤー');
});
