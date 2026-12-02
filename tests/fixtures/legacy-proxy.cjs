'use strict';
// The browser never receives BOT_API_URL credentials or the proxy secret.
module.exports=async function(req,res){
 const send=(status,data)=>{res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(data));};
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Robots-Tag','noindex, nofollow');
 try{
  const url=new URL(req.url,'http://local');const action=url.searchParams.get('action')||'session';
  const allowed=['login','logout','session','dashboard','users','design','image','broadcast','errors','audit','settings','user-block','design-save','design-delete','design-toggle','preview','broadcast-start','broadcast-stop'];
  if(!allowed.includes(action)||!['GET','POST'].includes(req.method))return send(404,{error:'Topilmadi.'});
  const secure=!!process.env.VERCEL;const cookieName=secure?'__Host-nyadmin':'nyadmin';
  const cookie=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='));const token=cookie?cookie.slice(cookieName.length+1):'';
  if(req.method==='POST'){
   const host=req.headers.host;let origin;try{origin=new URL(req.headers.origin).host;}catch{return send(403,{error:'Ruxsat yo‘q.'});}
   if(origin!==host||!String(req.headers['content-type']).startsWith('application/json'))return send(403,{error:'Ruxsat yo‘q.'});
  }
  if(action!=='login'&&!token)return send(401,{error:'Kiring.'});
  const base=new URL(process.env.BOT_API_URL||'');
  if(base.username||base.password||base.search||base.hash|| (base.protocol!=='https:'&&!(process.env.ADMIN_LOCAL==='1'&&['127.0.0.1','localhost'].includes(base.hostname))))throw new Error('config');
  if((process.env.ADMIN_PROXY_SECRET||'').length<32)throw new Error('config');
  let body;
  if(req.method==='POST'){
   if(req.body!==undefined)body=typeof req.body==='string'?req.body:JSON.stringify(req.body);
   else {const parts=[];let size=0;for await(const p of req){size+=p.length;if(size>3000000)return send(413,{error:'Fayl juda katta.'});parts.push(p);}body=Buffer.concat(parts).toString();}
   if(Buffer.byteLength(body)>3000000)return send(413,{error:'Fayl juda katta.'});
  }
  const target=new URL('/admin-api/'+action,base);for(const k of ['id','lang','q','page'])if(url.searchParams.has(k))target.searchParams.set(k,url.searchParams.get(k));
  const response=await fetch(target,{method:req.method,headers:{'Content-Type':'application/json','Authorization':'Bearer '+token,'x-admin-proxy-key':process.env.ADMIN_PROXY_SECRET,'x-admin-client-ip':String(req.headers['x-real-ip']||req.socket?.remoteAddress||'unknown')},body,signal:AbortSignal.timeout(25000),redirect:'error'});
  if(action==='login'&&response.ok){const data=await response.json();res.setHeader('Set-Cookie',`${cookieName}=${data.token}; HttpOnly; Path=/; SameSite=Strict; Max-Age=28800${secure?'; Secure':''}`);return send(200,{username:data.username});}
  if(action==='logout'&&response.ok)res.setHeader('Set-Cookie',`${cookieName}=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0${secure?'; Secure':''}`);
  res.statusCode=response.status;res.setHeader('Content-Type',response.headers.get('content-type')||'application/json');res.end(Buffer.from(await response.arrayBuffer()));
 }catch{return send(503,{error:'Bot serveriga ulanib bo‘lmadi. BOT_API_URL va server holatini tekshiring.'});}
};
