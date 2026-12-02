'use strict';

// MongoDB persistence with an explicit JSON-only offline mode for tests/development.
function createDatabase({ env = process.env, storeFactory = e => new (require('./mongo-store').MongoStateStore)(e) } = {}) {
const fs = require('fs');
const path = require('path');
const log = require('./logger');

const DATA_DIR = env.DATA_DIR || path.join(__dirname, 'data');
const FILE = path.join(DATA_DIR, 'db.json');
const OLD_USERS_FILE = path.join(DATA_DIR, 'users.json');

// Statistics "days" start at midnight of this UTC offset (Uzbekistan = +5).
const TZ_HOURS = env.TZ_OFFSET_HOURS !== undefined && env.TZ_OFFSET_HOURS !== '' && Number.isFinite(Number(env.TZ_OFFSET_HOURS))
  ? Number(env.TZ_OFFSET_HOURS)
  : 5;

const dayOf = (ms = Date.now()) => new Date(ms + TZ_HOURS * 3600 * 1000).toISOString().slice(0, 10);
const daysAgo = (n) => dayOf(Date.now() - n * 24 * 3600 * 1000);

function defaults() {
  return {
    version: 1,
    users: {},
    stats: { cards: 0, errors: 0, byTemplate: {}, byLang: {}, byDay: {} },
    settings: {
      maintenance: false,
      dailyLimit: 20,        // cards per user per day (0 = unlimited)
      minIntervalSec: 5,     // seconds between two cards of one user (0 = off)
      disabledTemplates: [],
      footer: null,          // null = "@botusername", '' = no footer, otherwise custom text
      requiredChannel: '',   // '@channel' => users must subscribe first, '' = off
    },
    errorLog: [],
    sessions: {},
    processedUpdates: [],
  };
}

function newUser(id, lang, now) {
  return {
    id,
    lang: lang || null,
    username: null,
    firstName: null,
    joinedAt: now,
    joinedDay: dayOf(now),
    lastSeen: now,
    cards: 0,
    lastCardAt: 0,
    today: { date: '', count: 0 },
    blocked: false,    // blocked by an admin
    botBlocked: false, // the user blocked the bot in Telegram
  };
}

let data = defaults();
let saveTimer = null;
let dirtyRevision=0, savedRevision=0;

function load() {
  let raw = null;
  try {
    raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') throw Object.assign(new Error('Local data/db.json is unreadable. Restore its backup; it was not reset or overwritten.'), { code: 'BAD_STATE' });
  }

  if (raw) {
    const d = defaults();
    data = {
      ...d,
      ...raw,
      stats: { ...d.stats, ...raw.stats },
      settings: { ...d.settings, ...raw.settings },
      users: raw.users || {},
      errorLog: raw.errorLog || [],
    };
    return;
  }

  // First run: import users from the old data/users.json if it exists
  try {
    const old = JSON.parse(fs.readFileSync(OLD_USERS_FILE, 'utf8'));
    const now = Date.now();
    let n = 0;
    for (const [id, lang] of Object.entries(old)) {
      if (!Number.isFinite(Number(id))) continue;
      data.users[id] = newUser(Number(id), typeof lang === 'string' ? lang : null, now);
      n++;
    }
    log.info(`Imported ${n} users from data/users.json`);
  } catch (_) { /* nothing to import */ }
}

function writeLocal() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data));
    fs.renameSync(tmp, FILE);
  } catch (err) {
    log.error('Cannot save data/db.json:', err.message);
    throw err;
  }
}

function scheduleSave() {
  dirtyRevision++;
  if (env.SERVERLESS) return;
  // Do not debounce forever under steady traffic.
  if (!saveTimer && !closing) saveTimer = setTimeout(() => {
    saveTimer = null;
    flush().catch(() => {});
  }, 500);
}

const { permanent, configError } = require('./connection');
const mongoMode = env.STORAGE_MODE !== 'json';
let store = null;
let pending = Promise.resolve();
let ready = !mongoMode && !env.RENDER;
let initialized = false;
let closing = false;
let heartbeat = null;
let fatalHandler = (err) => log.error('Storage needs attention:', err.code, err.message);
function failStorage(err) {
  ready = false;
  log.error('Storage unavailable; updates paused:', err.code || err.name, err.message);
  if (closing) return;
  if (permanent(err)) { fatalHandler(err); return; }
  if (!env.SERVERLESS && !saveTimer) saveTimer = setTimeout(() => { saveTimer = null; flush().catch(() => {}); }, 5000);
}
function merge(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !raw.users || !raw.settings || !raw.stats) {
    throw configError('Invalid saved bot state; refusing to replace existing data.', 'BAD_STATE');
  }
  const d = defaults();
  return { ...d, ...raw, users: raw.users || {}, sessions: raw.sessions || {}, processedUpdates: raw.processedUpdates || [],
    settings: { ...d.settings, ...raw.settings }, stats: { ...d.stats, ...raw.stats } };
}
function serialize(task) {
  const work = pending.catch(() => {}).then(task);
  pending = work;
  return work;
}
function flush() {
  clearTimeout(saveTimer); saveTimer = null;
  if (!mongoMode) {
    if (env.RENDER) return Promise.reject(configError('Render requires MongoDB; STORAGE_MODE=json is local only.'));
    try { writeLocal(); return Promise.resolve(); } catch (err) { failStorage(err); return Promise.reject(err); }
  }
  if (!initialized) return Promise.reject(new Error('MongoDB not initialized'));
  return serialize(async () => {
    try { const revision=dirtyRevision; if(revision!==savedRevision) { await store.save(data); savedRevision=revision; } else if(!ready && !closing) await store.renew(); ready = !closing; }
    catch (err) { failStorage(err); throw err; }
  });
}
async function init() {
  if (initialized) return;
  if (!mongoMode) {
    if (env.RENDER) throw configError('Render requires MongoDB; STORAGE_MODE=json is local only.');
    initialized = true; ready = true; return;
  }
  try {
    store = storeFactory(env);
    const raw = await store.open(data);
    data = merge(raw);
    initialized = true; ready = true;
    if (!env.SERVERLESS) heartbeat = setInterval(() => {
      if (closing || !ready) return;
      serialize(() => store.renew()).catch(failStorage);
    }, 15000);
    heartbeat?.unref();
  } catch (err) {
    ready = false;
    if (store) await store.close().catch(() => {});
    store = null; throw err;
  }
}
async function close() {
  closing = true; ready = false;
  clearTimeout(saveTimer); saveTimer = null;
  clearInterval(heartbeat); heartbeat = null;
  try { if (initialized) await flush(); }
  finally { ready = false; if (store) await store.close(); }
}
// Map-compatible state backed by the same durable snapshot as users/settings.
function sessionMap(namespace) {
  const items = () => (data.sessions[namespace] ||= {});
  return {
    get: id => Object.hasOwn(items(),String(id)) ? items()[String(id)] : undefined,
    set(id, value) { items()[String(id)] = value; scheduleSave(); return this; },
    delete(id) { const found = Object.hasOwn(items(), String(id)); delete items()[String(id)]; if (found) scheduleSave(); return found; },
    get size() { return Object.keys(items()).length; },
    *keys() { for (const key of Object.keys(items())) yield (/^-?\d+$/.test(key) ? Number(key) : key); },
    *[Symbol.iterator]() { for (const [key, value] of Object.entries(items())) yield [/^-?\d+$/.test(key) ? Number(key) : key, value]; },
  };
}
function hasUpdate(id) { return data.processedUpdates.includes(id); }
function markUpdate(id) {
  if (!hasUpdate(id)) data.processedUpdates.push(id);
  if (data.processedUpdates.length > 5000) data.processedUpdates.splice(0, data.processedUpdates.length - 5000);
  scheduleSave();
}
// Import local JSON only on first insert; MongoDB always wins when it already has state.
load();

// ───────────────────────── users ─────────────────────────

function getUser(chatId) {
  return Object.hasOwn(data.users,String(chatId)) ? data.users[String(chatId)] : null;
}

function bumpDay(field, n = 1) {
  const d = dayOf();
  const entry = (data.stats.byDay[d] ||= { new: 0, cards: 0 });
  entry[field] = (entry[field] || 0) + n;
  const keys = Object.keys(data.stats.byDay).sort();
  while (keys.length > 90) delete data.stats.byDay[keys.shift()];
}

/** Create the user on first contact and refresh name / username / last seen. */
function touchUser(from, chatId) {
  const key = String(chatId);
  const now = Date.now();
  let u = data.users[key];
  if (!u) {
    u = newUser(Number(chatId), null, now);
    data.users[key] = u;
    bumpDay('new');
  }
  u.lastSeen = now;
  if (from) {
    u.username = from.username || null;
    u.firstName = from.first_name || null;
  }
  if (u.botBlocked) u.botBlocked = false;
  scheduleSave();
  return u;
}

function setLang(chatId, code) {
  const u = getUser(chatId);
  if (!u) return;
  u.lang = code;
  scheduleSave();
}

function setBlocked(chatId, flag) {
  const u = getUser(chatId);
  if (!u) return false;
  u.blocked = !!flag;
  scheduleSave();
  return true;
}

function markBotBlocked(chatId, flag) {
  const u = getUser(chatId);
  if (!u) return;
  u.botBlocked = !!flag;
  scheduleSave();
}

/** Find by numeric id, "@username" or "username". */
function findUser(query) {
  const q = String(query || '').trim().replace(/^@/, '');
  if (!q) return null;
  if (/^\d+$/.test(q)) return getUser(q);
  const low = q.toLowerCase();
  return Object.values(data.users).find((u) => u.username && u.username.toLowerCase() === low) || null;
}

function recentUsers(n = 10) {
  return Object.values(data.users).sort((a, b) => b.joinedAt - a.joinedAt).slice(0, n);
}

/** Everybody who can still receive a broadcast. */
function broadcastRecipients() {
  return Object.values(data.users).filter((u) => !u.botBlocked && !u.blocked).map((u) => u.id);
}

// ───────────────────────── limits & cards ─────────────────────────

/** { ok: true } or { ok: false, reason: 'wait', sec } / { ok: false, reason: 'daily', limit } */
function checkLimits(chatId, exempt = false) {
  if (exempt) return { ok: true };
  const u = getUser(chatId);
  if (!u) return { ok: true };
  const s = data.settings;
  const now = Date.now();

  if (s.minIntervalSec > 0) {
    const wait = Math.ceil((u.lastCardAt + s.minIntervalSec * 1000 - now) / 1000);
    if (wait > 0) return { ok: false, reason: 'wait', sec: wait };
  }
  if (s.dailyLimit > 0) {
    const used = u.today.date === dayOf() ? u.today.count : 0;
    if (used >= s.dailyLimit) return { ok: false, reason: 'daily', limit: s.dailyLimit };
  }
  return { ok: true };
}

function recordCard(chatId, templateId, lang) {
  const u = getUser(chatId);
  const day = dayOf();
  if (u) {
    u.cards++;
    u.lastCardAt = Date.now();
    if (u.today.date !== day) u.today = { date: day, count: 0 };
    u.today.count++;
  }
  data.stats.cards++;
  data.stats.byTemplate[templateId] = (data.stats.byTemplate[templateId] || 0) + 1;
  data.stats.byLang[lang] = (data.stats.byLang[lang] || 0) + 1;
  bumpDay('cards');
  scheduleSave();
}

// ───────────────────────── settings & errors ─────────────────────────

function settings() {
  return data.settings;
}

function updateSettings(patch) {
  Object.assign(data.settings, patch);
  scheduleSave();
  return data.settings;
}

function pushError(context, message) {
  data.errorLog.push({ t: Date.now(), ctx: String(context), msg: String(message).slice(0, 300) });
  while (data.errorLog.length > 50) data.errorLog.shift();
  data.stats.errors++;
  scheduleSave();
}

function lastErrors(n = 10) {
  return data.errorLog.slice(-n).reverse();
}

// ───────────────────────── statistics ─────────────────────────

function getStats() {
  const users = Object.values(data.users);
  const today = dayOf();
  const weekStart = daysAgo(6);
  const byDay = data.stats.byDay;

  let cards7 = 0;
  for (const [d, e] of Object.entries(byDay)) if (d >= weekStart) cards7 += e.cards || 0;

  return {
    totalUsers: users.length,
    newToday: users.filter((u) => u.joinedDay === today).length,
    new7: users.filter((u) => u.joinedDay >= weekStart).length,
    activeToday: users.filter((u) => dayOf(u.lastSeen) === today).length,
    botBlocked: users.filter((u) => u.botBlocked).length,
    adminBlocked: users.filter((u) => u.blocked).length,
    cardsTotal: data.stats.cards,
    cardsToday: (byDay[today] && byDay[today].cards) || 0,
    cards7,
    byTemplate: { ...data.stats.byTemplate },
    byLang: { ...data.stats.byLang },
    errors: data.stats.errors,
  };
}

return {
  dayOf, flush, init, close, isReady: () => ready,
  checkStateCapacity(item, old) { if (Buffer.byteLength(JSON.stringify(data)) + Buffer.byteLength(JSON.stringify(item)) - Buffer.byteLength(JSON.stringify(old || {})) > 11 * 1024 * 1024) throw Object.assign(new Error('Saqlash chegarasi yaqin: eski dizaynni o‘chiring.'), {status:400}); },
  listUsers(query = '', page = 1) { const q=String(query).toLowerCase(); const all=Object.values(data.users).filter(u=>[u.id,u.username,u.firstName].some(v=>String(v||'').toLowerCase().includes(q))).sort((a,b)=>b.joinedAt-a.joinedAt); return {total:all.length,users:all.slice((page-1)*30,page*30)}; },
  dailyStats: () => ({...data.stats.byDay}),
  sessionMap, hasUpdate, markUpdate, onFatal: handler => { fatalHandler = handler; },
  getUser, touchUser, setLang, setBlocked, markBotBlocked, findUser, recentUsers, broadcastRecipients,
  checkLimits, recordCard,
  settings, updateSettings, pushError, lastErrors, getStats,
};

}
const db = createDatabase();
module.exports = Object.assign(db, { createDatabase });
