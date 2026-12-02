'use strict';
const {randomUUID,createHash}=require('node:crypto');
const fs=require('node:fs');const path=require('node:path');
const {equal,verifyPassword,sign,verify}=require('./admin-auth');
const {generateImage}=require('./render');
const {validateName}=require('./validation');
const log=require('./logger');
function error(status,message){return Object.assign(new Error(message),{status});}
function createWebAdmin({env,db,bot,catalog,admin,getMe,startedAt,exclusive}){
 const configured=!!env.ADMIN_USERNAME&&/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(env.ADMIN_PASSWORD_HASH||'')&&(env.ADMIN_SESSION_SECRET||'').length>=32&&(env.ADMIN_PROXY_SECRET||'').length>=32;
 for(const key of ['ADMIN_PASSWORD_HASH','ADMIN_SESSION_SECRET','ADMIN_PROXY_SECRET'])log.addSecret(env[key]);
 const sessions=db.sessionMap('webSessions'),audit=db.sessionMap('webAudit'),jobs=db.sessionMap('webBroadcast');
 const durable=env.SERVERLESS?require('./durable-broadcast').createDurableBroadcast(db,bot):null;
 const rates=env.SERVERLESS?db.sessionMap('webLoginRates'):new Map();let globalRate=rates.get('global')||{at:0,count:0},task=Promise.resolve(),active=false,stopRequested=false;
 admin.setExternalBroadcast?.(()=>active);
 function record(action,detail=''){const key=Date.now()+'_'+randomUUID().slice(0,8);audit.set(key,{at:Date.now(),actor:env.ADMIN_USERNAME,action,detail:String(detail).slice(0,150)});while(audit.size>100)audit.delete(audit.keys().next().value);}
 function rate(ip){const now=Date.now();if(now-globalRate.at>900000)globalRate={at:now,count:0};rates.set('global',globalRate);if(++globalRate.count>100)throw error(429,'Ko‘p urinish. 15 daqiqadan keyin qayta urinib ko‘ring.');const key=createHash('sha256').update(ip).digest('hex');let r=rates.get(key);if(!r||now-r.at>900000)r={at:now,count:0};r.count++;rates.set(key,r);if(rates.size>1000)rates.delete(rates.keys().next().value);if(r.count>10)throw error(429,'Ko‘p urinish. 15 daqiqadan keyin qayta urinib ko‘ring.');}
 async function body(req){let n=0;const chunks=[];for await(const c of req){n+=c.length;if(n>3000000)throw error(413,'Rasm 2 MB dan kichik bo‘lsin.');chunks.push(c);}try{return JSON.parse(Buffer.concat(chunks).toString()||'{}');}catch{throw error(400,'Noto‘g‘ri JSON.');}}
 function session(req){const token=String(req.headers.authorization||'').replace(/^Bearer /,'');const p=verify(token,env.ADMIN_SESSION_SECRET);if(!p||p.user!==env.ADMIN_USERNAME||!sessions.get(p.sid)||p.pw!==createHash('sha256').update(env.ADMIN_PASSWORD_HASH).digest('hex'))throw error(401,'Qayta kiring.');return p;}
 function settingsPatch(b){const p={};for(const [k,max] of [['dailyLimit',10000],['minIntervalSec',3600]]){if(!Number.isInteger(b[k])||b[k]<0||b[k]>max)throw error(400,`${k} qiymati noto‘g‘ri.`);p[k]=b[k];}if(typeof b.maintenance!=='boolean')throw error(400,'Holat noto‘g‘ri.');p.maintenance=b.maintenance;if(b.footer!==null&&(typeof b.footer!=='string'||b.footer.length>80))throw error(400,'Imzo 80 belgidan oshmasin.');p.footer=b.footer;const channel=String(b.requiredChannel||'').trim();if(channel&&!/^@[A-Za-z][A-Za-z0-9_]{4,31}$/.test(channel))throw error(400,'Kanal @username shaklida bo‘lsin.');p.requiredChannel=channel;return p;}
 async function wait(ms){const end=Date.now()+ms;while(!stopRequested&&Date.now()<end)await new Promise(r=>setTimeout(r,Math.min(250,end-Date.now())));}
 async function broadcast(job){
  try{const ids=db.broadcastRecipients();job.total=ids.length;
   for(const id of ids){if(stopRequested||!db.isReady()){job.status='stopped';break;}const user=db.getUser(id);if(!user||user.blocked||user.botBlocked){job.skipped++;continue;}
    let done=false;for(let a=0;a<3&&!stopRequested;a++){
     try{await bot.sendMessage(id,job.text,{disable_web_page_preview:true});job.sent++;done=true;break;}catch(e){const b=e.response?.body||{};if(b.error_code===429){await wait(Math.min(60,b.parameters?.retry_after||5)*1000);continue;}if(b.error_code===403){db.markBotBlocked(id,true);job.blocked++;}else job.failed++;done=true;break;}
    }
    if(!done&&!stopRequested)job.failed++;
    await exclusive(async()=>{jobs.set('current',{...job});await db.flush();});await wait(60);
   }
   if(job.status==='running')job.status=stopRequested?'stopped':'completed';
  }catch(e){job.status='interrupted';job.error='Ulanish uzildi. Natijani tekshirib qayta boshlang.';log.warn('Web broadcast:',e.message);}
  finally{job.finishedAt=Date.now();jobs.set('current',{...job});await db.flush().catch(()=>{});active=false;}
 }
 async function handle(req,res){
  const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));};
  const image=(b)=>{res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(b);};
  try{
   if(!configured)throw error(503,'Admin server sozlamalari kiritilmagan.');
   if(!equal(req.headers['x-admin-proxy-key'],env.ADMIN_PROXY_SECRET))throw error(403,'Ruxsat yo‘q.');
   if(!db.isReady())throw error(503,'Baza ulanishi tiklanmoqda.');
   const url=new URL(req.url,'http://bot');const action=url.pathname.slice('/admin-api/'.length);
   const gets=new Set(['session','dashboard','users','design','image','broadcast','errors','audit']);
   const posts=new Set(['login','logout','settings','user-block','design-save','design-delete','design-toggle','preview','broadcast-start','broadcast-stop','broadcast-step','telegram-connect','telegram-status']);
   if(!(req.method==='GET'?gets: req.method==='POST'?posts:new Set()).has(action))throw error(404,'Topilmadi.');
   if(action==='login'){
    await exclusive(async()=>{try{rate(String(req.headers['x-admin-client-ip']||'unknown'));}finally{await db.flush();}});
    const b=await body(req);const ok=await verifyPassword(b.password,env.ADMIN_PASSWORD_HASH);
    if(!equal(b.username,env.ADMIN_USERNAME)||!ok)throw error(401,'Login yoki parol noto‘g‘ri.');
    const p={sid:randomUUID(),user:env.ADMIN_USERNAME,exp:Date.now()+8*3600000,pw:createHash('sha256').update(env.ADMIN_PASSWORD_HASH).digest('hex')};
    await exclusive(async()=>{for(const [id,s]of sessions)if(s.exp<=Date.now())sessions.delete(id);if(sessions.size>=30)sessions.delete(sessions.keys().next().value);sessions.set(p.sid,{exp:p.exp});record('Kirish');await db.flush();});
    return json(200,{token:sign(p,env.ADMIN_SESSION_SECRET),username:env.ADMIN_USERNAME});
   }
   const auth=session(req);
   if(req.method==='GET'){
    if(action==='session')return json(200,{username:auth.user});
    if(action==='dashboard')return json(200,{stats:db.getStats(),days:db.dailyStats(),settings:db.settings(),designs:catalog.list(),bot:{username:getMe().username,ready:db.isReady(),uptime:Date.now()-startedAt,runtime:env.SERVERLESS?'Vercel':'server'},broadcast:status()});
    if(action==='users')return json(200,db.listUsers((url.searchParams.get('q')||'').slice(0,100),Math.max(1,Math.min(100000,Number(url.searchParams.get('page'))||1))));
    if(action==='errors')return json(200,{errors:db.lastErrors(50).map(e=>({...e,msg:log.redact(e.msg)}))});
    if(action==='audit')return json(200,{items:[...audit].map(x=>x[1]).reverse()});
    if(action==='broadcast')return json(200,status());
    const id=url.searchParams.get('id');if(!Object.hasOwn(catalog.templates,id))throw error(404,'Dizayn topilmadi.');
    if(action==='design'){const item=catalog.get(id);if(!item)throw error(400,'Standart dizayn tahrirlanmaydi.');return json(200,{id,...item});}
    if(action==='image'){const item=catalog.get(id);if(item)return image(Buffer.from(item.imageBase64,'base64'));const lang=['uz','ru','en'].includes(url.searchParams.get('lang'))?url.searchParams.get('lang'):'uz';return image(fs.readFileSync(path.join(__dirname,'assets',catalog.templates[id].base+'_'+lang+'.jpg')));}
   }
   const b=await body(req);
   if(action==='preview'){const name=validateName(b.name||'Aziza Karimova');if(!name.ok)throw error(400,'Sinov ismini to‘g‘ri kiriting.');const template=await catalog.prepare(b,catalog.get(b.id));return image(await generateImage('preview',name.name,'uz',{template,footer:''}));}
   return await exclusive(async()=>{
    if(action==='logout'){sessions.delete(auth.sid);await db.flush();return json(200,{ok:true});}
    if(action==='telegram-status') { const info=await bot.getWebHookInfo();return json(200,{url:info.url,pending:info.pending_update_count||0,lastError:log.redact(info.last_error_message||'')}); }
    if(action==='telegram-connect') {
     const {applicationUrl,webhookSecret}=require('./platform-config');const url=applicationUrl(env)+'/api/telegram';
     await bot.setWebHook(url,{secret_token:webhookSecret(env),max_connections:1,allowed_updates:JSON.stringify(['message','callback_query','my_chat_member'])});
     await bot.setMyCommands(require('./i18n').commands('uz')).catch(()=>{});
     record('Telegram Vercel’ga ulandi');await db.flush();return json(200,{url});
    }
    if(action==='broadcast-step') {if(!durable)throw error(400,'Bu rejim qo‘llanmaydi.');return json(200,await durable.step());}
    if(action==='settings'){const p=settingsPatch(b);if(p.requiredChannel&&p.requiredChannel!==db.settings().requiredChannel){const member=await bot.getChatMember(p.requiredChannel,getMe().id).catch(()=>null);if(!member||!['administrator','creator'].includes(member.status))throw error(400,'Botni avval kanalga admin qiling.');}db.updateSettings(p);record('Sozlamalar yangilandi');}
    if(action==='user-block'){if(typeof b.blocked!=='boolean'||!Number.isSafeInteger(b.id)||!db.getUser(b.id))throw error(400,'Foydalanuvchi topilmadi.');db.setBlocked(b.id,b.blocked);record(b.blocked?'Foydalanuvchi bloklandi':'Blok olindi',b.id);}
    if(action==='design-save'){const r=await catalog.save(b);record('Dizayn saqlandi',r.id);await db.flush();return json(200,r);}
    if(action==='design-delete'){await catalog.remove(b.id);record('Dizayn o‘chirildi',b.id);}
    if(action==='design-toggle'){if(!Object.hasOwn(catalog.templates,b.id)||typeof b.enabled!=='boolean')throw error(400,'Dizayn topilmadi.');const set=new Set(db.settings().disabledTemplates);b.enabled?set.delete(b.id):set.add(b.id);db.updateSettings({disabledTemplates:[...set]});record('Dizayn holati o‘zgardi',b.id);}
    if(action==='broadcast-start'){
     if(typeof b.text!=='string'||!b.text.trim()||b.text.length>4000||!/^[-a-f0-9]{36}$/.test(b.requestId||''))throw error(400,'Xabar 1–4000 belgi bo‘lsin.');
     if(durable){const result=await durable.start(b.text.trim(),b.requestId);record('Xabar tarqatish navbatga qo‘shildi');await db.flush();return json(200,result);}
     const old=jobs.get('current');if(old?.id===b.requestId)return json(200,status());
     if(active||admin.isBroadcasting())throw error(409,'Boshqa xabar tarqatish davom etmoqda.');
     const job={id:b.requestId,text:b.text.trim(),status:'running',total:db.broadcastRecipients().length,sent:0,failed:0,blocked:0,skipped:0,startedAt:Date.now()};
     jobs.set('current',job);record('Ommaviy xabar boshlandi',job.total+' qabul qiluvchi');await db.flush();active=true;stopRequested=false;
     task=new Promise(resolve=>setImmediate(resolve)).then(()=>broadcast({...job}));return json(200,status());
    }
    if(action==='broadcast-stop'){if(durable)await durable.stop();stopRequested=true;record('Xabar tarqatishni to‘xtatish so‘raldi');}
    await db.flush();return json(200,{ok:true});
   });
  }catch(e){if(!res.headersSent)json(e.status||500,{error:e.status?e.message:'Amal bajarilmadi. Qayta urinib ko‘ring.'});if(!e.status)log.error('Web admin:',e);}
 }
 function status(){if(durable)return durable.status();const j=jobs.get('current');return j?{...j,status:j.status==='running'&&!active?'interrupted':j.status}:null;}
 return {handle,stop:()=>{stopRequested=true;},drain:()=>task,status};
}
module.exports={createWebAdmin};
