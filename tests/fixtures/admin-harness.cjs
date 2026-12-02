'use strict';
const http=require('node:http'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createDatabase}=require('../../db');const {createCatalog}=require('../../design-catalog');
const {createWebAdmin}=require('../../web-admin');const {hashPassword}=require('../../admin-auth');
const {initAssets}=require('../../render');const proxy=require('./legacy-proxy.cjs');const {closeServer}=require('./test-http.cjs');
async function harness(){
 initAssets(['uz','ru','en']);const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ny-web-'));
 const env={STORAGE_MODE:'json',DATA_DIR:dir,ADMIN_USERNAME:'testadmin',ADMIN_PASSWORD_HASH:await hashPassword('test-password'),ADMIN_SESSION_SECRET:'s'.repeat(40),ADMIN_PROXY_SECRET:'p'.repeat(40)};
 const db=createDatabase({env});await db.init();const catalog=createCatalog(db),sent=[];
 const bot={sendMessage:async(id,text)=>{sent.push({id,text});return {message_id:sent.length};},getChatMember:async()=>({status:'administrator'})};
 let tail=Promise.resolve();const exclusive=fn=>{const work=tail.catch(()=>{}).then(fn);tail=work;return work;};
 const admin=createWebAdmin({env,db,bot,catalog,admin:{isBroadcasting:()=>false},getMe:()=>({id:1000,username:'testbot'}),startedAt:Date.now(),exclusive});
 const backend=http.createServer(admin.handle);await new Promise(r=>backend.listen(0,'127.0.0.1',r));
 const previous={BOT_API_URL:process.env.BOT_API_URL,ADMIN_PROXY_SECRET:process.env.ADMIN_PROXY_SECRET,ADMIN_LOCAL:process.env.ADMIN_LOCAL};
 process.env.BOT_API_URL='http://127.0.0.1:'+backend.address().port;process.env.ADMIN_PROXY_SECRET=env.ADMIN_PROXY_SECRET;process.env.ADMIN_LOCAL='1';
 const config=JSON.parse(fs.readFileSync(path.join(__dirname,'../../vercel.json')));
 const site=http.createServer((req,res)=>{for(const h of config.headers[0].headers)res.setHeader(h.key,h.value);if(req.url.startsWith('/api/admin'))return proxy(req,res);const name=new URL(req.url,'http://local').pathname;const files={'/':'index.html','/app.js':'app.js','/style.css':'style.css','/robots.txt':'robots.txt'};if(!files[name]){res.writeHead(404);return res.end();}res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(path.join(__dirname,'../../public',files[name])));});
 await new Promise(r=>site.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+site.address().port;
 async function request(action,data,cookie='',origin=base,params={}){return fetch(base+'/api/admin?'+new URLSearchParams({action,...params}),{method:data===undefined?'GET':'POST',headers:{...(data===undefined?{}:{'Content-Type':'application/json',Origin:origin}),Cookie:cookie},body:data===undefined?undefined:JSON.stringify(data)});}
 return {base,backend:'http://127.0.0.1:'+backend.address().port,request,db,catalog,env,sent,admin,dir,async close(){admin.stop();await admin.drain();await tail.catch(()=>{});await closeServer(site);await closeServer(backend);await db.close();fs.rmSync(dir,{recursive:true,force:true});for(const [k,v]of Object.entries(previous))v===undefined?delete process.env[k]:process.env[k]=v;}};
}
module.exports={harness};
