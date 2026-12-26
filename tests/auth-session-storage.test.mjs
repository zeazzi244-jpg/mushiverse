import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const context = { window: {} }; vm.createContext(context);
vm.runInContext(readFileSync(new URL('../js/auth-session-storage.js', import.meta.url), 'utf8'), context);
const { KEY, create, authOptions } = context.window.mushiverseAuthSession;
function fixture() {
  const native = new Map(), old = new Map();
  const bridge = {
    async readSession({ key }) { return !native.has(key) ? { state: 'missing' } : native.get(key) === null ? { state: 'forgotten' } : { state: 'value', value: native.get(key) }; },
    async storeSession({ key, value }) { native.set(key, value); },
    async forgetSession({ key }) { native.set(key, null); }
  };
  const local = { getItem: k => old.get(k) ?? null, removeItem: k => old.delete(k) };
  return { native, old, bridge, local, reopen: () => create(bridge, local) };
}
test('login and refresh survive process recreation without local storage', async () => {
  const f = fixture(); await f.reopen().setItem(KEY, 'synthetic-session');
  assert.equal(await f.reopen().getItem(KEY), 'synthetic-session');
  await f.reopen().setItem(KEY, 'synthetic-refreshed');
  assert.equal(await f.reopen().getItem(KEY), 'synthetic-refreshed');
  assert.equal(f.old.has(KEY), false);
});
test('migration preserves unrelated local wallet/cards and prefers native session', async () => {
  const f = fixture(); f.old.set(KEY, 'old'); f.old.set('mushiverse-wallet', 'untouched');
  assert.equal(await f.reopen().getItem(KEY), 'old'); assert.equal(f.old.has(KEY), false);
  f.old.set(KEY, 'stale'); assert.equal(await f.reopen().getItem(KEY), 'old');
  assert.equal(f.old.get('mushiverse-wallet'), 'untouched');
});
test('logout and account deletion prevent stale migration', async () => {
  const f = fixture(); const s = f.reopen(); await s.setItem(KEY, 'synthetic-session');
  await s.setItem(KEY + '-code-verifier', 'synthetic-verifier'); await s.clear();
  f.old.set(KEY, 'stale'); assert.equal(await f.reopen().getItem(KEY), null);
  assert.equal(await f.reopen().getItem(KEY + '-code-verifier'), null);
});
test('native storage read failure does not fall back to legacy credentials', async () => {
  const f = fixture(); f.old.set(KEY, 'stale'); f.bridge.readSession = async () => { throw Error('locked'); };
  await assert.rejects(f.reopen().getItem(KEY)); assert.equal(f.old.get(KEY), 'stale');
});
test('failed migration preserves original; subsequent retry works', async () => {
  const f = fixture(); f.old.set(KEY, 'old'); const save = f.bridge.storeSession;
  f.bridge.storeSession = async () => { throw Error('locked'); }; const s = f.reopen();
  await assert.rejects(s.getItem(KEY)); assert.equal(f.old.get(KEY), 'old');
  f.bridge.storeSession = save; assert.equal(await s.getItem(KEY), 'old');
});
test('only auth keys allowed; web uses existing browser storage settings', async () => {
  const f = fixture(); await assert.rejects(f.reopen().removeItem('mushiverse-wallet'));
  const opts = authOptions({}); assert.equal(opts.persistSession, true); assert.equal(opts.autoRefreshToken, true); assert.equal(opts.storage, undefined);
  assert.throws(() => authOptions({Capacitor: { getPlatform: () => 'ios', isNativePlatform: () => true }}));
});

test('temporary legacy storage failure before migration retries without marking the session forgotten', async () => {
  const f=fixture();
  const runtime={Capacitor:{getPlatform:()=>'ios',isNativePlatform:()=>true,Plugins:{MushiverseAuthStorage:f.bridge}}};
  let locked=true;
  Object.defineProperty(runtime,'localStorage',{get(){if(locked)throw Error('locked');return f.local;}});
  f.old.set(KEY,'synthetic-old');
  const storage=authOptions(runtime).storage;
  await assert.rejects(storage.getItem(KEY));
  assert.equal(f.native.has(KEY),false);
  locked=false;
  assert.equal(await storage.getItem(KEY),'synthetic-old');
});


test('concurrent refresh and logout remain ordered across native storage calls', async () => {
  const f=fixture(), storage=f.reopen();
  const writes=[storage.setItem(KEY,'old'),storage.setItem(KEY,'refreshed'),storage.removeItem(KEY)];
  await Promise.all(writes);
  assert.equal(await f.reopen().getItem(KEY),null);
  assert.equal(f.native.get(KEY),null);
});

test('concurrent reads wait for a pending token refresh', async () => {
  const f=fixture(), storage=f.reopen();
  const pending=storage.setItem(KEY,'refreshed');
  const read=storage.getItem(KEY);
  await pending;
  assert.equal(await read,'refreshed');
});

test('native storage supports strictly bounded current SDK PKCE flow keys and index', async () => {
  const f=fixture(), s=f.reopen();
  const index=KEY+'-flows-code-verifier';
  const id='fixture_0123456789';
  const flow=KEY+'-flow-'+id+'-code-verifier';
  f.old.set(flow,'"legacy-verifier"');
  assert.equal(await s.getItem(flow),'"legacy-verifier"');
  assert.equal(f.old.has(flow),false);
  await s.setItem(index,JSON.stringify([id]));
  await s.setItem(KEY,'synthetic-session');
  await s.clear();
  f.old.set(flow,'"old-stale-verifier"');
  assert.equal(await f.reopen().getItem(flow),null);
  assert.equal(await f.reopen().getItem(index),null);
  assert.equal(await f.reopen().getItem(KEY),null);
  for(const invalid of ['short','x'.repeat(65),'bad/path12','longline\n','日本語12345678']){
    await assert.rejects(s.setItem(KEY+'-flow-'+invalid+'-code-verifier','never'));
  }
  await assert.rejects(s.getItem('another-project-flow-'+id+'-code-verifier'));
});
