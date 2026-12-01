'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { requestStatus, closeServer } = require('./fixtures/test-http.cjs');
test('integration HTTP helper drains responses and closes idle/open connections', async () => {
  const server = http.createServer((req, res) => { req.resume(); res.end('x'.repeat(100000)); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const address = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await requestStatus(address)).status, 200);
  await closeServer(server);
  await closeServer(server); // cleanup is safe even if the server already closed
});
test('integration HTTP helper rejects an unresponsive server within a deadline', async () => {
  const server = http.createServer(() => {});
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  try {
    await assert.rejects(requestStatus(`http://127.0.0.1:${server.address().port}`, { timeout: 30 }), /timed out/);
  } finally { await closeServer(server); }
});
