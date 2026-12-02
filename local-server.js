'use strict';
require('dotenv').config();
require('node:dns').setDefaultResultOrder('ipv4first');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {createEndpoints}=require('./serverless-api');const endpoints=createEndpoints();
const headers=require('./vercel.json').headers[0].headers;
http.createServer((req,res)=>{
 for(const h of headers)res.setHeader(h.key,h.value);
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/api/admin')return endpoints.admin(req,res);
 if(pathname==='/api/telegram'||pathname==='/telegram/webhook')return endpoints.telegram(req,res);
 const files={'/':'index.html','/app.js':'app.js','/style.css':'style.css','/robots.txt':'robots.txt'},file=files[pathname];
 if(!file){res.writeHead(404);return res.end('Not found');}
 res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.txt')?'text/plain':'text/html; charset=utf-8');res.end(fs.readFileSync(path.join(__dirname,'public',file)));
}).listen(Number(process.env.PORT||3000),'127.0.0.1',()=>console.log('Sayt: http://127.0.0.1:'+(process.env.PORT||3000)+' — Telegram uchun Vercel HTTPS webhook kerak.'));
