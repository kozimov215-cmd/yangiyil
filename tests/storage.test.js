'use strict';
process.env.LOG_LEVEL = 'silent';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createDatabase } = require('../db');
test('Mongo storage adapter preserves state across restart and recovers without JSON fallback', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-store-'));
  let saved; let fail = false; let renewed = false;
  const makeStore = () => ({
    async open(seed) { saved ||= structuredClone(seed); return structuredClone(saved); },
    async save(state) { if (fail) throw new Error('simulated network outage'); saved = structuredClone(state); },
    async renew() { renewed = true; }, async close() {},
  });
  const env = { MONGODB_URI: 'mongodb://test', DATA_DIR: temp };
  let db = createDatabase({ env, storeFactory: makeStore });
  try {
    await db.init(); db.touchUser({ first_name: 'Ali' }, 123); db.setLang(123, 'uz');
    db.recordCard(123, 'cert1', 'uz'); db.updateSettings({ dailyLimit: 7 });
    db.sessionMap('userState').set(123, { templateId: 'cert1' }); db.markUpdate(4);
    await db.flush();
    fail = true; db.updateSettings({ dailyLimit: 8 });
    await assert.rejects(db.flush(), /outage/); assert.equal(db.isReady(), false);
    assert.equal(fs.existsSync(path.join(temp, 'db.json')), false, 'no local fallback');
    fail = false; await db.flush(); assert.equal(db.isReady(), true);
    await db.close(); db = createDatabase({ env, storeFactory: makeStore }); await db.init();
    assert.equal(db.getUser(123).lang, 'uz'); assert.equal(db.settings().dailyLimit, 8);
    assert.equal(db.getStats().cardsTotal, 1); assert.ok(db.hasUpdate(4));
    assert.equal(db.sessionMap('userState').get(123).templateId, 'cert1');
  } finally { await db.close(); fs.rmSync(temp, { recursive: true, force: true }); }
});
test('Render refuses JSON fallback; corrupted local data is kept intact', async () => {
  const db = createDatabase({ env: { STORAGE_MODE: 'json', RENDER: 'true', DATA_DIR: os.tmpdir() } });
  await assert.rejects(db.init(), /requires MongoDB/);
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-corrupt-'));
  const file = path.join(temp, 'db.json'); fs.writeFileSync(file, '{broken');
  assert.throws(() => createDatabase({ env: { DATA_DIR: temp } }), { code: 'BAD_STATE' });
  assert.equal(fs.readFileSync(file, 'utf8'), '{broken'); fs.rmSync(temp, { recursive: true, force: true });
});
