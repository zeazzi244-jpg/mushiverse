/* Supabase's async storage contract, backed by iOS Keychain when native. */
(function (root) {
  'use strict';
  const KEY = 'sb-jhowxtdemlsmetcwhekr-auth-token';
  const FLOW_INDEX = KEY + '-flows-code-verifier';
  const FLOW_PREFIX = KEY + '-flow-';
  const FLOW_SUFFIX = '-code-verifier';
  // Deliberately non-sensitive: no owner IDs, tokens, cookie values or passwords.
  let diagnostic = 'AUTH-UNINITIALIZED', refreshDiagnostic = null;
  const report = (key, code) => { if (key === KEY) diagnostic = code; };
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
      const task = pending.then(operation).catch(error => {
        report(key, 'AUTH-STORAGE-RETRY');
        throw error;
      });
      pending = task.catch(() => {});
      return task;
    }
    const readLegacy = key => legacy?.getItem(key) ?? null;
    const forgetLegacy = key => { try { legacy?.removeItem(key); } catch { /* Native tombstone blocks legacy resurrection. */ } };
    // Do not delete the only legacy credential until native storage confirms
    // the exact committed bytes. A resolved bridge call alone is insufficient.
    async function storeVerified(key, value) {
      await bridge.storeSession({ key, value });
      const committed = await bridge.readSession({ key });
      if (committed?.state !== 'value' || committed.value !== value)
        throw Error('Native auth storage write not verified');
      forgetLegacy(key);
      if (key === KEY) refreshDiagnostic = null;
      report(key, 'AUTH-SAVED');
    }
    async function read(key) {
      const result = await bridge.readSession({ key });
      if (result?.state === 'value' && typeof result.value === 'string') {
        forgetLegacy(key);
        report(key, 'AUTH-RESTORED');
        return result.value;
      }
      if (result?.state === 'forgotten') { forgetLegacy(key); report(key, 'AUTH-FORGOTTEN'); return null; }
      if (result?.state !== 'missing') throw Error('Native auth storage read failed');
      const old = readLegacy(key);
      if (old !== null) {
        await storeVerified(key, old);
        report(key, 'AUTH-MIGRATED');
        return old;
      }
      // Only an explicit removal marks a session as forgotten.
      report(key, 'AUTH-NOT-FOUND');
      return null;
    }
    async function forget(key) {
      await bridge.forgetSession({ key });
      if ((await bridge.readSession({ key }))?.state !== 'forgotten')
        throw Error('Native auth storage removal not verified');
      forgetLegacy(key);
      report(key, 'AUTH-FORGOTTEN');
    }
    const storage = {
      getItem(key) { return run(key, () => read(key)); },
      setItem(key, value) { return run(key, async () => {
        if (typeof value !== 'string') throw Error('Invalid auth storage value');
        await storeVerified(key, value);
      }); },
      removeItem(key) { return run(key, () => forget(key)); },
      clear(expectedUserId) {
        // A clear is one serialized operation, never a series of separately
        // queued removals. An old deletion callback must not erase a new owner.
        return run(KEY, async () => {
          if(expectedUserId!==undefined) {
            const current=await read(KEY);
            if(current!==null) {
              let uid=null;
              try { uid=JSON.parse(current)?.user?.id??null; } catch {}
              if(!uid||uid!==expectedUserId)throw Error('Authentication storage owner changed');
            }
          }
          await forget(KEY);
          let ids = [];
          const encoded = await read(FLOW_INDEX);
          try { const parsed = JSON.parse(encoded ?? 'null'); if (Array.isArray(parsed)) ids = parsed.filter(flowIdAllowed); } catch {}
          for (const id of new Set(ids)) await forget(flowKey(id));
          for (const key of keys.slice(1)) await forget(key);
        });
      }
    };
    return storage;
  }
  function authOptions(runtime = root) {
    const options = { storageKey: KEY, persistSession: true, autoRefreshToken: true };
    // The fixed native WKWebView origin is authoritative even if the bridge
    // has not been injected yet. Never silently construct a browser-storage
    // client in this shell, because it would remain selected for the process.
    const nativeOrigin = runtime.location?.protocol === 'capacitor:' && runtime.location?.hostname === 'localhost';
    const nativePlatform = runtime.Capacitor?.getPlatform?.() === 'ios' && runtime.Capacitor?.isNativePlatform?.() === true;
    if (nativeOrigin || nativePlatform) {
      diagnostic = 'AUTH-BRIDGE-WAIT';
      if (!nativePlatform) throw Error('Native auth bridge not ready');
      const legacy = { getItem: key => runtime.localStorage.getItem(key),
        removeItem: key => runtime.localStorage.removeItem(key) };
      options.storage = create(runtime.Capacitor.Plugins?.MushiverseAuthStorage, legacy);
      diagnostic = 'AUTH-KEYCHAIN-WAIT';
    } else { diagnostic = 'AUTH-WEB'; }
    return options;
  }
  function recordRefreshStatus(status) {
    refreshDiagnostic = [400, 401, 403].includes(status) ? 'AUTH-REFRESH-REJECTED' :
      [408, 425, 429].includes(status) ? 'AUTH-REFRESH-WAIT' : null;
  }
  const api = Object.freeze({ KEY, create, authOptions, recordRefreshStatus,
    getDiagnostic: () => diagnostic === 'AUTH-WEB' ? diagnostic : (refreshDiagnostic || diagnostic) });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.mushiverseAuthSession = api;
})(typeof window !== 'undefined' ? window : globalThis);
