import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

test('operator setup verifies TOTP without persisting a session or granting a role', async () => {
  const source = readFileSync(new URL('../js/apple-refund-operator-mfa.js', import.meta.url), 'utf8');
  const nodes = new Map();
  const calls = [];
  let level = 'aal1';
  function element(id) {
    if (!nodes.has(id)) nodes.set(id, { value:'', textContent:'', handlers:{},
      addEventListener(type, fn) { this.handlers[type]=fn; },
    });
    return nodes.get(id);
  }
  const result = data => ({data,error:null});
  const client = { auth: {
    async signInWithPassword() { return result({user:{email:'operator@example.invalid'}}); },
    mfa: {
      async getAuthenticatorAssuranceLevel() { return result({currentLevel:level}); },
      async listFactors() { return result({totp:[]}); },
      async enroll(options) {
        calls.push(options.factorType);
        return result({id:'fake-factor',totp:{secret:'local-test-key'}});
      },
      async challengeAndVerify(options) {
        calls.push(options.factorId);
        level='aal2';
        return result(null);
      },
    },
  }};
  let settings;
  vm.runInNewContext(source, {window:{supabase:{createClient(_url,_key,options) {
    settings=options.auth;
    return client;
  }}},document:{getElementById: element}});
  async function perform(id,type) {
    element(id).handlers[type]({preventDefault(){},submitter:{},currentTarget:{},});
    await new Promise(resolve=>setImmediate(resolve));
  }
  element('email').value='operator@example.invalid';
  element('password').value='local-fixture-only';
  await perform('sign-in','submit');
  assert.equal(settings.persistSession,false);
  assert.equal(element('password').value,'');
  await perform('prepare','click');
  assert.equal(element('setup-key').textContent,'local-test-key');
  element('code').value='123456';
  await perform('verify','submit');
  assert.deepEqual(calls,['totp','fake-factor']);
  assert.equal(element('setup-key').textContent,'');
  assert.equal(element('code').value,'');
  assert.match(element('status').textContent,/担当権限は別途登録/);
});
