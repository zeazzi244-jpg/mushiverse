import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const ui=readFileSync(new URL('../js/online-room-ui.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const sql=readFileSync(new URL('../supabase/candidates/online_private_phase1_v2.sql',import.meta.url),'utf8');
test('online room candidate is bundled through actual entry and default closed',()=>{
 assert.match(html,/js\/online-room-ui\.js/);assert.match(html,/css\/online-room-ui\.css/);
 assert.match(sql,/private_enabled boolean not null default false/);assert.match(sql,/combat_enabled boolean not null default false/);
 assert.match(ui,/r\.available===true/);assert.match(ui,/availableOwner!==owner\(\)/);
});
test('online room uses only verified server state and explicit original CPU route',()=>{
 assert.match(ui,/battle_private_lobby_v2/);assert.match(ui,/online-private-duel/);
 assert.match(ui,/s\?\.user\?\.id!==u/);assert.match(ui,/nav\.click\(\)/);
 assert.doesNotMatch(ui,/localStorage\.setItem|gacha.*draw|wallet.*credit|resolveSoloRound/);
});
test('online room hides opponent hand and guards owner/reconnect lifecycle',()=>{
 assert.match(ui,/あいて：選択済み（非公開）/);assert.match(ui,/mushiverse:profile-account/);assert.match(ui,/visibilitychange/);
 assert.match(ui,/if\(!fresh\(\)\)return/);assert.match(ui,/match\.awaitingReconnect/);
});
test('ranked choices independently gated with explicit opt-in and read-only rewards',()=>{
 assert.match(ui,/rankLobby\('capabilities'/);
 assert.match(ui,/rankVisibility\('state'/);assert.match(ui,/rankVisibility\('set',world\.checked,domestic\.checked\)/);
 assert.match(ui,/verifiedCountryAvailable!==true/);assert.match(ui,/公開設定を保存/);
 assert.match(ui,/season_rewards/);assert.doesNotMatch(ui,/reward_claim|ranked_reward_grant/);
});

test('friend handoff verifies exact active private server room and captured authorization',()=>{
 assert.match(ui,/mushiverse:online-room-open-private/);
 assert.match(ui,/r\.room\?\.id!==id/);
 assert.match(ui,/\['ready','playing'\]\.includes\(r\.room\.status\)/);
 assert.match(ui,/request\.setHeader\('Authorization','Bearer '\+s\.access_token\)/);
});

test('private friend rematch requires a friend room and server-authorized exact replacement',()=>{
 assert.match(ui,/room\?\.friendInvite===true&&m\.finishReason==='ko'/);
 assert.match(ui,/request_friend_rematch/);
 assert.match(ui,/current\.room\?\.id!==r\.roomId/);
 assert.match(ui,/current\.room\?\.friendInvite!==true/);
});
