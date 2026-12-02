'use strict';
process.env.LOG_LEVEL=process.env.DEBUG_REAL?'info':'silent';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {harness}=require('./fixtures/serverless-harness.cjs');
if(!process.env.MONGODB_TEST_URI)throw new Error('MONGODB_TEST_URI test server required');
test('real MongoDB serverless invocations serialize concurrent updates and preserve one shared state', {timeout:60000},async()=>{
 const h=await harness({mongoUri:process.env.MONGODB_TEST_URI});try{
  const results=await Promise.all(Array.from({length:6},(_,i)=>h.update(i+1,{message:h.message('/start',100+i)})));
  assert.ok(results.every(r=>r.status===200),results.map(r=>r.status).join(','));
  const login=await h.request('login',{username:'testadmin',password:'test-password'});assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];
  const d=await(await h.request('dashboard',undefined,cookie)).json();assert.equal(d.stats.totalUsers,6);
  const result=await Promise.all([h.request('settings',{dailyLimit:9,minIntervalSec:0,footer:null,maintenance:false,requiredChannel:''},cookie),h.update(7,{message:h.message('/start',777)})]);assert.ok(result.every(r=>r.status===200));
  const state=await(await h.request('dashboard',undefined,cookie)).json();assert.equal(state.stats.totalUsers,7);assert.equal(state.settings.dailyLimit,9);
  // An empty response acknowledgement must not leave a request lease held.
  const {MongoClient}=require('mongodb');const c=new MongoClient(process.env.MONGODB_TEST_URI);try{await c.connect();const row=await c.db(h.env.MONGODB_DB).collection('ny_bot_state').findOne({_id:'1000'});assert.equal(row.owner,null);}finally{await c.close();}
 }finally{await h.close();}
});
