'use strict';
// Unlike node-telegram-bot-api's built-in poller, advance offset only after storage commits.
function createPolling({ bot, processor, db, log, onFatal, delay = ms => new Promise(r => setTimeout(r, ms)) }) {
  const state = db.sessionMap('transport');
  let stopped = false; let task;
  async function loop() {
    let attempt = 0;
    while (!stopped) {
      if (!db.isReady()) { await delay(1000); continue; }
      try {
        const nextOffset = state.get(0)?.offset || 0;
        const updates = await bot.getUpdates({ offset: nextOffset, timeout: 5,
          allowed_updates: JSON.stringify(['message', 'callback_query', 'my_chat_member']) });
        for (const update of updates) {
          if (stopped || !db.isReady()) break;
          await processor.processUpdate(update);
          state.set(0, { offset: update.update_id + 1 });
          await db.flush();
        }
        attempt = 0;
      } catch (err) {
        if (stopped) break;
        const code = err?.response?.body?.error_code;
        if ([401, 409].includes(code)) {
          stopped = true;
          onFatal(new Error(code === 409 ? 'Another bot with this token is polling. Stop the other instance.' : 'BOT_TOKEN is invalid.'));
          break;
        }
        log.warn('Polling retry:', err.message);
        await delay(Math.min(10000, 1000 * 2 ** Math.min(attempt++, 4)));
      }
    }
  }
  return { start() { task ||= loop(); }, async stop() { stopped = true; await task; } };
}
module.exports = { createPolling };
