'use strict';
const http=require('node:http'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const Telegram=require('node-telegram-bot-api');
const {createEndpoints}=require('../../serverless-api'),{createDatabase}=require('../../db'),{createApplication}=require('../../app');
const {hashPassword}=require('../../admin-auth'),{webhookSecret}=require('../../platform-config');
const {closeServer}=require('./test-http.cjs');
async function harness({mongoUri}={}){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ny-serverless-'));const calls=[];
 const api=http.createServer(async(req,res)=>{const data=[];for await(const c of req)data.push(c);const url=new URL(req.url,'http://telegram'),method=url.pathname.split('/').pop();calls.push({method,url:url.searchParams,body:Buffer.concat(data)});let result=true;
  if(method==='getMe')result={id:1000,is_bot:true,username:'testbot',first_name:'Test'};
  if(method==='getWebhookInfo')result={url:'https://example.test/api/telegram',pending_update_count:0};
  if(method==='getChatMember')result={status:'administrator'};
  if(method.startsWith('send'))result={message_id:calls.length,chat:{id:123,type:'private'}};
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,result}));});
 await new Promise(r=>api.listen(0,'127.0.0.1',r));
 class TestBot extends Telegram{constructor(token,opts){super(token,{...opts,baseApiUrl:'http://127.0.0.1:'+api.address().port});}}
 const env={BOT_TOKEN:'1000:FAKE_TOKEN_ONLY_FOR_TESTING_ABCDEF',ADMIN_IDS:'999',ADMIN_USERNAME:'testadmin',ADMIN_PASSWORD_HASH:await hashPassword('test-password'),ADMIN_SESSION_SECRET:'a'.repeat(40),APP_URL:'https://example.test',DATA_DIR:dir,MONGODB_URI:mongoUri||'mongodb://test-only',MONGODB_DB:'ny_serverless_'+Date.now()+'_'+Math.floor(Math.random()*1e6)};
 let invocations=0;const endpoints=createEndpoints({env,databaseFactory:({env:e})=>createDatabase({env:{...e,STORAGE_MODE:mongoUri?'mongodb':'json'}}),applicationFactory:args=>{invocations++;return createApplication({...args,TelegramBotClass:TestBot});}});
 const config=require('../../vercel.json');
 const server=http.createServer((req,res)=>{for(const h of config.headers[0].headers)res.setHeader(h.key,h.value);if(req.url.startsWith('/api/admin'))return endpoints.admin(req,res);if(req.url.startsWith('/api/telegram'))return endpoints.telegram(req,res);const p=new URL(req.url,'http://local').pathname;const f={'/':'index.html','/app.js':'app.js','/style.css':'style.css','/robots.txt':'robots.txt'}[p];if(!f){res.writeHead(404);return res.end();}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(path.join(__dirname,'../../public',f)));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 async function request(action,data,cookie='',params={},origin=base){return fetch(base+'/api/admin?'+new URLSearchParams({action,...params}),{method:data===undefined?'GET':'POST',headers:{Cookie:cookie,...(data===undefined?{}:{Origin:origin,'Content-Type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data)});}
 async function update(update_id,value,secret=webhookSecret(env)){return fetch(base+'/api/telegram',{method:'POST',headers:{'Content-Type':'application/json','x-telegram-bot-api-secret-token':secret},body:JSON.stringify({update_id,...value})});}
 const message=(text,id=123)=>({message_id:1,from:{id,first_name:'Ali',language_code:'uz'},chat:{id,type:'private'},text,date:1});
 const callback=(data,message_id=1)=>({id:'cb',from:{id:123,first_name:'Ali'},message:{...message(''),message_id},data,chat_instance:'test'});
 return {base,env,request,update,message,callback,calls,invocations:()=>invocations,async close(){await closeServer(server);await closeServer(api);if(mongoUri){const {MongoClient}=require('mongodb');const c=new MongoClient(mongoUri,{serverSelectionTimeoutMS:3000});try{await c.connect();await c.db(env.MONGODB_DB).dropDatabase();}finally{await c.close();}}fs.rmSync(dir,{recursive:true,force:true});}};
}
module.exports={harness};
