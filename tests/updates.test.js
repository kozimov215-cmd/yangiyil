'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createUpdateProcessor } = require('../updates');
class Bot extends EventEmitter {
  onText(re, fn) { this.on('text', fn); }
  processUpdate(update) { this.emit('message', update); this.emit('text', update); }
}
test('awaits async handlers, serializes duplicate updates, and waits for durable storage', async () => {
  const bot = new Bot(); const seen = new Set(); const order = [];
  const db = { isReady: () => true, hasUpdate: id => seen.has(id), markUpdate: id => seen.add(id),
    flush: async () => { await new Promise(r => setTimeout(r, 5)); order.push('saved'); } };
  const processor = createUpdateProcessor(bot, db);
  bot.on('message', async () => { await new Promise(r => setTimeout(r, 10)); order.push('message'); });
  bot.onText(/./, async () => { await new Promise(r => setTimeout(r, 5)); order.push('command'); });
  await Promise.all([processor.processUpdate({ update_id: 1 }), processor.processUpdate({ update_id: 1 })]);
  assert.deepEqual(order, ['command', 'message', 'saved', 'saved']);
});
test('failed handler is retried; failed persistence does not rerun an already handled update', async () => {
  const bot = new Bot(); const seen = new Set(); let runs = 0; let badSave = true;
  const db = { isReady: () => true, hasUpdate: id => seen.has(id), markUpdate: id => seen.add(id),
    flush: async () => { if (badSave) throw new Error('DB down'); } };
  const processor = createUpdateProcessor(bot, db);
  bot.on('message', async () => { if (++runs === 1) throw new Error('Telegram down'); });
  await assert.rejects(processor.processUpdate({ update_id: 5 }), /Telegram down/);
  assert.equal(seen.has(5), false);
  await assert.rejects(processor.processUpdate({ update_id: 5 }), /DB down/);
  badSave = false;
  await processor.processUpdate({ update_id: 5 });
  assert.equal(runs, 2);
});
