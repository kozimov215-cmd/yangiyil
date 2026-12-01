'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../server');
test('health, readiness, webhook authentication and update validation', async () => {
  let ready = false; const updates = [];
  const server = createServer({ secret: 'test-secret', isReady: () => ready, bot: { processUpdate: u => updates.push(u) } });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal((await fetch(base + '/healthz')).status, 200);
    assert.equal((await fetch(base + '/readyz')).status, 503);
    const post = (body, secret = 'test-secret') => fetch(base + '/telegram/webhook', { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': secret }, body });
    assert.equal((await post('{}', 'wrong')).status, 403);
    assert.equal((await post('{"update_id":1}')).status, 503);
    ready = true;
    assert.equal((await fetch(base + '/readyz')).status, 200);
    assert.equal((await post('broken')).status, 400);
    assert.equal((await post('{}')).status, 400);
    assert.equal((await post('{"update_id":42}')).status, 200);
    assert.deepEqual(updates, [{ update_id: 42 }]);
    assert.equal((await post('x'.repeat(1024 * 1024 + 1))).status, 413);
  } finally { await new Promise(r => server.close(r)); }
});
test('webhook acknowledges only after processing succeeds and returns 500 for failures', async () => {
  let done = false;
  const server = createServer({ secret: 'test-secret', isReady: () => true, bot: { processUpdate: async u => {
    await new Promise(r => setTimeout(r, 20));
    if (u.update_id === 2) throw new Error('Database unavailable');
    done = true;
  } } });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  try {
    const post = id => fetch(`http://127.0.0.1:${server.address().port}/telegram/webhook`, { method: 'POST',
      headers: { 'x-telegram-bot-api-secret-token': 'test-secret' }, body: JSON.stringify({ update_id: id }) });
    assert.equal((await post(1)).status, 200); assert.equal(done, true);
    assert.equal((await post(2)).status, 500);
    assert.equal((await post(-1)).status, 400);
  } finally { await new Promise(r => server.close(r)); }
});
