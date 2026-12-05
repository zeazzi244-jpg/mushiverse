import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {checkNotificationHistory,replaySandboxRefund} from '../scripts/check-apple-notification-history.mjs';

const environment = 'Production';
const authorization = 'Bearer example-test-only';
const verifier = {
  async verifyAndDecodeNotification(payload) {
    if (payload === 'invalid') throw new Error('signature rejected');
    return {notificationType:payload, data:{signedTransactionInfo:payload}};
  },
  async verifyAndDecodeTransaction() {
    return {environment, bundleId:'com.rikuto.mushiverse', productId:'mushiverse.coins.100'};
  },
};

test('counts only verified signed refund events and follows Apple pagination', async () => {
  let pages = 0;
  const result = await checkNotificationHistory({environment, authorization, verifier,
    async fetchImpl(url, request) {
      assert.equal(url.origin,'https://api.storekit.apple.com');
      assert.equal(request.redirect,'error');
      pages++;
      if (pages === 1) {
        assert.equal(url.searchParams.has('paginationToken'),false);
        return Response.json({hasMore:true,paginationToken:'next',
          notificationHistory:[{signedPayload:'REFUND',sendAttempts:[{sendAttemptResult:'HTTP_SERVER_ERROR'}]}]});
      }
      assert.equal(url.searchParams.get('paginationToken'),'next');
      return Response.json({hasMore:false,notificationHistory:[
        {signedPayload:'REFUND_REVERSED'}, {signedPayload:'invalid'}]});
    },
  });
  assert.equal(pages, 2);
  assert.deepEqual(result, {verified:{REFUND:1,REFUND_REVERSED:1},
    coinRefunds:1,coinReversals:1,failedDeliveries:{REFUND:1},rejected:1});
});

test('fails on invalid pagination and reports only the Apple status code', async () => {
  await assert.rejects(checkNotificationHistory({environment,authorization,verifier,
    fetchImpl:async()=>Response.json({hasMore:true})}), /invalid_history_pagination/);
  await assert.rejects(checkNotificationHistory({environment,authorization,verifier,
    fetchImpl:async()=>new Response('private payload',{status:401})}), /apple_history_http_401/);
});

test('replays only a verified Sandbox refund for the matching purchase and rejects a newer reversal', async () => {
  const account = '123e4567-e89b-42d3-a456-426614174000';
  const fingerprint = createHash('sha256').update('100000:'+account).digest('hex');
  const notices = ['unrelated','target'];
  let forwarded = 0;
  const options = {environment:'Sandbox', authorization, fingerprint, verifier:{
    async verifyAndDecodeNotification(payload) {
      return {notificationType:payload==='reversed'?'REFUND_REVERSED':'REFUND',
        signedDate:payload==='reversed'?2:1,data:{environment:'Sandbox',signedTransactionInfo:payload}};
    },
    async verifyAndDecodeTransaction(payload) {
      const id=payload==='unrelated'?'100001':'100000';
      return {environment:'Sandbox',bundleId:'com.rikuto.mushiverse',productId:'mushiverse.coins.100',
        type:'Consumable',quantity:1,inAppOwnershipType:'PURCHASED',transactionId:id,originalTransactionId:id,appAccountToken:account};
    },
  }, async fetchImpl(url,request) {
    if (new URL(url).hostname==='api.storekit-sandbox.apple.com') {
      return Response.json({hasMore:false,notificationHistory:notices.map(signedPayload=>({signedPayload}))});
    }
    assert.equal(request.headers.Authorization,undefined);
    assert.deepEqual(JSON.parse(request.body),{signedPayload:'target'});
    forwarded++;
    return Response.json({ok:true,sandbox_disposition_recorded:true});
  }};
  assert.deepEqual(await replaySandboxRefund(options),{environment:'Sandbox',matchedSignedRefund:1,replayed:1});
  notices.push('reversed');
  await assert.rejects(replaySandboxRefund(options), /evidence_conflict/);
  await assert.rejects(replaySandboxRefund({...options,environment:'Production'}), /invalid_selection/);
  assert.equal(forwarded,1);
});
