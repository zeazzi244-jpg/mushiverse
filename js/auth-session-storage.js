/* Supabase's async storage contract, backed by iOS Keychain when native. */
(function (root) {
  'use strict';
  const KEY = 'sb-jhowxtdemlsmetcwhekr-auth-token';
  const keys = [KEY, KEY + '-code-verifier', KEY + '-user'];
  function create(bridge, legacy) {
    if (!bridge?.readSession || !bridge?.storeSession || !bridge?.forgetSession) throw Error('Native auth storage unavailable');
    let pending = Promise.resolve();
    function run(key, operation) {
      if (!keys.includes(key)) return Promise.reject(Error('Unsupported auth storage key'));
      const task = pending.then(operation);
      pending = task.catch(() => {});
      return task;
    }
    const readLegacy = key => { try { return legacy?.getItem(key) ?? null; } catch { return null; } };
    const forgetLegacy = key => { try { legacy?.removeItem(key); } catch { /* Native tombstone blocks legacy resurrection. */ } };
    const storage = {
      getItem(key) { return run(key, async () => {
        const result = await bridge.readSession({ key });
        if (result?.state === 'value' && typeof result.value === 'string') {
          forgetLegacy(key);
          return result.value;
        }
        if (result?.state === 'forgotten') { forgetLegacy(key); return null; }
        if (result?.state !== 'missing') throw Error('Native auth storage read failed');
        const old = readLegacy(key);
        if (old !== null) {
          await bridge.storeSession({ key, value: old });
          forgetLegacy(key);
          return old;
        }
        // A native tombstone is persisted so a stale legacy copy cannot return after sign-out.
        await bridge.forgetSession({ key });
        return null;
      }); },
      setItem(key, value) { return run(key, async () => {
        if (typeof value !== 'string') throw Error('Invalid auth storage value');
        await bridge.storeSession({ key, value });
        forgetLegacy(key);
      }); },
      removeItem(key) { return run(key, async () => {
        forgetLegacy(key);
        await bridge.forgetSession({ key });
      }); },
      async clear() { for (const key of keys) await storage.removeItem(key); }
    };
    return storage;
  }
  function authOptions(runtime = root) {
    const options = { storageKey: KEY, persistSession: true, autoRefreshToken: true };
    if (runtime.Capacitor?.getPlatform?.() === 'ios' && runtime.Capacitor?.isNativePlatform?.() === true) {
      let legacy;
      try { legacy = runtime.localStorage; } catch { /* A blocked legacy store does not affect Keychain. */ }
      options.storage = create(runtime.Capacitor.Plugins?.MushiverseAuthStorage, legacy);
    }
    return options;
  }
  const api = Object.freeze({ KEY, create, authOptions });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.mushiverseAuthSession = api;
})(typeof window !== 'undefined' ? window : globalThis);
