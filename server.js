'use strict';
const http = require('node:http');
const crypto = require('node:crypto');
function equal(a, b) {
  const x = Buffer.from(a || ''); const y = Buffer.from(b || '');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function createServer({ bot, secret, isReady, adminHandler }) {
  const server = http.createServer(async (req, res) => {
    if (req.url.startsWith('/admin-api/') && adminHandler) return adminHandler(req, res);
    const reply = (status, text) => { res.writeHead(status, { 'Content-Type': 'text/plain' }); res.end(text); };
    if (req.method === 'GET' && req.url === '/healthz') return reply(200, 'Alive');
    if (req.method === 'GET' && (req.url === '/' || req.url === '/readyz')) {
      return reply(isReady() ? 200 : 503, isReady() ? 'OK' : 'Starting');
    }
    if (req.method !== 'POST' || req.url !== '/telegram/webhook') return reply(404, 'Not found');
    if (!secret || !equal(req.headers['x-telegram-bot-api-secret-token'], secret)) return reply(403, 'Forbidden');
    if (!isReady()) return reply(503, 'Not ready');
    try {
      let size = 0; const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 1024 * 1024) return reply(413, 'Too large');
        chunks.push(chunk);
      }
      let update;
      try { update = JSON.parse(Buffer.concat(chunks).toString()); } catch (_) { return reply(400, 'Invalid JSON'); }
      if (!update || !Number.isSafeInteger(update.update_id) || update.update_id < 0) return reply(400, 'Invalid update');
      await bot.processUpdate(update);
      reply(200, 'OK');
    } catch (_) { if (!res.headersSent) reply(500, 'Processing failed'); }
  });
  server.requestTimeout = 30000;
  server.headersTimeout = 10000;
  return server;
}
module.exports = { createServer };
