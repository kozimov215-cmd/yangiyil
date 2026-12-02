'use strict';
process.env.LOG_LEVEL = 'silent';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const TelegramBot = require('node-telegram-bot-api');
const { createDatabase } = require('../db');
const { createApplication } = require('../app');
const { requestStatus, closeServer } = require('./fixtures/test-http.cjs');

test('full bot HTTP flow, Telegram retry, deduplication, clean shutdown and restart (no child processes)', { timeout: 30000 }, async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-app-'));
  const calls = []; let photoAttempts = 0; let app; let db; let base;
  const api = http.createServer(async (req, res) => {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    const u = new URL(req.url, 'http://localhost'); const method = u.pathname.split('/').pop();
    calls.push({ method, allowed: u.searchParams.get('allowed_updates'), size: Buffer.concat(chunks).length, body: method === 'sendDocument' ? Buffer.concat(chunks) : null });
    let result = true;
    if (method === 'getMe') result = { id: 1000, is_bot: true, first_name: 'Test', username: 'testbot' };
    if (method === 'sendPhoto' && ++photoAttempts === 1) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error_code: 500, description: 'simulated photo retry' }));
    }
    if (method.startsWith('send')) result = { message_id: calls.length, chat: { id: 123, type: 'private' } };
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true, result }));
  });
  await new Promise(r => api.listen(0, '127.0.0.1', r));
  class TestBot extends TelegramBot {
    constructor(token, opts) { super(token, { ...opts, baseApiUrl: `http://127.0.0.1:${api.address().port}` }); }
  }
  const secret = 'a'.repeat(40);
  const env = { STORAGE_MODE: process.env.MONGODB_TEST_URI ? 'mongodb' : 'json',
    MONGODB_URI: process.env.MONGODB_TEST_URI || '', MONGODB_DB: 'ny_app_test_' + Date.now(),
    DATA_DIR: temp, PORT: '0', BOT_TOKEN: '1000:FAKE_TOKEN_ONLY_FOR_TESTING_ABCDEF', ADMIN_IDS: '999',
    BOT_MODE: 'webhook', WEBHOOK_URL: 'https://example.test', WEBHOOK_SECRET: secret };
  const start = async () => {
    db = createDatabase({ env }); app = createApplication({ env, database: db, TelegramBotClass: TestBot, startupAttempts: 2 });
    await app.start(); base = `http://127.0.0.1:${app.address().port}`;
  };
  const from = { id: 123, first_name: 'Ali', language_code: 'uz' };
  const message = (text, id = 123) => ({ message_id: 1, from: { ...from, id }, chat: { id, type: 'private' }, text, date: 1 });
  const callback = data => ({ id: 'callback', from, message: { ...message(''), message_id: data === 'doc' ? db.sessionMap('lastCards').get(123)?.messageId : 1 }, data, chat_instance: 'test' });
  const post = (update_id, value) => requestStatus(base + '/telegram/webhook', { method: 'POST',
    headers: { 'x-telegram-bot-api-secret-token': secret }, body: JSON.stringify({ update_id, ...value }) });
  const count = method => calls.filter(c => c.method === method).length;
  try {
    await start(); assert.equal(app.ready(), true);
    assert.deepEqual(JSON.parse(calls.find(c => c.method === 'setWebHook').allowed), ['message', 'callback_query', 'my_chat_member']);
    assert.equal((await post(1, { message: message('/start') })).status, 200);
    await post(2, { callback_query: callback('lang:set:uz') });
    await post(3, { callback_query: callback('tpl:cert1') });
    assert.equal((await post(4, { message: message('Ali Valiyev') })).status, 500);
    assert.equal((await post(4, { message: message('Ali Valiyev') })).status, 200);
    await post(4, { message: message('Ali Valiyev') }); assert.equal(count('sendPhoto'), 2);
    await post(5, { callback_query: callback('doc') }); assert.equal(count('sendDocument'), 1);
    const firstCardButton = callback('doc');
    let before = count('sendMessage'); await post(6, { message: message('/admin') });
    assert.equal(count('sendMessage'), before);
    await post(7, { message: message('/admin', 999) }); assert.ok(count('sendMessage') > before);
    await app.stop(); await start();
    assert.equal(db.getStats().cardsTotal, 1); assert.equal(db.getUser(123).lang, 'uz');
    await post(8, { callback_query: callback('doc') }); assert.equal(count('sendDocument'), 2);
    db.updateSettings({ minIntervalSec: 0 });
    await post(9, { callback_query: callback('tpl:cert1') });
    await post(10, { message: message('Vali Aliyev') });
    assert.equal(db.getStats().cardsTotal, 2);
    await post(11, { callback_query: firstCardButton });
    assert.equal(count('sendDocument'), 3);
    const originalPng = await require('../render').generateImage('cert1', 'Ali Valiyev', 'uz', { footer: '@testbot', format: 'png' });
    assert.ok(calls.filter(c => c.method === 'sendDocument').at(-1).body.includes(originalPng), 'old button must return the original card, not the newest card');
    const catalog = require('../design-catalog').createCatalog(db);
    const {id: customId} = await catalog.save({labels:{uz:'Yangi dizayn'}, imageBase64:fs.readFileSync(path.join(__dirname,'../assets/template1_uz.jpg')).toString('base64'),x:.5,y:.6,fontSize:.08,maxWidth:.8,color:'#123456',fontKey:'bold'});
    await post(12, { callback_query: callback('tpl:'+customId) });
    assert.equal((await post(13, { message: message('Yangi Ism') })).status,200);
    assert.equal(db.getStats().cardsTotal,3);
    await app.stop(); await start();
    assert.equal((await post(14, { callback_query: callback('doc') })).status,200);
    const customPng=await require('../design-catalog').createCatalog(db).render(customId,'Yangi Ism','uz',{footer:'@testbot',format:'png'});
    assert.ok(calls.filter(c=>c.method==='sendDocument').at(-1).body.includes(customPng),'custom design survives restart and renders in the bot');
  } finally {
    if (app) await app.stop();
    await closeServer(api); fs.rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
  }
});
