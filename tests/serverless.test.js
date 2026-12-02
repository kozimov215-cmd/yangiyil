'use strict';
process.env.LOG_LEVEL='silent';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {harness}=require('./fixtures/serverless-harness.cjs');
test('unified serverless API persists auth, custom designs, bot conversation and broadcast across fresh invocations', {timeout:30000}, async()=>{
 const h=await harness();try{
  assert.equal((await h.request('dashboard')).status,401);assert.equal((await h.update(1,{message:h.message('/start')},'wrong')).status,403);assert.equal(h.invocations(),0);
  const login=await h.request('login',{username:'testadmin',password:'test-password'});assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];
  assert.equal((await h.request('telegram-connect',{},cookie)).status,200);assert.equal(h.calls.find(c=>c.method==='setWebHook').url.get('url'),'https://example.test/api/telegram');
  assert.equal((await h.request('telegram-status',{},cookie)).status,200);
  const draft={labels:{uz:'Vercel dizayn'},imageBase64:fs.readFileSync(path.join(__dirname,'../assets/template1_uz.jpg')).toString('base64'),x:.5,y:.5,fontSize:.08,maxWidth:.8,color:'#123456',fontKey:'bold'};
  const saved=await h.request('design-save',draft,cookie);assert.equal(saved.status,200);const {id}=await saved.json();
  assert.equal((await h.update(1,{message:h.message('/start')})).status,200);
  await h.update(2,{callback_query:h.callback('lang:set:uz')});await h.update(3,{callback_query:h.callback('tpl:'+id)});
  assert.equal((await h.update(4,{message:h.message('Aziza Karimova')})).status,200);
  const photos=()=>h.calls.filter(c=>c.method==='sendPhoto');assert.equal(photos().length,1);
  await h.update(4,{message:h.message('Aziza Karimova')});assert.equal(photos().length,1,'durable duplicate suppression across requests');
  const photoMessageId=h.calls.findIndex(c=>c.method==='sendPhoto')+1;
  await h.update(5,{callback_query:h.callback('doc',photoMessageId)});assert.equal(h.calls.filter(c=>c.method==='sendDocument').length,1);
  const dash=await(await h.request('dashboard',undefined,cookie)).json();assert.equal(dash.stats.cardsTotal,1);assert.equal(dash.bot.runtime,'Vercel');assert.equal(dash.designs.length,5);
  for(let i=0;i<11;i++)await h.update(10+i,{message:h.message('/start',200+i)});
  const start=await h.request('broadcast-start',{text:'Batch message',requestId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'},cookie);assert.equal(start.status,200);assert.equal((await start.json()).total,12);
  const count=()=>h.calls.filter(c=>c.method==='sendMessage'&&(c.url.get('text')||new URLSearchParams(c.body.toString()).get('text'))==='Batch message').length;
  assert.equal(count(),0,'no background work after response');
  const first=await(await h.request('broadcast-step',{},cookie)).json();assert.equal(first.sent,10);assert.equal(first.status,'running');
  const second=await(await h.request('broadcast-step',{},cookie)).json();assert.equal(second.sent,12);assert.equal(second.status,'completed');assert.equal(count(),12);
  await h.request('broadcast-step',{},cookie);assert.equal(count(),12);
  assert.equal((await h.request('logout',{},cookie)).status,200);assert.equal((await h.request('dashboard',undefined,cookie)).status,401);
  assert.ok(h.invocations()>20);
 }finally{await h.close();}
});
test('login rate limit survives independent serverless invocations',async()=>{const h=await harness();try{for(let i=0;i<10;i++)assert.equal((await h.request('login',{username:'testadmin',password:'bad'})).status,401);assert.equal((await h.request('login',{username:'testadmin',password:'test-password'})).status,429);}finally{await h.close();}});
