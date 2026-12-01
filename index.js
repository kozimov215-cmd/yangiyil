'use strict';
require('dotenv').config();
require('node:dns').setDefaultResultOrder('ipv4first');
const log = require('./logger');
const { createApplication } = require('./app');
let app; let exiting = false;
async function exit(code) {
  if (exiting) return;
  exiting = true;
  const deadline = setTimeout(() => process.exit(1), 25000);
  try { if (app) await app.stop(); } catch (err) { log.error('Shutdown:', err); code = 1; }
  clearTimeout(deadline); process.exit(code);
}
const fatal = err => { log.error('Fatal:', err); void exit(1); };
process.on('SIGINT', () => exit(0));
process.on('SIGTERM', () => exit(0));
process.on('unhandledRejection', fatal);
process.on('uncaughtException', fatal);
try { app = createApplication({ onFatal: fatal }); app.start().catch(fatal); }
catch (err) { fatal(err); }
