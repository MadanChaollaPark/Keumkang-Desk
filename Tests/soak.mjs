// Real executable, temp database, HTTP loopback only. No network sharing or user records.
// node Tests/soak.mjs <initial exe> <test output dir> <minutes or UTC timestamp> [seconds per round]
// To test an upgrade place <folder> <sha256> in <test output dir>/upgrade.txt.
// Only candidates/<folder>/Haeju.exe beneath that test directory is accepted.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
const [initial,dir,stop,interval='90']=process.argv.slice(2);
const base=path.resolve(dir),begin=Date.now(),end=stop.endsWith('Z')?Date.parse(stop):begin+Number(stop)*60000;
assert(end>begin&&Number(interval)>=1);
fs.mkdirSync(base,{recursive:true});
const folder=fs.mkdtempSync(path.join(base,'run-')),log=path.join(folder,'results.jsonl'),ticket=path.join(base,'upgrade.txt');
const digest=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const nonce=()=>randomUUID().replaceAll('-','');
let exe=path.resolve(initial),hash=digest(exe),p,url,instance='',version=0,cycles=0,paid=0,restarts=0,changes=0,worst=0;
const members=[],codes=new Set();
function report(event,extra={}){
 const line=JSON.stringify({event,at:new Date().toISOString(),sha256:hash,cycles,version,paid,changes,restarts,worst,...extra});
 fs.appendFileSync(log,line+'\n');console.log(line);
}
async function call(route,body){
 const headers={Authorization:'Bearer '+url.hash.slice(1),'X-Desk-Instance':instance,'Content-Type':'application/json'};
 const res=await fetch(url.origin+'/api/'+route,{headers,body:body&&JSON.stringify(body),method:body?'POST':'GET',signal:AbortSignal.timeout(30000)});
 assert.equal(res.status,200,route);return res.json();
}
async function check(){
 const state=await call('state');
 if(!instance)instance=state.instance;
 assert.equal(instance,state.instance);assert.equal(state.version,version);
 assert.equal(state.rows.length,version);
 assert.equal(state.rows.filter(x=>x.kind==='ledger').reduce((n,r)=>n+r.amount,0),paid);
 assert.equal(new Set(state.rows.map(r=>r.code)).size,version);
 assert.equal(new Set(state.rows.map(r=>r.id)).size,version);
 assert(state.rows.every(x=>x.kind==='member'||members.includes(x.link)));
}
async function start(){
 assert.equal(digest(exe),hash);
 const label=path.join(folder,nonce()+'.txt');
 p=spawn(exe,['--headless','--endpoint',label,'--data',path.join(folder,'synthetic')],{stdio:'ignore',windowsHide:true});
 for(let i=0;i<600&&!fs.existsSync(label);i++){assert.equal(p.exitCode,null);await sleep(100)}
 url=new URL(fs.readFileSync(label,'utf8'));fs.unlinkSync(label);
 assert.equal(url.hostname,'127.0.0.1');assert.equal(url.protocol,'http:');
 await check();report('ready');
}
async function close(){
 await call('test-stop',{});
 for(let i=0;i<150&&p.exitCode==null;i++)await sleep(100);
 assert.equal(p.exitCode,0);
}
async function exercise(){
 const t=Date.now(),before=version;
 const jobs=Array.from({length:20},(_,i)=>{
   const member={kind:'member',name:`연습 창구 ${i+1}`};
   const n=100*(i+1);
   const request={kind:'request',name:`연습 접수 ${cycles}`,day:'2026-12-14',link:members[i],amount:n*2};
   return {nonce:nonce(),op:'save',row:cycles?request:member,...(cycles?{paid:n,day:'2026-12-14'}:{})};
 });
 const responses=await Promise.all(jobs.map(x=>call('save',x)));
 for(const r of responses){assert(!codes.has(r.code));codes.add(r.code);if(!cycles)members.push(r.id)}
 const repeated=await call('save',jobs[cycles%20]);assert(repeated.repeated);
 const count=cycles?40:20;version+=count;
 if(cycles)paid+=21000;
 const delta=await call(`state?since=${before}&instance=${instance}`);
 assert.equal(delta.version,version);assert.equal(delta.rows.length,count);assert(!delta.reset);
 cycles++;const ms=Date.now()-t;worst=Math.max(ms,worst);
 if(cycles%10===0)await check();
 report('ok',{ms});
}
try{
 await start();
 while(Date.now()<end){
   const next=Date.now()+Number(interval)*1000;
   if(fs.existsSync(ticket)){
     const [name,sha]=fs.readFileSync(ticket,'utf8').trim().split(/\s+/);
     assert(/^[a-zA-Z0-9_-]+$/.test(name));
     const candidate=path.join(base,'candidates',name,'Haeju.exe');
     assert.equal(digest(candidate),sha.toLowerCase());
     if(hash!==sha.toLowerCase()){
       await check();await close();hash=sha.toLowerCase();exe=candidate;changes++;restarts++;await start();
     }
   }else if(cycles&&cycles%15===0){await check();await close();restarts++;await start()}
   await exercise();
   await sleep(Math.max(0,Math.min(next,end)-Date.now()));
 }
 await check();await close();report('finished',{elapsedSeconds:Math.round((Date.now()-begin)/1000)});
} catch(error){report('failed',{reason:error.name,code:error.code});throw error}
finally{if(p&&p.exitCode==null)p.kill()}
