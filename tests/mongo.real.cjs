'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { MongoClient } = require('mongodb');
const { MongoStateStore } = require('../mongo-store');
if (!process.env.MONGODB_TEST_URI) throw new Error('Set MONGODB_TEST_URI to a test MongoDB server before running test:mongodb.');
const env = { MONGODB_URI: process.env.MONGODB_TEST_URI, MONGODB_DB: 'ny_storage_test_' + Date.now(), MONGODB_STATE_ID: 'test' };
const seed = { version: 1, users: {}, settings: { dailyLimit: 20 }, stats: { cards: 0 }, errorLog: [], sessions: {}, processedUpdates: [] };
test('real MongoDB: persistence, writer lease, lost acknowledgements, fencing and size guard', async () => {
  const a = new MongoStateStore(env); const b = new MongoStateStore(env); const c = new MongoStateStore(env);
  const cleanup = new MongoClient(env.MONGODB_URI);
  try {
    assert.deepEqual(await a.open(seed), seed);
    await assert.rejects(b.open(seed), { code: 'LOCK_BUSY' });
    let state = structuredClone(seed); state.users['123'] = { lang: 'uz' };
    await a.save(state); await a.renew();
    const find = a.collection.findOneAndUpdate.bind(a.collection);
    let dropReply = true;
    a.collection.findOneAndUpdate = async (...args) => {
      const result = await find(...args);
      if (dropReply && args[1][0].$set.payload) { dropReply = false; throw new Error('simulated lost commit reply'); }
      return result;
    };
    state.stats.cards = 1;
    await assert.rejects(a.save(state), /lost commit reply/);
    state.stats.cards = 2;
    await a.save(state); // recover our committed revision, then write the latest snapshot
    assert.equal(JSON.parse((await a.collection.findOne({ _id: 'test' })).payload).stats.cards, 2);
    await a.close();
    const stored = await b.open(seed);
    assert.equal(stored.users['123'].lang, 'uz'); assert.equal(stored.stats.cards, 2);
    // Simulate an expired process lease; the next instance takes ownership atomically.
    await b.collection.updateOne({ _id: 'test' }, { $set: { leaseUntil: new Date(0) } });
    await c.open(seed);
    await assert.rejects(b.save(seed), { code: 'STATE_CONFLICT' });
    await c.save({ ...stored, stats: { cards: 3 } });
    assert.equal(JSON.parse((await c.collection.findOne({ _id: 'test' })).payload).stats.cards, 3);
    await assert.rejects(c.save({ huge: 'x'.repeat(13 * 1024 * 1024) }), { code: 'STATE_TOO_LARGE' });
  } finally {
    await Promise.all([a.close().catch(() => {}), b.close().catch(() => {}), c.close().catch(() => {})]);
    await cleanup.connect(); await cleanup.db(env.MONGODB_DB).dropDatabase(); await cleanup.close();
  }
});
