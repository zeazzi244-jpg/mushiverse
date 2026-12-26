/* Supabase's async storage contract, backed by iOS Keychain when native. */
(function (root) {
  'use strict';
  const KEY = 'sb-jhowxtdemlsmetcwhekr-auth-token';
  const FLOW_INDEX = KEY + '-flows-code-verifier';
  const FLOW_PREFIX = KEY + '-flow-';
  const FLOW_SUFFIX = '-code-verifier';
  const keys = [KEY, KEY + '-code-verifier', KEY + '-user', FLOW_INDEX];
  // @supabase/auth-js also persists per-PKCE-flow verifiers and their index.
  // Restrict to the bundled SDK's 8–64 ASCII URL-safe flow identifier format.
  const flowIdAllowed = id => typeof id === 'string' && id.length >= 8 && id.length <= 64 && !/[^a-zA-Z0-9_-]/.test(id);
  const flowKey = id => FLOW_PREFIX + id + FLOW_SUFFIX;
  const allowed = key => typeof key === 'string' && (keys.includes(key) ||
    (key.startsWith(FLOW_PREFIX) && key.endsWith(FLOW_SUFFIX) && flowIdAllowed(key.slice(FLOW_PREFIX.length, -FLOW_SUFFIX.length))));
  function create(bridge, legacy) {
    if (!bridge?.readSession || !bridge?.storeSession || !bridge?.forgetSession) throw Error('Native auth storage unavailable');
    let pending = Promise.resolve();
    function run(key, operation) {
      if (!allowed(key)) return Promise.reject(Error('Unsupported auth storage key'));
      const task = pending.then(operation);
      pending = task.catch(() => {});
      return task;
    }
    const readLegacy = key => legacy?.getItem(key) ?? null;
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
        // Only an explicit removal marks a session as forgotten.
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
      async clear() {
        // Clear the credential first; then clear any SDK-managed PKCE flow
        // verifiers so an account deletion cannot leave usable auth material.
        await storage.removeItem(KEY);
        let ids = [];
        const encoded = await storage.getItem(FLOW_INDEX);
        try { const parsed = JSON.parse(encoded ?? 'null'); if (Array.isArray(parsed)) ids = parsed.filter(flowIdAllowed); } catch {}
        for (const id of new Set(ids)) await storage.removeItem(flowKey(id));
        for (const key of keys.slice(1)) await storage.removeItem(key);
      }
    };
    return storage;
  }
  function authOptions(runtime = root) {
    const options = { storageKey: KEY, persistSession: true, autoRefreshToken: true };
    if (runtime.Capacitor?.getPlatform?.() === 'ios' && runtime.Capacitor?.isNativePlatform?.() === true) {
      const legacy = { getItem: key => runtime.localStorage.getItem(key),
        removeItem: key => runtime.localStorage.removeItem(key) };
      options.storage = create(runtime.Capacitor.Plugins?.MushiverseAuthStorage, legacy);
    }
    return options;
  }
  const api = Object.freeze({ KEY, create, authOptions });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.mushiverseAuthSession = api;
})(typeof window !== 'undefined' ? window : globalThis);
