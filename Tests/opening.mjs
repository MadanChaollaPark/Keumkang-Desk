// Ten-minute rehearsal on 20 independent local processes, with a disposable TLS
// database. Includes a real scheduled change and a scheduled server outage.
import {withMaria} from './maria-fixture.mjs';
import {launchDesk,temp,upload,nonce,deskTest} from './fixture.mjs';
import {createServer} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';

const socket=createServer();
await new Promise(ok=>socket.listen(0,'127.0.0.1',ok));
const port=socket.address().port;await new Promise(ok=>socket.close(ok));assert(port>=49152);
const root=temp('opening-'),desks=[];
let main,copy,rounds=0,paid=0,started;
const dayStart=Date.now();
const log=state=>console.log(JSON.stringify({state,at:new Date().toISOString(),desks:desks.length,rounds,paid,elapsed:Math.round((Date.now()-dayStart)/1000)}));
const ext=i=>'sindo:T'+String(i+1).padStart(3,'0')+'/01';
const active=async()=>{
 const s=await main.state(),numbers=new Set(s.rows.map(x=>x.code));
 assert.equal(s.rows.length,numbers.size);
 assert.equal(s.rows.filter(r=>r.kind==='ledger').reduce((t,x)=>t+x.amount,0),paid);
 assert.equal(s.rows.filter(r=>r.kind==='request').length,rounds*20);
 for(let start=1;start<20;start+=5)await Promise.all(desks.slice(start,start+5).map(async desk=>{
  const view=await desk.state();
  assert.equal(view.instance,s.instance);assert.equal(view.version,s.version);
  assert.deepEqual(view.rows.map(x=>x.id).sort(),s.rows.filter(r=>r.kind!=='memo').map(x=>x.id).sort())
 }));
 return s
};
async function openRound(){
 const s=await main.state(),day=s.today,name='연습 연등 '+(rounds+1);
 const event=await main.save({kind:'event',name,day,numberFrom:1,numberTo:20,amount:30000,category:'연등'});
 const ev=(await main.state()).rows.find(r=>r.id===event.id);
 const jobs=desks.map((desk,i)=>{
  const who=s.rows.find(r=>r.external===ext(i));assert(who,'Missing imported test member');
  const args={id:who.id,rev:who.rev,nonce:nonce(),method:'현금',day,mode:'join',eventId:ev.id,eventRev:ev.rev,amount:30000,paid:(i+1)*100};
  return desk.command('counter',args).then(async saved=>{
   const replay=await desk.command('counter',args);assert(replay.repeated);return saved
  })
 });
 const results=await Promise.all(jobs);
 assert.equal(new Set(results.map(x=>x.code)).size,20);
 paid+=21000;rounds++;
 const current=await active();
 const places=current.rows.filter(x=>x.kind==='request'&&x.eventId===event.id).map(x=>Number(x.place)).sort((a,b)=>a-b);
 assert.deepEqual(places,Array.from({length:20},(_,i)=>i+1));
}
async function until(condition,stage){
 const expires=Date.now()+380000;let next=Date.now()+21000;
 while(Date.now()<expires){
  if(await condition())return;
  if(Date.now()>=next){
   await openRound();if(rounds%3===0)log(stage);next=Date.now()+29500
  }
  await delay(1800)
 }
 throw Error('No scheduled result in '+stage)
}
try{
 await withMaria(async({seed,client,pin,query,dump})=>{
  const newMembers=Array.from({length:20},(_,i)=>{
   const id='T'+String(i+1).padStart(3,'0'),name='연습 접수 '+(i+1);
   return `INSERT INTO sindo1(mcode,daeju) VALUES ('${id}','${name}'); INSERT INTO sindo2(mcode,rcode,irum,famiry) VALUES ('${id}','01','${name}','본인');`
  });
  query(newMembers.join('\n'));
  const start=async i=>{
   const folder=path.join(root,'office-'+i);fs.mkdirSync(folder);seed(folder);
   const desk=await launchDesk({folder,port,lan:true});desks.push(desk);return desk
  };
  main=await start(1);
  const p=await main.api('bridge/preview',{installed:true,pin});
  assert(p.live&&p.consistent);assert.equal(p.total,26);assert.equal((await main.state()).rows.length,0);
  await main.api('bridge/apply',{ticket:p.ticket,remember:true,minutes:5});
  await main.api('network',{op:'start',address:'127.0.0.1'});
  for(let i=2;i<=20;i++){
   const desk=await start(i);
   const invite=await main.api('network',{op:'invite',name:'실습 '+i});
   const role=await desk.api('network',{op:'connect',data:invite.ticket});
   // A loopback server at each desk could be a different local copy.
   assert.equal(role.bookCheck,'unknown');
   assert.equal((await desk.state()).rows.length,26)
  }
  await main.save({kind:'memo',link:(await main.state()).rows.find(r=>r.external===ext(1)).id,name:'공유 금지',day:(await main.state()).today});
  started=(await main.state()).bridge;
  assert((await main.api('status')).network.peers.every(x=>x.bookCheck==='unknown'));
  await openRound();log('TLS preview applied once; 20 desks, codes, concurrent numbers and replays verified');
  query("UPDATE sindo2 SET birum='자동 확인 연습' WHERE mcode='T001';");
  const expect=query('SELECT COUNT(*) FROM sindo2;');
  await until(async()=>(await main.api('status')).bridgeOptions.lastCheck?.changed,'source available');
  for(const d of desks){
   const s=await d.state();assert(s.sourceAttention);
   assert.notEqual(s.rows.find(x=>x.external===ext(0)).dharma,'자동 확인 연습');
   if(d!==main)assert.equal((await d.api('status')).bridgeOptions,undefined);
  }
  const fresh=await main.api('bridge/refresh',{});
  assert.equal(fresh.updated,1);
  await openRound();
  await main.api('bridge/apply',{ticket:fresh.ticket,remember:true,minutes:5,recheck:true});
  assert.equal(query('SELECT COUNT(*) FROM sindo2;'),expect);assert.equal(expect,'22');
  assert.equal(query('SELECT COUNT(*) FROM haengsa;'),'1');assert.equal(query('SELECT COUNT(*) FROM suib;'),'1');
  assert.equal((await desks[19].state()).rows.find(x=>x.external===ext(0)).dharma,'자동 확인 연습');
  copy=dump();assert(!copy.includes(client.password));
  log('all desks warned, only the reviewed change reached the final desk; no write-back to source');
 },{tls:true});
 await main.api('bridge/refresh',{},503);
 for(const d of desks)assert.equal((await d.state()).sourceAttention,true);
 log('server stopped, writing counters on local book');
 await openRound();
 await until(async()=>!!(await main.api('status')).bridgeOptions.issue,'source offline');
 const current=await active();
 assert.equal(current.bridge.code,started.code);
 assert.equal((await main.api('status')).bridgeOptions.minutes,5);
 const preview=await main.api('bridge/file',upload(copy,'backup_연습.sql'));
 assert.equal(preview.same,26);assert.equal(preview.held,0);assert.equal(preview.added,0);
 await openRound();
 await main.api('bridge/apply',{ticket:preview.ticket,recheck:true});
 const status=await main.api('status');assert.equal(status.bridgeOptions.minutes,0);
 const confirmed=await active();assert.equal(confirmed.bridge.mode,'file');
 for(const d of desks)assert.equal((await d.state()).sourceAttention,false);
 const password=nonce();
 const exported=await main.api('backup',{password},200,true);
 await deskTest(async blank=>{
  const check=await blank.api('restore',upload(exported,'isolated.kdb',{password}));assert(check.empty);
  await blank.api('restore',upload(exported,'isolated.kdb',{password,confirm:'yes'}));
  const restored=await blank.state();
  assert.equal(restored.version,confirmed.version);
  const order=(a,b)=>a.rev-b.rev;assert.deepEqual(restored.rows.sort(order),confirmed.rows.sort(order));
  assert.equal((await blank.api('status')).network.hosting,false);
  assert.equal((await blank.api('bridge/status')).saved,false)
 });
 log('PASS after scheduled server failure, continued transactions, SQL fallback and exact blank-book restore');
}finally{
 for(const d of desks.reverse())await d.stop().catch(()=>{})
}
