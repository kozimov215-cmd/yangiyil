'use strict';
const {createHmac}=require('node:crypto');
function webhookSecret(env){return env.WEBHOOK_SECRET || createHmac('sha256',env.BOT_TOKEN||'').update('newyear-webhook-v3').digest('hex');}
function applicationUrl(env){
 const raw=env.APP_URL || (env.VERCEL_PROJECT_PRODUCTION_URL?'https://'+env.VERCEL_PROJECT_PRODUCTION_URL:'');
 let u;try{u=new URL(raw);}catch{throw Object.assign(new Error('APP_URL ga Vercel saytining HTTPS manzilini kiriting.'),{status:400});}
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/')throw Object.assign(new Error('APP_URL faqat HTTPS domen bo‘lsin.'),{status:400});
 return u.origin;
}
module.exports={webhookSecret,applicationUrl};
