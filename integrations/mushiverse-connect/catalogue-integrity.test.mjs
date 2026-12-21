import test from 'node:test';
import assert from 'node:assert/strict';
import {rpc,tools} from './operations.mjs';

test('all seven operator tools are explicitly read-only and OAuth scoped', () => {
  assert.equal(tools.length, 7);
  assert.equal(new Set(tools.map(t => t.name)).size, 7);
  for (const tool of tools) {
    assert.equal(tool.annotations.readOnlyHint, true);
    assert.equal(tool.annotations.destructiveHint, false);
    assert.deepEqual(tool.securitySchemes, [{type:'oauth2',scopes:['operations.read']}]);
  }
});

test('catalogue pages expose exactly 400 unique cards without gaps', () => {
  const ids = new Set();
  for (let page = 1; page <= 8; page++) {
    const response = rpc({
      jsonrpc:'2.0', id:page, method:'tools/call',
      params:{name:'mushiverse_catalogue',arguments:{page}}
    }, '2025-11-25', null);
    assert.equal(response.error, undefined);
    const data = response.result.structuredContent;
    assert.equal(data.total, 400);
    assert.equal(data.pages, 8);
    assert.equal(data.page, page);
    assert.equal(data.items.length, 50);
    for (const card of data.items) {
      assert.equal(typeof card.id, 'string');
      assert.ok(card.id.length > 0);
      assert.equal(typeof card.name, 'string');
      assert.ok(card.name.length > 0);
      assert.ok(!ids.has(card.id), 'duplicate card ID: ' + card.id);
      ids.add(card.id);
    }
  }
  assert.equal(ids.size, 400);
});

test('invalid catalogue pages are rejected', () => {
  for (const page of [0,9,1.5,'1',null]) {
    const response = rpc({
      jsonrpc:'2.0',id:1,method:'tools/call',
      params:{name:'mushiverse_catalogue',arguments:{page}}
    }, '2025-11-25', null);
    assert.equal(response.error?.code, -32602);
  }
});
