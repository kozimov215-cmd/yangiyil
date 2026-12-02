'use strict';
process.env.LOG_LEVEL='silent';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {harness}=require('./fixtures/admin-harness.cjs');
const {hashPassword,verifyPassword,sign,verify}=require('../admin-auth');
const {normalizeImage}=require('../design-catalog');
const {createDatabase}=require('../db');
test('password hashes, signed sessions, expiry and tampering',async()=>{const hash=await hashPassword('correct-password');assert.equal(await verifyPassword('wrong',hash),false);assert.equal(await verifyPassword('correct-password',hash),true);const secret='secret-test',token=sign({exp:Date.now()+10000,user:'test'},secret);assert.equal(verify(token,secret).user,'test');assert.equal(verify(token+'x',secret),null);assert.equal(verify(sign({exp:Date.now()-1},secret),secret),null);});
test('image validation rejects unsupported files, decompression bombs and oversize uploads',async()=>{await assert.rejects(normalizeImage(Buffer.from('<svg/>').toString('base64')));const b=Buffer.alloc(25);Buffer.from([137,80,78,71,13,10,26,10]).copy(b);b.writeUInt32BE(50000,16);b.writeUInt32BE(50000,20);await assert.rejects(normalizeImage(b.toString('base64')),/O‘lcham/);await assert.rejects(normalizeImage('a'.repeat(2800001)));});
test('admin proxy: auth, CSRF, persisted designs, preview, users, settings, broadcast and logout', {timeout:30000},async()=>{
 const h=await harness();try{
  assert.equal((await h.request('dashboard')).status,401);
  assert.equal((await fetch(h.backend+'/admin-api/dashboard')).status,403);
  assert.equal((await h.request('login',{username:'testadmin',password:'test-password'},'','https://attacker.test')).status,403);
  assert.equal((await h.request('login',{username:'testadmin',password:'wrong'})).status,401);
  const login=await h.request('login',{username:'testadmin',password:'test-password'});assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];assert.match(login.headers.get('set-cookie'),/HttpOnly/);assert.match(login.headers.get('set-cookie'),/SameSite=Strict/);assert.ok(!(await login.text()).includes('token'));
  const dashboard=await h.request('dashboard',undefined,cookie);assert.equal(dashboard.status,200);assert.equal((await dashboard.json()).designs.length,4);
  const imageBase64=fs.readFileSync(path.join(__dirname,'../assets/template1_uz.jpg')).toString('base64');
  const design={labels:{uz:'Sinov dizayni',ru:'Тест',en:'Test'},imageBase64,x:.5,y:.5,fontSize:.08,maxWidth:.8,color:'#123456',fontKey:'bold'};
  const preview=await h.request('preview',{...design,name:'Aziza'},cookie);assert.equal(preview.status,200);assert.match(preview.headers.get('content-type'),/image\/jpeg/);assert.ok((await preview.arrayBuffer()).byteLength>1000);
  const created=await h.request('design-save',design,cookie);assert.equal(created.status,200);const {id}=await created.json();assert.match(id,/^custom_/);assert.equal(h.catalog.label('ru',id).label,'Тест');
  assert.equal((await h.request('image',undefined,cookie,undefined,{id})).status,200);
  assert.equal((await h.request('design-toggle',{id,enabled:false},cookie)).status,200);assert.ok(h.db.settings().disabledTemplates.includes(id));
  h.db.touchUser({id:123,first_name:'Ali'},123);await h.db.flush();
  assert.equal((await h.request('user-block',{id:123,blocked:true},cookie)).status,200);assert.equal(h.db.getUser(123).blocked,true);
  assert.equal((await h.request('user-block',{id:'__proto__',blocked:true},cookie)).status,400);
  await h.request('user-block',{id:123,blocked:false},cookie);
  const users=await(await h.request('users',undefined,cookie,undefined,{q:'Ali'})).json();assert.equal(users.total,1);
  assert.equal((await h.request('settings',{dailyLimit:15,minIntervalSec:3,maintenance:false,footer:null,requiredChannel:''},cookie)).status,200);
  const r=await h.request('broadcast-start',{text:'Test only',requestId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'},cookie);assert.equal(r.status,200);await h.admin.drain();assert.deepEqual(h.sent,[{id:123,text:'Test only'}]);
  await h.request('broadcast-start',{text:'Test only',requestId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'},cookie);assert.equal(h.sent.length,1);
  const reloaded=createDatabase({env:h.env});assert.ok(reloaded.sessionMap('customDesigns').get(id));assert.equal(reloaded.getUser(123).blocked,false);
  assert.equal((await h.request('design-delete',{id},cookie)).status,200);assert.equal(h.catalog.get(id),undefined);
  assert.equal((await h.request('logout',{},cookie)).status,200);assert.equal((await h.request('dashboard',undefined,cookie)).status,401);
 }finally{await h.close();}
});
test('login rate limit rejects repeated invalid attempts',async()=>{const h=await harness();try{for(let i=0;i<10;i++)assert.equal((await h.request('login',{username:'testadmin',password:'wrong'})).status,401);assert.equal((await h.request('login',{username:'testadmin',password:'test-password'})).status,429);}finally{await h.close();}});
