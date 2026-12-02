'use strict';
// A bounded batch is completed inside an HTTP invocation. Cursor/progress live in MongoDB.
function createDurableBroadcast(db,bot){
 const jobs=db.sessionMap('webBroadcast');
 const status=()=>{const j=jobs.get('current');if(!j)return null;const {recipients,...view}=j;return view;};
 async function start(text,id){
  const old=jobs.get('current');if(old?.id===id)return status();
  if(old?.status==='running')throw Object.assign(new Error('Avvalgi tarqatishni tugating yoki to‘xtating.'),{status:409});
  const recipients=db.broadcastRecipients();
  const job={id,text,status:recipients.length?'running':'completed',recipients,cursor:0,total:recipients.length,sent:0,failed:0,blocked:0,skipped:0,startedAt:Date.now(),nextAttemptAt:0};
  jobs.set('current',job);await db.flush();return status();
 }
 async function step(){
  const job=jobs.get('current');if(!job||job.status!=='running')return status();
  if(!Array.isArray(job.recipients)){job.status='interrupted';jobs.set('current',job);await db.flush();return status();}
  const end=Date.now()+6000;let count=0;
  while(job.cursor<job.recipients.length&&Date.now()<end&&count<10){
   if(job.nextAttemptAt>Date.now())break;
   const id=job.recipients[job.cursor],u=db.getUser(id);let advance=true;
   if(!u||u.blocked||u.botBlocked)job.skipped++;
   else try{await bot.sendMessage(id,job.text,{disable_web_page_preview:true});job.sent++;}
   catch(e){const r=e.response?.body||{};if(r.error_code===429){job.nextAttemptAt=Date.now()+Math.min(3600,Math.max(1,r.parameters?.retry_after||5))*1000;advance=false;}else if(r.error_code===403){db.markBotBlocked(id,true);job.blocked++;}else job.failed++;}
   if(advance){job.cursor++;job.nextAttemptAt=0;}count++;
   if(job.cursor>=job.recipients.length){job.status='completed';job.finishedAt=Date.now();delete job.recipients;}
   jobs.set('current',{...job});await db.flush();
   if(!advance||job.status!=='running')break;
   await new Promise(r=>setTimeout(r,60));
  }
  return status();
 }
 async function stop(){const job=jobs.get('current');if(job?.status==='running'){job.status='stopped';job.finishedAt=Date.now();delete job.recipients;jobs.set('current',job);await db.flush();}return status();}
 return {status,start,step,stop};
}
module.exports={createDurableBroadcast};
