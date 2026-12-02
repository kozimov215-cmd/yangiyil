'use strict';
const { randomUUID } = require('node:crypto');
const { createCanvas, loadImage } = require('./canvas-runtime');
const { TEMPLATES, generateImage } = require('./render');
const { tpl } = require('./i18n');
const fonts = { elegant: {file:'NameFont-Elegant.ttf', family:'NYElegant'}, classic:{file:'NameFont-Classic.ttf',family:'NYClassic'}, bold:{file:'NameFont-Bold.ttf',family:'NYBold'} };
function bad(message) { return Object.assign(new Error(message), {status:400}); }
function dimensions(b) {
  if (b.length > 24 && b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return [b.readUInt32BE(16),b.readUInt32BE(20)];
  if (b[0]===255 && b[1]===216) {
    let p=2;
    while(p+4<b.length) {
      if(b[p++]!==255) throw bad('JPEG fayl buzilgan.');
      while(b[p]===255)p++;
      const marker=b[p++]; if(marker===217||marker===218)break;
      if(marker===1 || (marker>=208 && marker<=215))continue;
      const n=b.readUInt16BE(p); if(n<2||p+n>b.length)break;
      if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker) && n>=7) return [b.readUInt16BE(p+5),b.readUInt16BE(p+3)];
      p+=n;
    }
  }
  throw bad('Faqat PNG yoki JPEG rasm yuboring.');
}
async function normalizeImage(value) {
  if(typeof value!=='string' || value.length>2800000)throw bad('Rasm 2 MB dan kichik bo‘lsin.');
  const base=value.replace(/^data:image\/(png|jpeg);base64,/, '');
  if(!/^[A-Za-z0-9+/]+={0,2}$/.test(base))throw bad('Rasm formati noto‘g‘ri.');
  const b=Buffer.from(base,'base64');
  const [w,h]=dimensions(b);
  if(w<200||h<200||w>4096||h>4096||w*h>8000000)throw bad('O‘lcham: kamida 200×200, ko‘pi bilan 4096 tomon va 8 megapiksel.');
  let img; try { img=await loadImage(b); } catch {throw bad('Rasmni o‘qib bo‘lmadi.');}
  const scale=Math.min(1,1600/w,1600/h); const c=createCanvas(Math.round(w*scale),Math.round(h*scale));
  const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
  const out=c.encodeSync('jpeg',87);
  if(out.length>650000)throw bad('Rasm juda katta. Soddaroq yoki kichikroq rasm tanlang.');
  return out.toString('base64');
}
function geometry(b) {
 const out={};
 for(const [k,min,max] of [['x',0.05,0.95],['y',0.05,0.95],['fontSize',0.015,0.2],['maxWidth',0.15,0.95]]){
  if(typeof b[k]!=='number'||!Number.isFinite(b[k])||b[k]<min||b[k]>max)throw bad(`${k}: ${min}–${max} oralig‘ida bo‘lsin.`);out[k]=b[k];
 }
 if(!/^#[0-9a-f]{6}$/i.test(b.color||''))throw bad('Rang noto‘g‘ri.');
 if(!Object.hasOwn(fonts,b.fontKey))throw bad('Shriftni tanlang.');
 return {...out,color:b.color,fontKey:b.fontKey,font:fonts[b.fontKey],footer:{x:0.5,y:0.97,size:0.018,color:b.color}};
}
function createCatalog(db) {
 const records=db.sessionMap('customDesigns');
 const templates=new Proxy(TEMPLATES,{
  ownKeys:()=>[...Object.keys(TEMPLATES),...records.keys()],
  get:(o,k)=>o[k]||records.get(k),
  getOwnPropertyDescriptor:(o,k)=>Object.hasOwn(o,k)?Object.getOwnPropertyDescriptor(o,k):records.get(k)?{configurable:true,enumerable:true,value:records.get(k)}:undefined,
 });
 const label=(lang,id)=>records.get(id)?{label:records.get(id).labels[lang]||records.get(id).labels.uz,caption:records.get(id).labels[lang]||records.get(id).labels.uz}:tpl(lang,id);
 function list(){return Object.keys(templates).map(id=>({id,custom:!!records.get(id),label:label('uz',id).label,enabled:!db.settings().disabledTemplates.includes(id)}));}
 async function prepare(input, existing) {
  const labels={};for(const lang of ['uz','ru','en']){const s=String(input.labels?.[lang]||input.labels?.uz||'').trim();if(!s||s.length>48)throw bad('Dizayn nomi 1–48 belgidan iborat bo‘lsin.');labels[lang]=s;}
  const imageBase64=input.imageBase64?await normalizeImage(input.imageBase64):existing?.imageBase64;
  if(!imageBase64)throw bad('Dizayn rasmini yuklang.');
  return {labels,...geometry(input),imageBase64};
 }
 async function save(input) {
  const id=input.id||'custom_'+randomUUID().replaceAll('-','').slice(0,16);
  if(!/^custom_[a-f0-9]{16}$/.test(id))throw bad('Standart dizaynni bu usulda o‘zgartirib bo‘lmaydi.');
  const old=records.get(id);if(input.id&&!old)throw bad('Dizayn topilmadi.');
  if(!old&&records.size>=8)throw bad('Ko‘pi bilan 8 ta qo‘shimcha dizayn saqlanadi.');
  const item=await prepare(input,old);
  db.checkStateCapacity(item,old);
  records.set(id,item);await db.flush();return {id};
 }
 async function remove(id){if(!records.get(id))throw bad('Qo‘shimcha dizayn topilmadi.');records.delete(id);db.updateSettings({disabledTemplates:db.settings().disabledTemplates.filter(x=>x!==id)});await db.flush();}
 const render=(id,name,lang,opts={})=>generateImage(id,name,lang,{...opts,template:records.get(id)});
 return {templates,label,list,save,remove,prepare,get:id=>records.get(id),render};
}
module.exports={createCatalog,normalizeImage,dimensions,geometry};
