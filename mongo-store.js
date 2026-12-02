'use strict';
const { randomUUID } = require('node:crypto');
const { MongoClient } = require('mongodb');
const { databaseConfig, configError } = require('./connection');
const MAX_STATE_BYTES = 12 * 1024 * 1024;
class MongoStateStore {
  constructor(env = process.env, Client = MongoClient) {
    this.config = databaseConfig(env);
    this.serverless=!!env.SERVERLESS;
    this.client = new Client(this.config.uri, this.config.options);
    this.collection = this.client.db(this.config.dbName).collection('ny_bot_state');
    this.owner = randomUUID();
    this.revision = null;
    this.attemptId = null;
    this.hasLease = false;
  }
  encode(state) {
    const payload = JSON.stringify(state);
    if (Buffer.byteLength(payload) > MAX_STATE_BYTES) throw configError('State exceeds 12 MiB; split users into separate collections before adding more data.', 'STATE_TOO_LARGE');
    return payload;
  }
  async acquire(startup = false) {
    const row = await this.collection.findOneAndUpdate({
      _id: this.config.stateId,
      $expr: { $or: [ { $eq: ['$owner', this.owner] },
        { $lte: [{ $ifNull: ['$leaseUntil', new Date(0)] }, '$$NOW'] } ] },
    }, [{ $set: { owner: this.owner, leaseUntil: { $add: ['$$NOW', 60000] } } }],
    { returnDocument: 'after', includeResultMetadata: false, maxTimeMS: 10000,
      ...(startup ? {} : { projection: { revision: 1, commitId: 1 } }) });
    if (!row) throw configError(startup ? 'Another bot instance is running; waiting for its lease.' : 'Writer lease belongs to another instance; stale data will not overwrite it.', startup ? 'LOCK_BUSY' : 'STATE_CONFLICT');
    this.hasLease = true;
    if (!startup && row.revision !== this.revision) {
      // A write may commit even when its reply is lost. Only our exact attempt is accepted.
      if (this.attemptId && row.commitId === this.attemptId && row.revision === this.revision + 1) this.revision = row.revision;
      else throw configError('Stored data changed in another instance; refusing stale write.', 'STATE_CONFLICT');
    }
    return row;
  }
  async open(initialState) {
    await this.client.connect();
    const payload = this.encode(initialState);
    try {
      await this.collection.updateOne({ _id: this.config.stateId }, { $setOnInsert: {
        payload, revision: 0, leaseUntil: new Date(0), owner: null, commitId: null,
      } }, { upsert: true, maxTimeMS: 10000 });
    } catch (err) { if (err.code !== 11000) throw err; }
    let row;const deadline=Date.now()+7000;
    for(;;){try{row=await this.acquire(true);break;}catch(err){if(!this.serverless||err.code!=='LOCK_BUSY'||Date.now()>=deadline)throw err;await new Promise(r=>setTimeout(r,100+Math.random()*150));}}

    this.revision = row.revision;
    let state;
    try { state = JSON.parse(row.payload); } catch { throw configError('MongoDB state is invalid JSON; existing data was not changed.', 'BAD_STATE'); }
    return state;
  }
  async save(state) {
    const payload = this.encode(state);
    await this.acquire();
    const id = randomUUID(); this.attemptId = id;
    const row = await this.collection.findOneAndUpdate({
      _id: this.config.stateId, owner: this.owner, revision: this.revision,
      $expr: { $gt: ['$leaseUntil', '$$NOW'] },
    }, [{ $set: {
      payload: { $literal: payload }, revision: { $add: ['$revision', 1] },
      commitId: id, updatedAt: '$$NOW', leaseUntil: { $add: ['$$NOW', 60000] },
    } }], { returnDocument: 'after', includeResultMetadata: false,
      projection: { revision: 1 }, maxTimeMS: 10000 });
    if (!row) throw configError('Writer lease/revision changed before save.', 'STATE_CONFLICT');
    this.revision = row.revision; this.attemptId = null;
  }
  async renew() { await this.acquire(); }
  async close() {
    try {
      // Never remove another owner's lease or delete the persisted state.
      if (this.hasLease) await this.collection.updateOne({ _id: this.config.stateId, owner: this.owner },
        { $set: { owner: null, leaseUntil: new Date(0) } }, { maxTimeMS: 3000 });
    } finally { await this.client.close(); }
  }
}
module.exports = { MongoStateStore, MAX_STATE_BYTES };
