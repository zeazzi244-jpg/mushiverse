import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = html.indexOf('let backendSync=null,authSubscribed=false,authRevision=0');
const end = html.indexOf('function init(){', start);
assert.ok(start >= 0 && end > start, 'startup authentication source found');
const source = html.slice(start, end);
const signedIn = { data: { session: { user: { id: 'synthetic-user' } } }, error: null };
const signedOut = { data: { session: null }, error: null };
function harness(getSession, online = false) {
  let callback, loaded = 0;
  const timers = [];
  const c = { window: {}, user: null, authRestorePending: true, authRestoreError: false, syncedBillingPlan: null,
    db: { auth: { onAuthStateChange(fn) { callback = fn; }, getSession } }, navigator: { onLine: online },
    authUI() {}, document: { dispatchEvent() {} }, Event: class {}, $: () => null,
    authText: x => x, console: { warn() {} }, setTimeout(fn) { timers.push(fn); },
    load: async () => { loaded++; }, syncBillingGuard: async () => {}, syncBillingPlan: async () => {}, render() {}, handleBillingReturn: async () => {} };
  vm.createContext(c); vm.runInContext(source, c);
  return { run: () => vm.runInContext('syncStartupBackend()', c), event: (e, s) => callback(e, s), c, timers, loaded: () => loaded };
}
test('offline startup restores SDK session without calling protected network reads', async () => {
  const h = harness(async () => signedIn); await h.run();
  assert.equal(h.c.window.user.id, 'synthetic-user'); assert.equal(h.loaded(), 0);
});
test('temporary refresh failure preserves previous authenticated identity; retry succeeds', async () => {
  let response = signedIn; const h = harness(async () => response); await h.run();
  response = { data: { session: null }, error: { name: 'AuthRetryableFetchError' } }; await h.run();
  assert.equal(h.c.window.user.id, 'synthetic-user');
  response = signedIn; await h.run(); assert.equal(h.c.window.user.id, 'synthetic-user');
});
test('initial null callback does not erase a real restored session', async () => {
  let finish; const h = harness(() => new Promise(r => { finish = r; })); const p = h.run();
  h.event('INITIAL_SESSION', null); assert.equal(h.c.window.user, undefined);
  finish(signedIn); await p; assert.equal(h.c.window.user.id, 'synthetic-user');
});
test('explicit sign-out wins over stale in-flight result', async () => {
  let finish; const h = harness(() => new Promise(r => { finish = r; })); const p = h.run();
  h.event('SIGNED_OUT', null); finish(signedIn); await p;
  assert.equal(h.c.window.user, null); assert.ok(h.timers.length > 0);
  h.event('INITIAL_SESSION', signedIn.data.session); assert.equal(h.c.window.user, null);
});
test('missing session resolves to guest, not a saved account identifier', async () => {
  const h = harness(async () => signedOut); await h.run(); assert.equal(h.c.window.user, null);
});

test('resolved initial callback beats a stale null lookup', async () => {
  let finish;
  const h = harness(() => new Promise(r => { finish = r; }));
  const p = h.run();
  h.event('INITIAL_SESSION', signedIn.data.session);
  assert.equal(h.c.window.user.id, 'synthetic-user');
  finish(signedOut);
  await p;
  assert.equal(h.c.window.user.id, 'synthetic-user');
});
test('late initial callback cannot replace a completed restored account', async () => {
  const h = harness(async () => signedIn);
  await h.run();
  h.event('INITIAL_SESSION', {user: {id:'different-account'}});
  assert.equal(h.c.window.user.id, 'synthetic-user');
});
test('completed guest restore cannot be overwritten by a stale initial account', async () => {
  const h = harness(async () => signedOut);
  await h.run();
  h.event('INITIAL_SESSION', signedIn.data.session);
  assert.equal(h.c.window.user,null);
});
test('explicit different account sign-in wins over stale first account lookup', async () => {
  let finish;
  const h = harness(() => new Promise(r => { finish = r; }));
  const p = h.run();
  h.event('SIGNED_IN', {user: {id:'new-account'}});
  finish(signedIn);
  await p;
  h.event('INITIAL_SESSION', signedIn.data.session);
  assert.equal(h.c.window.user.id,'new-account');
});
test('synchronous initial callback wins over a stale getSession result', async () => {
  const h = harness(async () => signedOut);
  h.c.db.auth.onAuthStateChange=fn=>fn('INITIAL_SESSION',signedIn.data.session);
  await h.run();
  assert.equal(h.c.window.user.id,'synthetic-user');
});

test('cold-start temporary restore error stays unknown, never requests a second login, and retries the same SDK session', async () => {
  let response={data:{session:null},error:{name:'AuthRetryableFetchError'}};
  const h=harness(async()=>response);
  await h.run();
  assert.equal(h.c.authRestorePending,true);
  assert.equal(h.c.authRestoreError,true);
  assert.equal(h.c.window.user,undefined);
  assert.equal(h.loaded(),0);
  response=signedIn;
  await h.run();
  assert.equal(h.c.window.user.id,'synthetic-user');
  assert.equal(h.c.authRestorePending,false);
  assert.equal(h.c.authRestoreError,false);
});
test('definitive missing session or explicit sign-out still resolves the guest/login UI after a failed refresh', async () => {
  let response={data:{session:null},error:{name:'AuthRetryableFetchError'}};
  const h=harness(async()=>response);await h.run();
  response={data:{session:null},error:{name:'AuthSessionMissingError'}};
  await h.run();
  assert.equal(h.c.window.user,null);
  assert.equal(h.c.authRestorePending,false);
  assert.equal(h.c.authRestoreError,false);
  response={data:{session:null},error:{name:'AuthRetryableFetchError'}};
  const h2=harness(async()=>response);await h2.run();
  h2.event('SIGNED_OUT',null);
  assert.equal(h2.c.window.user,null);
  assert.equal(h2.c.authRestorePending,false);
  assert.equal(h2.c.authRestoreError,false);
});

test('native bridge temporarily unavailable: retry initializes client without revealing login form or guest state', async()=>{
  const h=harness(async()=>signedIn);
  const eventual=h.c.db;
  h.c.db=null;
  h.c.initializeBackendClient=()=>false;
  await h.run();
  assert.equal(h.c.authRestorePending,true);
  assert.equal(h.c.authRestoreError,true);
  assert.equal(h.c.window.user,undefined);
  h.c.initializeBackendClient=()=>{h.c.db=eventual;return true};
  await h.run();
  assert.equal(h.c.window.user.id,'synthetic-user');
  assert.equal(h.c.authRestorePending,false);
});

test('native cold-start late bridge performs bounded retries without changing browser missing-library behavior',()=>{
 const start=html.indexOf('function init(){');
 const end=html.indexOf("\ndocument.addEventListener('DOMContentLoaded'",start);
 assert.ok(start>=0&&end>start);
 const init=html.slice(start,end);
 function startup(native){
  const calls=[],timers=[];
  const c={authRestorePending:true,authRestoreError:true,db:undefined,authUI(){calls.push('auth')},render(){calls.push('render')},toast(){calls.push('toast')},
   window:{location:native?{protocol:'capacitor:',hostname:'localhost'}:{protocol:'https:',hostname:'example.invalid'},
   dispatchEvent(){},addEventListener(){},setTimeout(fn,ms){timers.push([fn,ms])}},document:{addEventListener(){}},
   syncStartupBackend(){calls.push('sync')},Event:class{},setInterval(){},console:{error(){}}};
  vm.runInNewContext(init+';init()',c);return {calls,timers,c};
 }
 const web=startup(false);assert.equal(web.timers.length,0);assert.equal(web.calls.includes('sync'),false);
 const ios=startup(true);assert.deepEqual(ios.timers.map(x=>x[1]),[350,1200,3000]);assert.equal(ios.calls.includes('sync'),false);
 ios.timers[0][0]();assert.ok(ios.calls.includes('sync'));
 ios.c.authRestorePending=false;ios.c.authRestoreError=false;ios.timers[1][0]();ios.timers[2][0]();
 assert.equal(ios.calls.filter(x=>x==='sync').length,1);
});
