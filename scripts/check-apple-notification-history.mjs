import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {parseApplePrivateKey, tokenForApple} from './check-apple-server-notification.mjs';
import {isAppleCoinProduct} from '../supabase/functions/_shared/apple-coin-transaction-policy.mjs';

const bundleId = 'com.rikuto.mushiverse';
const appId = 6826061606;
const hosts = {
  Production: 'https://api.storekit.apple.com',
  Sandbox: 'https://api.storekit-sandbox.apple.com',
};
const roots = {
  'AppleRootCA-G2.cer': 'c2b9b042dd57830e7d117dac55ac8ae19407d38e41d88f3215bc3a890444a050',
  'AppleRootCA-G3.cer': '63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179',
};
const knownTypes = new Set(['REFUND', 'REFUND_REVERSED', 'TEST', 'ONE_TIME_CHARGE',
  'REFUND_DECLINED', 'CONSUMPTION_REQUEST']);

export async function checkNotificationHistory({environment, authorization, verifier, fetchImpl=fetch, onVerifiedCoinDisposition, now=Date.now()}) {
  if (!Object.hasOwn(hosts, environment)) throw Error('invalid_environment');
  const summary = {verified: {}, coinRefunds: 0, coinReversals: 0, failedDeliveries: {}, rejected: 0};
  const request = {startDate: now - 3 * 86400000, endDate: now};
  let token;
  const seenTokens = new Set();
  for (let page=0; page<20; page++) {
    const url = new URL('/inApps/v1/notifications/history', hosts[environment]);
    if (token) url.searchParams.set('paginationToken', token);
    const response = await fetchImpl(url, {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(20000),
      headers:{Authorization:authorization, 'Content-Type':'application/json'},
      body:JSON.stringify(request),
    });
    if (!response.ok) throw Error('apple_history_http_' + response.status);
    const history = await response.json();
    if (!history || typeof history.hasMore !== 'boolean' ||
        (history.notificationHistory !== undefined && !Array.isArray(history.notificationHistory))) {
      throw Error('invalid_history_response');
    }
    for (const item of history.notificationHistory ?? []) {
      try {
        const notification = await verifier.verifyAndDecodeNotification(item.signedPayload);
        const rawType = notification.notificationType;
        const type = knownTypes.has(rawType) ? rawType : 'OTHER';
        summary.verified[type] = (summary.verified[type] ?? 0) + 1;
        const attempts = item.sendAttempts;
        if (Array.isArray(attempts) && attempts.length &&
            attempts.every(attempt => attempt.sendAttemptResult !== 'SUCCESS')) {
          summary.failedDeliveries[type] = (summary.failedDeliveries[type] ?? 0) + 1;
        }
        if (type === 'REFUND' || type === 'REFUND_REVERSED') {
          const tx = await verifier.verifyAndDecodeTransaction(notification.data?.signedTransactionInfo);
          if (tx.bundleId !== bundleId || tx.environment !== environment || !isAppleCoinProduct(tx.productId)) continue;
          if (onVerifiedCoinDisposition) {
            onVerifiedCoinDisposition({notification, tx, signedPayload:item.signedPayload});
          }
          if (type === 'REFUND') summary.coinRefunds++;
          else summary.coinReversals++;
        }
      } catch {
        // Raw JWS, transaction details, and errors from the library are private.
        summary.rejected++;
      }
    }
    if (!history.hasMore) return summary;
    token = history.paginationToken;
    if (typeof token !== 'string' || !token || token.length > 4096 || seenTokens.has(token)) {
      throw Error('invalid_history_pagination');
    }
    seenTokens.add(token);
  }
  throw Error('history_page_limit_exceeded');
}

export async function replaySandboxRefund({environment, fingerprint, authorization, verifier, fetchImpl=fetch}) {
  if (environment !== 'Sandbox' || !/^[0-9a-f]{64}$/.test(fingerprint ?? '')) {
    throw Error('sandbox_refund_replay_invalid_selection');
  }
  const matching = [];
  const summary = await checkNotificationHistory({environment,authorization,verifier,fetchImpl,
    onVerifiedCoinDisposition({notification,tx,signedPayload}) {
      if (notification.data?.environment !== 'Sandbox' || tx.productId !== 'mushiverse.coins.100' ||
          tx.type !== 'Consumable' || tx.quantity !== 1 || tx.inAppOwnershipType !== 'PURCHASED' ||
          !/^[0-9]{6,30}$/.test(tx.transactionId ?? '') || tx.originalTransactionId !== tx.transactionId ||
          typeof tx.appAccountToken !== 'string' || !Number.isSafeInteger(notification.signedDate)) return;
      const match = createHash('sha256').update(tx.transactionId + ':' + tx.appAccountToken.toLowerCase()).digest('hex');
      if (match === fingerprint) matching.push({notification,signedPayload});
    },
  });
  if (summary.rejected || !matching.length) throw Error('sandbox_refund_replay_evidence_missing');
  matching.sort((a,b)=>b.notification.signedDate-a.notification.signedDate);
  const [latest, second] = matching;
  if (latest.notification.notificationType !== 'REFUND' ||
      (second?.notification.signedDate === latest.notification.signedDate && second.signedPayload !== latest.signedPayload)) {
    throw Error('sandbox_refund_replay_evidence_conflict');
  }
  // Forward the original Apple-signed message. The webhook independently
  // verifies both signatures and the Sandbox wallet applies it idempotently.
  const response = await fetchImpl('https://jhowxtdemlsmetcwhekr.supabase.co/functions/v1/apple-refund-notifications',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(25000),
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({signedPayload:latest.signedPayload}),
  });
  const result = await response.json().catch(()=>null);
  if (result?.error === 'refund_percentage_unavailable') throw Error('sandbox_refund_replay_amount_unavailable');
  if (!response.ok || result?.sandbox_disposition_recorded !== true) throw Error('sandbox_refund_replay_webhook_rejected');
  return {environment,matchedSignedRefund:1,replayed:1};
}

async function main() {
  if (process.env.GITHUB_REF !== 'refs/heads/main') throw Error('unexpected_ref');
  const environment = process.env.APPLE_IAP_TEST_ENVIRONMENT;
  const require = createRequire(new URL('../services/apple-sandbox-verifier/package.json', import.meta.url));
  const {SignedDataVerifier} = require('@apple/app-store-server-library');
  const certificates = await Promise.all(Object.entries(roots).map(async ([name, fingerprint]) => {
    const response = await fetch('https://www.apple.com/certificateauthority/' + name, {
      redirect:'error', signal:AbortSignal.timeout(15000),
    });
    if (!response.ok) throw Error('apple_root_download_failed');
    const certificate = Buffer.from(await response.arrayBuffer());
    if (createHash('sha256').update(certificate).digest('hex') !== fingerprint) throw Error('apple_root_fingerprint_mismatch');
    return certificate;
  }));
  const {APPLE_IAP_PRIVATE_KEY_P8:rawKey, APPLE_IAP_PRIVATE_KEY_P8_BASE64:keyBase64,
    APPLE_IAP_KEY_ID:keyId, APPLE_IAP_ISSUER_ID:issuerId} = process.env;
  const authorization = 'Bearer ' + tokenForApple({keyId, issuerId, privateKey:parseApplePrivateKey({rawKey,keyBase64})});
  const verifier = new SignedDataVerifier(certificates, true, environment, bundleId,
    environment === 'Production' ? appId : undefined);
  if (process.env.APPLE_IAP_OPERATION === 'Replay Sandbox refund') {
    const result = await replaySandboxRefund({environment,authorization,verifier,
      fingerprint:process.env.APPLE_IAP_SANDBOX_REFUND_FINGERPRINT});
    console.log(JSON.stringify(result));
    return;
  }
  const summary = await checkNotificationHistory({environment, authorization, verifier});
  console.log(JSON.stringify({environment, ...summary}));
  if (summary.rejected) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    const code = error?.message;
    console.error(typeof code === 'string' && /^(?:apple_history_http_[1-5][0-9]{2}|sandbox_refund_replay_[a-z_]+)$/.test(code)
      ? code : 'apple_notification_history_check_failed');
    process.exitCode = 1;
  });
}
