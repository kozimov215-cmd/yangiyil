'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
test('Supabase initialization, serialized writes and restart preserve data', async () => {
  let stored; let closed = 0; const queries = [];
  class Client {
    on() {} async connect() {} async end() { closed++; }
    async query(sql, params) {
      queries.push(sql);
      if (sql.includes('pg_try_advisory_lock')) return { rows: [{ locked: true }] };
      if (sql.startsWith('INSERT') && !stored) stored = JSON.parse(params[0]);
      if (sql.startsWith('UPDATE')) stored = JSON.parse(params[0]);
      if (sql.startsWith('SELECT payload')) return { rows: [{ payload: structuredClone(stored) }] };
      return { rows: [] };
    }
  }
  const load = Module._load;
  Module._load = function (id, ...args) { return id === 'pg' ? { Client } : load.call(this, id, ...args); };
  process.env.DATABASE_URL = 'postgresql://postgres.example:example@localhost:5432/postgres';
  try {
    let db = require('../db'); await db.init();
    db.touchUser({ first_name: 'Test' }, 123); db.setLang(123, 'uz');
    db.recordCard(123, 'cert1', 'uz'); db.updateSettings({ dailyLimit: 8 });
    await db.close();
    delete require.cache[require.resolve('../db')];
    db = require('../db'); await db.init();
    assert.equal(db.getUser(123).lang, 'uz');
    assert.equal(db.getStats().cardsTotal, 1);
    assert.equal(db.settings().dailyLimit, 8);
    assert.ok(queries.some(q => q.includes('ROW LEVEL SECURITY')));
    await db.close(); assert.equal(closed, 2);
  } finally { Module._load = load; delete process.env.DATABASE_URL; }
});
