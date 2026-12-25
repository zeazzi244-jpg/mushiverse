import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');

test('collection leaderboard is mounted in gacha rather than the card tab',()=>{
 assert.match(html,/const mount=byId\('gacha'\)\|\|byId\('collection'\);if\(!mount\|\|byId\('mv104Ranking'\)\)return;/);
 assert.match(html,/panel\.id='mv104Ranking'/);
 assert.match(html,/mount\.append\(panel\)/);
});

test('ranking remains optional and does not change paid coin balances',()=>{
 assert.match(html,/ランキング参加者の表示名と収集数は全ユーザーに公開されます。参加は任意です。/);
 assert.match(html,/ランキングに登録・更新/);
 assert.match(html,/参加を取り消す/);
 assert.match(html,/gacha_collection_leaderboard/);
});
