'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { databaseConfig, retry, permanent, connectionHint } = require('../connection');
test('MongoDB configuration rejects missing/old/placeholder URI and unsafe TLS', () => {
  for (const uri of ['', 'postgresql://old:pass@localhost/db', 'mongodb+srv://user:<password>@cluster.mongodb.net/db', 'mongodb://localhost/db?tlsInsecure=true']) {
    assert.throws(() => databaseConfig({ MONGODB_URI: uri }), { code: 'CONFIG_ERROR' });
  }
  assert.throws(() => databaseConfig({ MONGODB_URI: 'mongodb://localhost:27017', MONGODB_DB: '../wrong' }), /MONGODB_DB/);
});
test('MongoDB retains encoded password, bounds pool size and enables TLS on Render', () => {
  const c = databaseConfig({ MONGODB_URI: 'mongodb+srv://user:p%40ss@cluster.mongodb.net/?retryWrites=true&w=majority', MONGODB_DB: 'newyear_bot', BOT_TOKEN: '12345:test', RENDER: 'true' });
  assert.ok(c.uri.includes('p%40ss'));
  assert.equal(c.options.maxPoolSize, 3); assert.equal(c.options.tls, true); assert.equal(c.stateId, '12345');
});
test('network errors retry; authentication and invalid configuration do not retry forever', async () => {
  let n = 0; const delays = [];
  assert.equal(await retry('MongoDB', async () => { if (++n < 3) throw new Error('network'); return 'ok'; }, { delay: async ms => delays.push(ms) }), 'ok');
  assert.deepEqual(delays, [1000, 2000]);
  assert.equal(permanent({ code: 18 }), true);
  assert.equal(permanent({ name: 'MongoParseError' }), true);
  assert.match(connectionHint({ code: 18 }), /Database Access/);
  assert.match(connectionHint({ syscall: 'querySrv' }), /DNS/);
});
