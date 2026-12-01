'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createPolling } = require('../polling');
test('polling does not advance the Telegram offset before an update is processed and saved', async () => {
  const offsets = []; const state = new Map(); const order = []; let calls = 0; let poller;
  let finish; const done = new Promise(r => { finish = r; });
  const db = { isReady: () => true, sessionMap: () => state, flush: async () => order.push('save-offset') };
  poller = createPolling({ db, log: { warn() {} }, delay: async () => {}, onFatal: () => finish(),
    bot: { getUpdates: async ({ offset }) => {
      offsets.push(offset); calls++;
      if (calls <= 2) return [{ update_id: 9 }];
      throw { response: { body: { error_code: 409 } } };
    } }, processor: { processUpdate: async () => { order.push('handle'); if (calls === 1) throw new Error('DB failed'); } },
  });
  poller.start(); await done; await poller.stop();
  assert.deepEqual(offsets, [0, 0, 10]); assert.deepEqual(order, ['handle', 'handle', 'save-offset']);
});
