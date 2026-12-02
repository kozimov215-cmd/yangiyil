'use strict';
const {Readable}=require('node:stream');
const {equal,verify}=require('./admin-auth');
const {webhookSecret}=require('./platform-config');
const log=require('./logger');
function responseBuffer(){const headers={};const chunks=[];return {statusCode:200,headersSent:false,headers,chunks,setHeader(k,v){headers[k.toLowerCase()]=v;},getHeader(k){return headers[k.toLowerCase()];},writeHead(s,h={}){this.statusCode=s;for(const[k,v]of Object.entries(h))this.setHeader(k,v);},write(b){chunks.push(Buffer.isBuffer(b)?b:Buffer.from(String(b)));},end(b){if(b!==undefined)this.write(b);this.headersSent=true;},bytes(){return Buffer.concat(chunks);}};}
async function readJson(req,limit){let text;if(req.body!==undefined)text=typeof req.body==='string'?req.body:JSON.stringify(req.body);else{let n=0;const parts=[];for await(const p of req){n+=p.length;if(n>limit)throw Object.assign(new Error('So‘rov juda katta.'),{status:413});parts.push(p);}text=Buffer.concat(parts).toString();}if(Buffer.byteLength(text)>limit)throw Object.assign(new Error('So‘rov juda katta.'),{status:413});try{return JSON.parse(text||'{}');}catch{throw Object.assign(new Error('Noto‘g‘ri JSON.'),{status:400});}}
function createEndpoints({env=process.env,databaseFactory,applicationFactory}={}){
 function send(res,status,data){res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.end(JSON.stringify(data));}
 function fail(res,e){log.error('Vercel request:',e);if(e.code==='LOCK_BUSY'){res.setHeader('Retry-After','2');return send(res,503,{error:'Bot band. Qayta urinib ko‘ring. Ko‘chirishda eski Render botini to‘xtating.'});}return send(res,e.status||503,{error:e.status?e.message:e.response?.body?.error_code===401?'BOT_TOKEN Telegram tomonidan qabul qilinmadi.':e.code==='CONFIG_ERROR'?log.redact(e.message):'Bot yoki baza vaqtincha javob bermadi. Qayta urinib ko‘ring.'});}
 async function withApp(fn){
  const e={...env,SERVERLESS:'1',BOT_MODE:'auto',RENDER:'',ADMIN_PROXY_SECRET:env.ADMIN_SESSION_SECRET,STORAGE_MODE:'mongodb'};
  const db=(databaseFactory||require('./db').createDatabase)({env:e});
  let app;
  try{app=(applicationFactory||require('./app').createApplication)({env:e,database:db,onFatal:err=>log.error('Storage:',err)});await app.initializeServerless();return await fn(app);}
  finally{if(app)await app.stop();else await db.close();}
 }
 async function admin(req,res){
  res.setHeader('Cache-Control','no-store');
  try{
   const q=new URL(req.url,'http://local').searchParams,action=q.get('action')||'session';
   const gets=new Set(['session','dashboard','users','design','image','broadcast','errors','audit']);
   const posts=new Set(['login','logout','settings','user-block','design-save','design-delete','design-toggle','preview','broadcast-start','broadcast-stop','broadcast-step','telegram-connect','telegram-status']);
   if(!(req.method==='GET'?gets:req.method==='POST'?posts:new Set()).has(action))return send(res,404,{error:'Topilmadi.'});
   if(req.method==='POST'){
    let origin;try{origin=new URL(req.headers.origin);}catch{return send(res,403,{error:'Ruxsat yo‘q.'});}
    if(origin.host!==req.headers.host || (env.VERCEL&&origin.protocol!=='https:') || !String(req.headers['content-type']).startsWith('application/json'))return send(res,403,{error:'Ruxsat yo‘q.'});
   }
   const secure=!!env.VERCEL,name=secure?'__Host-nyadmin':'nyadmin';
   const part=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='));const token=part?part.slice(name.length+1):'';
   if(action!=='login'&&(!env.ADMIN_SESSION_SECRET||!verify(token,env.ADMIN_SESSION_SECRET)))return send(res,401,{error:'Kiring.'});
   const payload=req.method==='POST'?await readJson(req,3000000):undefined;
   const request=Readable.from(payload===undefined?[]:[Buffer.from(JSON.stringify(payload))]);request.method=req.method;
   const query=new URLSearchParams();for(const k of ['id','q','page','lang'])if(q.has(k))query.set(k,q.get(k));
   request.url='/admin-api/'+action+'?'+query;
   request.headers={'authorization':'Bearer '+token,'x-admin-proxy-key':env.ADMIN_SESSION_SECRET,'x-admin-client-ip':env.VERCEL?String(req.headers['x-vercel-forwarded-for']||req.headers['x-real-ip']||'unknown'):String(req.socket?.remoteAddress||'local')};
   const buffered=await withApp(async app=>{const b=responseBuffer();await app.adminHandle(request,b);return b;});
   const cookie=value=>`${name}=${value}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${value?28800:0}${secure?'; Secure':''}`;
   if(action==='login'&&buffered.statusCode===200){const b=JSON.parse(buffered.bytes());res.setHeader('Set-Cookie',cookie(b.token));return send(res,200,{username:b.username});}
   if(action==='logout'&&buffered.statusCode===200)res.setHeader('Set-Cookie',cookie(''));
   res.statusCode=buffered.statusCode;for(const[k,v]of Object.entries(buffered.headers))res.setHeader(k,v);res.end(buffered.bytes());
  }catch(e){fail(res,e);}
 }
 async function telegram(req,res){
  try{
   if(req.method!=='POST')return send(res,405,{error:'POST required'});
   if(!env.BOT_TOKEN||!equal(req.headers['x-telegram-bot-api-secret-token'],webhookSecret(env)))return send(res,403,{error:'Forbidden'});
   const update=await readJson(req,1024*1024);if(!update||!Number.isSafeInteger(update.update_id)||update.update_id<0)return send(res,400,{error:'Invalid update'});
   await withApp(app=>app.processUpdate(update));return send(res,200,{ok:true});
  }catch(e){fail(res,e);}
 }
 return {admin,telegram};
}
module.exports={createEndpoints,readJson,responseBuffer};
