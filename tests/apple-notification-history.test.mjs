import assert from 'node:assert/strict';
import test from 'node:test';
import {checkNotificationHistory} from '../scripts/check-apple-notification-history.mjs';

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
