(() => {
  'use strict';

  const element = id => document.getElementById(id);
  const setStatus = message => { element('status').textContent = message; };
  if (!window.supabase) {
    setStatus('認証機能を読み込めませんでした。ページを再読み込みしてください。');
    return;
  }
  const client = window.supabase.createClient('https://jhowxtdemlsmetcwhekr.supabase.co', 'sb_publishable_b2n0sVChm2zvGQ5qIbz8Cw_B-wCOtVJ', {
    auth: { persistSession: false, detectSessionInUrl: false },
  });
  let factorId = null;
  let busy = false;
  setStatus('ムシバースのアカウントでログインできます。');

  function clearSetup() {
    element('setup-key').textContent = '';
    element('setup').hidden = true;
    element('code').value = '';
  }

  function renderSession(user) {
    clearSetup();
    factorId = null;
    element('sign-in').hidden = Boolean(user);
    element('session').hidden = !user;
    element('account').textContent = user?.email ?? '';
    element('prepare').hidden = false;
    element('verify').hidden = true;
  }

  async function inspectFactors() {
    const { data: level, error: levelError } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (levelError) throw levelError;
    if (level.currentLevel === 'aal2') {
      clearSetup();
      element('prepare').hidden = true;
      element('verify').hidden = true;
      setStatus('MFA認証を確認しました。担当権限は別途登録されます。');
      return;
    }
    const { data, error } = await client.auth.mfa.listFactors();
    if (error) throw error;
    const verified = data.totp.find(factor => factor.status === 'verified');
    if (verified) {
      factorId = verified.id;
      element('prepare').hidden = true;
      element('verify').hidden = false;
      setStatus('登録済みの認証アプリに表示された6桁を入力してください。');
    } else {
      setStatus('「認証アプリを設定」からMFAを登録できます。');
    }
  }

  async function run(button, action, fallback) {
    if (busy) return;
    busy = true;
    if (button) button.disabled = true;
    try {
      await action();
    } catch {
      setStatus(fallback);
    } finally {
      if (button) button.disabled = false;
      busy = false;
    }
  }

  element('sign-in').addEventListener('submit', event => {
    event.preventDefault();
    run(event.submitter, async () => {
      const { data, error } = await client.auth.signInWithPassword({
        email: element('email').value.trim(),
        password: element('password').value,
      });
      element('password').value = '';
      if (error || !data.user) throw error ?? new Error('missing user');
      renderSession(data.user);
      await inspectFactors();
    }, 'ログインまたはMFA設定の確認に失敗しました。接続と入力を確認してください。');
  });
  element('prepare').addEventListener('click', event => {
    run(event.currentTarget, async () => {
      const { data, error } = await client.auth.mfa.enroll({ factorType: 'totp' });
      if (error) throw error;
      factorId = data.id;
      element('setup-key').textContent = data.totp.secret;
      element('setup').hidden = false;
      element('prepare').hidden = true;
      element('verify').hidden = false;
      setStatus('設定キーを登録したら、認証アプリに表示されたコードを入力してください。');
    }, 'MFA設定を開始できませんでした。接続を確認してください。');
  });
  element('verify').addEventListener('submit', event => {
    event.preventDefault();
    run(event.submitter, async () => {
      const code = element('code').value.trim();
      if (!factorId || !/^[0-9]{6}$/.test(code)) return;
      element('code').value = '';
      const { error } = await client.auth.mfa.challengeAndVerify({ factorId, code });
      if (error) throw error;
      await inspectFactors();
    }, '認証できませんでした。認証アプリの最新コードを入力してください。');
  });
  element('sign-out').addEventListener('click', event => {
    run(event.currentTarget, async () => {
      const { error } = await client.auth.signOut({ scope: 'local' });
      renderSession(null);
      if (error) throw error;
      setStatus('ログアウトしました。');
    }, '画面を閉じて、認証画面を再度開いてください。');
  });
})();
