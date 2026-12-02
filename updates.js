'use strict';
// node-telegram-bot-api emits events synchronously and ignores async return values.
// Collect registered handler promises so HTTP 200 waits for work AND durable save.
function createUpdateProcessor(bot, db) {
  let collecting = null;
  let tail = Promise.resolve();
  let queued = 0;
  const original = bot.processUpdate.bind(bot);
  const wrap = fn => function (...args) {
    let task;
    try { task = Promise.resolve(fn.apply(this, args)); } catch (err) { task = Promise.reject(err); }
    if (collecting) collecting.push(task);
    else task.catch(() => {});
    return task;
  };
  const on = bot.on.bind(bot);
  bot.on = (event, fn) => on(event, ['message', 'callback_query', 'my_chat_member'].includes(event) ? wrap(fn) : fn);
  const onText = bot.onText.bind(bot);
  bot.onText = (re, fn) => onText(re, wrap(fn));
  function processUpdate(update) {
    if (queued >= 100) return Promise.reject(new Error('Update queue full; retry later'));
    queued++;
    const work = tail.catch(() => {}).then(async () => {
      if (!db.isReady()) throw new Error('Database not ready');
      if (db.hasUpdate(update.update_id)) { await db.flush(); return; }
      const tasks = []; collecting = tasks;
      try { original(update); } catch (err) { tasks.push(Promise.reject(err)); } finally { collecting = null; }
      const results = await Promise.allSettled(tasks);
      const failed = results.find(r => r.status === 'rejected');
      if (failed) throw failed.reason;
      db.markUpdate(update.update_id);
      await db.flush();
    }).finally(() => { queued--; });
    tail = work;
    return work;
  }
  function runExclusive(fn) {
    if (queued >= 100) return Promise.reject(new Error('Queue full'));
    queued++;
    const work=tail.catch(()=>{}).then(()=>{if(!db.isReady())throw new Error('Database not ready');return fn();}).finally(()=>queued--);
    tail=work;return work;
  }
  return { processUpdate, runExclusive, drain: () => tail.catch(() => {}) };
}
module.exports = { createUpdateProcessor };
