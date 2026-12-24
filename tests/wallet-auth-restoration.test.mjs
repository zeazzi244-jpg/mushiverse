import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

const ui=readFileSync(new URL('../js/paid-gacha-wallet.js',import.meta.url),'utf8');
const edge=readFileSync(new URL('../supabase/functions/paid-gacha-wallet/index.ts',import.meta.url),'utf8');

test('wallet client remains syntactically valid after auth restore fix',()=>{
  const check=spawnSync(process.execPath,['--check','js/paid-gacha-wallet.js'],{encoding:'utf8'});
  assert.equal(check.status,0,check.stderr);
});

test('never display another account wallet when profile and Supabase session differ',()=>{
  assert.match(ui,/window\.user\?\.id !== data\.session\.user\.id\) return null/);
  assert.match(ui,/\(await sessionUser\(\)\)\?\.id!==user\.id/);
  assert.match(ui,/if\(!user\)\s*\{\s*resetAccountView\(\)/);
});

test('auth restoration retries status and offers actionable sync feedback',()=>{
  assert.match(ui,/onAuthStateChange\?/);
  assert.match(ui,/else void refresh\(\)/);
  assert.match(ui,/ログイン情報を同期中です/);
  assert.match(ui,/mushiverse:profile-account/);
});

test('wallet status is JWT-scoped and not writable from client display code',()=>{
  assert.match(edge,/read_unified_gacha_v1\",\{p_user_id:user\.id,p_page:page\}/);
  assert.match(ui,/action:'unified_status'/);
  assert.doesNotMatch(ui,/\.from\(['\"]gacha_(?:coin|earned)_wallets/);
});
