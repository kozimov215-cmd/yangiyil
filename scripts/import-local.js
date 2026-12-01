'use strict';
require('dotenv').config();
const { createDatabase } = require('../db');
const log = require('../logger');
// The bot also imports data/db.json automatically when its MongoDB state is absent.
const db = createDatabase();
(async () => { await db.init(); console.log(`MongoDB: ${db.getStats().totalUsers} users. Existing MongoDB data was preserved.`); await db.close(); })()
  .catch(async err => { log.error('Import:', err); await db.close().catch(() => {}); process.exitCode = 1; });
