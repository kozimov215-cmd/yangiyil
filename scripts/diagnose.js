'use strict';
require('dotenv').config();
const { MongoClient } = require('mongodb');
const { databaseConfig, connectionHint } = require('../connection');
const log = require('../logger');
(async () => {
  const c = databaseConfig();
  console.log(`Node ${process.version}; ${process.platform}; MongoDB database: ${c.dbName}`);
  const client = new MongoClient(c.uri, c.options);
  try { await client.connect(); await client.db(c.dbName).command({ ping: 1 }); console.log('OK: MongoDB ulanishi ishlayapti. Jadval/ma’lumot o‘zgartirilmadi.'); }
  finally { await client.close(); }
})().catch(err => { log.error('MongoDB:', err.code || err.name, err.message, connectionHint(err)); process.exitCode = 1; });
