'use strict';
function configError(message, code = 'CONFIG_ERROR') { return Object.assign(new Error(message), { code }); }
function databaseConfig(env = process.env) {
  const uri = (env.MONGODB_URI || '').trim();
  if (!uri || /PASTE|YOUR_PASSWORD|<password>|<username>|CLUSTER_HOST/i.test(uri)) {
    throw configError('MONGODB_URI ni .env yoki Render Environment ga kiriting: MongoDB Atlas > Connect > Drivers.');
  }
  if (!/^mongodb(?:\+srv)?:\/\//i.test(uri)) throw configError('MONGODB_URI mongodb+srv:// yoki mongodb:// bilan boshlanishi kerak. Eski DATABASE_URL ishlatilmaydi.');
  const optionsText = uri.split('?')[1] || '';
  const params = new URLSearchParams(optionsText);
  for (const [key, value] of params) {
    if ((/^(tlsInsecure|tlsAllowInvalidCertificates|tlsAllowInvalidHostnames)$/i.test(key) && value !== 'false') ||
        (/^(tls|ssl)$/i.test(key) && value === 'false' && (env.RENDER || env.VERCEL))) {
      throw configError('MongoDB TLS certificate verification must stay enabled.');
    }
  }
  const dbName = (env.MONGODB_DB || 'newyear_bot').trim();
  if (!/^[A-Za-z0-9_-]{1,63}$/.test(dbName)) throw configError('MONGODB_DB faqat harf, raqam, _ va - dan iborat bo‘lsin.');
  const stateId = env.MONGODB_STATE_ID || (env.BOT_TOKEN || '').split(':')[0] || 'default';
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(stateId)) throw configError('Invalid MONGODB_STATE_ID.');
  return { uri, dbName, stateId,
    options: { maxPoolSize: 3, minPoolSize: 0, serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000, socketTimeoutMS: 15000, waitQueueTimeoutMS: 10000,
      retryWrites: true, writeConcern: { w: 'majority', wtimeoutMS: 10000 },
      appName: 'newyear-card-bot', ...((env.RENDER || env.VERCEL) ? { tls: true } : {}) },
  };
}
function connectionHint(err) {
  const message = String(err?.message || '');
  if (err?.code === 18 || /Authentication failed|bad auth/i.test(message)) return 'MongoDB Database Access foydalanuvchisi/parolini tekshiring; Atlas login paroli emas.';
  if (err?.name === 'MongoServerSelectionError') return 'Atlas Network Access ro‘yxatiga kompyuter/Render chiqish IP manzilini qo‘shing. Cluster faol bo‘lsin.';
  if (['getaddrinfo', 'querySrv', 'queryTxt'].includes(err?.syscall) || /ENOTFOUND|querySrv/i.test(message)) return 'MongoDB cluster hosti yoki DNS tekshiruvi muvaffaqiyatsiz. Connect > Drivers URI ni to‘liq nusxalang.';
  return '';
}
function permanent(err) {
  return ['CONFIG_ERROR', 'STATE_CONFLICT', 'STATE_TOO_LARGE', 'BAD_STATE',
    'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'CERT_HAS_EXPIRED'].includes(err?.code) ||
    [13, 18].includes(err?.code) || ['MongoParseError', 'MongoInvalidArgumentError'].includes(err?.name) ||
    [400, 401, 404].includes(err?.response?.body?.error_code);
}
async function retry(label, task, { log, maxAttempts = Infinity, stopped = () => false, delay = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  for (let attempt = 0; !stopped(); attempt++) {
    try { return await task(); } catch (err) {
      if (permanent(err) || attempt + 1 >= maxAttempts) throw err;
      const ms = Math.min(30000, 1000 * 2 ** Math.min(attempt, 5));
      log?.warn(`${label}: ${err.code || err.name || 'ERROR'}: ${err.message}. ${connectionHint(err)} Retry in ${ms / 1000}s.`);
      await delay(ms);
    }
  }
  throw configError('Stopping', 'STOPPING');
}
module.exports = { databaseConfig, permanent, retry, connectionHint, configError };
