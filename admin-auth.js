'use strict';
const crypto=require('node:crypto');
const {promisify}=require('node:util');
const scrypt=promisify(crypto.scrypt);
const equal=(a,b)=>{const x=Buffer.from(String(a||'')),y=Buffer.from(String(b||''));return x.length===y.length&&crypto.timingSafeEqual(x,y);};
async function hashPassword(password){const salt=crypto.randomBytes(16).toString('hex');return salt+':'+(await scrypt(password,salt,64)).toString('hex');}
async function verifyPassword(password,hash){if(typeof password!=='string'||password.length>256||!/^([a-f0-9]{32}):([a-f0-9]{128})$/.test(hash||''))return false;const [salt,key]=hash.split(':');return equal((await scrypt(password,salt,64)).toString('hex'),key);}
function sign(payload,secret){const body=Buffer.from(JSON.stringify(payload)).toString('base64url');return body+'.'+crypto.createHmac('sha256',secret).update(body).digest('base64url');}
function verify(token,secret){try{if(typeof token!=='string'||token.length>2000)return null;const [body,sig,...rest]=token.split('.');if(rest.length||!equal(sig,crypto.createHmac('sha256',secret).update(body).digest('base64url')))return null;const p=JSON.parse(Buffer.from(body,'base64url'));return p.exp>Date.now()&&p.exp<Date.now()+9*3600000?p:null;}catch{return null;}}
module.exports={equal,hashPassword,verifyPassword,sign,verify};
