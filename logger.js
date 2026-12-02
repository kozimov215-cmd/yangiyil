'use strict';
const fs = require('fs');
const path = require('path');
const LOG_DIR = process.env.LOG_DIR || path.join(__dirname, 'logs');
const LOG_FILE = path.join(LOG_DIR, 'bot.log');
const extraSecrets = new Set();
function redact(value) {
  let s = String(value);
  for (const key of ['BOT_TOKEN', 'MONGODB_URI', 'DATABASE_URL', 'WEBHOOK_SECRET', 'ADMIN_PASSWORD_HASH', 'ADMIN_SESSION_SECRET', 'ADMIN_PROXY_SECRET']) {
    const secret = process.env[key];
    if (secret) s = s.split(secret).join('[REDACTED]');
  }
  for (const secret of extraSecrets) if (secret) s = s.split(secret).join('[REDACTED]');
  return s.replace(/mongodb(?:\+srv)?:\/\/[^\s"']+/gi, '[MONGODB_URI]').replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, '[DATABASE_URL]')
    .replace(/\b\d{6,}:[A-Za-z0-9_-]{20,}\b/g, '[BOT_TOKEN]');
}
function format(arg) {
  if (arg instanceof Error) return redact(arg.stack || arg.message);
  if (typeof arg === 'string') return redact(arg);
  try { return redact(JSON.stringify(arg)); } catch { return redact(arg); }
}
function write(level, args) {
  if (process.env.LOG_LEVEL === 'silent') return;
  const text = args.map(format).join(' ');
  (level === 'ERROR' ? console.error : level === 'WARN' ? console.warn : console.log)(text);
  if ((process.env.RENDER || process.env.VERCEL) && !process.env.LOG_DIR) return;
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    try { if (fs.statSync(LOG_FILE).size > 2 * 1024 * 1024) fs.renameSync(LOG_FILE, LOG_FILE + '.1'); } catch {}
    fs.appendFileSync(LOG_FILE, `${new Date().toISOString()} [${level}] ${text}\n`);
  } catch {}
}
module.exports = { redact, addSecret: value => extraSecrets.add(value), info: (...a) => write('INFO', a), warn: (...a) => write('WARN', a), error: (...a) => write('ERROR', a) };
