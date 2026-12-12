// node Tests/continuity.mjs [even seat count, 4–20] [optional alternate exe]
// Uses disposable profiles, invented people and loopback sharing only.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import {gzipSync} from 'node:zlib';
import path from 'node:path';
import fs from 'node:fs';
import {launchDesk,nonce,temp,upload} from './fixture.mjs';

const count=Number(process.argv[2]||4);
assert(Number.isInteger(count)&&count>=4&&count<=20&&count%2===0,'Use 4, 6, …, 20 seats');
const primary=path.resolve(process.env.EXE||'bin/Release/net10.0-windows/win-x64/Haeju.exe');
const alternate=path.resolve(process.argv[3]||primary);
for(const file of [primary,alternate])assert(fs.statSync(file).isFile());
const program=i=>i%2===1?primary:alternate;
const root=temp('continuity-');
const fresh=(label,i)=>fs.mkdtempSync(path.join(root,label+'-'+i+'-'));
const balance=s=>s.rows.filter(x=>x.kind==='ledger').reduce((a,r)=>a+r.amount,0);

async function getPort(){
 const socket=createServer();
 await new Promise((ok,fail)=>{socket.once('error',fail);socket.listen(0,'127.0.0.1',ok)});
 const port=socket.address().port;
 await new Promise(ok=>socket.close(ok));assert(port>=49152&&port<=65535);
 return port
}

// Let the rest of a started batch settle before tearing down any process.
async function batch(tasks){
 const finished=await Promise.allSettled(tasks);
 for(const result of finished)if(result.status==='rejected')throw result.reason;
 return finished.map(x=>x.value)
}

async function exercise(job){
 const live=new Set();
 const start=async (port,i,folder)=>{
  const desk=await launchDesk({port,lan:true,folder,exe:program(i)});
  live.add(desk);return desk
 };
 const interrupt=async desk=>{
  assert(live.has(desk));await desk.interrupt();live.delete(desk)
 };
 try{await job(start,interrupt)}
 finally{await batch([...live].map(d=>d.stop()))}
}

const serve=d=>d.api('network',{op:'start',address:'127.0.0.1'});

async function connect(host,desk,i,expectedCode){
 const invite=await host.api('network',{op:'invite',name:'연습창구 '+i,counterOnly:true});
 if(expectedCode)assert.equal(JSON.parse(invite.ticket).sourceCode,expectedCode);
 await desk.api('network',{op:'connect',data:invite.ticket});await desk.state();
 const role=(await desk.api('status')).network;
 assert.equal(role.counterOnly,true);
 if(expectedCode)assert.equal(role.bookCheck,'match')
}

async function replacement(start,interrupt){
 const port=await getPort(),password=nonce();
 const source=await start(port,1,fresh('first',1)),desks=[source];
 const preview=await source.api('bridge/file',upload("INSERT INTO sindo1(mcode,daeju) VALUES ('100','확인연습');",'금강 사본.sql'));
 await source.api('bridge/apply',{ticket:preview.ticket});
 const original=await source.state(),day=original.today;
 assert.equal(original.rows.length,1);
 const each=async job=>{
  for(let i=0;i<count;i+=5)await batch(desks.slice(i,i+5).map((d,k)=>job(d,i+k)))
 };
 const restore=async(d,bytes,records)=>{
  const info=await d.api('restore',upload(bytes,'예비용.kdb',{password}));
  assert.equal((await d.state()).rows.length,0);
  await d.api('restore',upload(bytes,'예비용.kdb',{password,confirm:'yes',fingerprint:info.fingerprint}));
  const snap=await d.state();assert.deepEqual(snap.rows,records);
  const status=await d.api('status');
  assert.equal(status.network.peers.length,0);assert(!status.network.hosting);
  return snap
 };
 await serve(source);
 for(let i=2;i<=count;i+=4){
  const jobs=Array.from({length:Math.min(4,count-i+1)},(_,k)=>start(port,i+k,fresh('desk',i+k)));
  desks.push(...await batch(jobs))
 }
 await each(async(d,i)=>{if(i)await connect(source,d,i+1)});
 const cards=await batch(desks.map((d,i)=>d.save({kind:'member',name:'종무실연습'+String(i+1).padStart(2,'0')})));
 const after=await source.state(),people=cards.map(c=>after.rows.find(x=>x.id===c.id));
 const work=people.map((row,i)=>({
  mode:'join',day,id:row.id,rev:row.rev,category:'기도',name:'재개 연습',
  method:'현금',paid:(i+1)*1000,amount:30000,nonce:nonce()
 }));
 await batch(desks.map((d,i)=>d.command('counter',work[i])));
 const total=count*(count+1)*500;
 const before=await source.state();
 assert.equal(before.rows.length,3*count+1);assert.equal(balance(before),total);
 const backup=await source.api('backup',{password},200,true);
 const file=path.join(root,'연습 장부.kdb');fs.writeFileSync(file,backup,{flag:'wx'});
 await interrupt(source);
 await each(async(d,i)=>{if(i)await d.api('state',undefined,503)});
 console.log('PASS',count,'separate desks, encrypted backup during sharing, simulated primary lost and all other desks stopped.');

 const next=await start(port,1,fresh('replacement',1));
 const recovered=await restore(next,fs.readFileSync(file),before.rows);
 assert.equal(balance(recovered),total);assert.equal(recovered.bridge.code,before.bridge.code);
 await serve(next);
 await each(async(d,i)=>{if(i)await d.api('state',undefined,503)});
 console.log('PASS spare restored exact records and source. No automatic attachment to a new host at the old address.');

 desks[0]=next;
 await each(async(d,i)=>{
  if(i){await d.api('network',{op:'disconnect'});await connect(next,d,i+1)}
  const s=await d.state();assert.equal(balance(s),total);assert.equal(s.rows.length,before.rows.length)
 });
 const prior=new Date(Date.parse(day+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 const ref=prior.replaceAll('-','')+'-02-001';
 const paper={...work[1],day:prior,paperRef:ref,nonce:nonce(),paid:5000,name:'종이 대조'};
 await next.command('counter',paper);
 await next.command('counter',{...paper,nonce:nonce()},409);
 const ending=await next.state();assert.equal(balance(ending),total+5000);
 await each(async(d,i)=>{if(i)assert.equal(balance(await d.state()),total+5000)});
 const exported=await next.api('backup',{password},200,true);
 const spare=await start(port,2,fresh('isolated',2));
 await restore(spare,exported,ending.rows);
 console.log('PASS renewed',count-1,'limited roles, one paper slip, all seats see',total+5000,'and a second restore matches.')
}

async function separateBooks(start){
 const per=count/2;
 // The same address, member number and contact details are intentional.
 const contents="INSERT INTO sindo1(mcode,daeju) VALUES ('1100','같은이름'); "+
   "INSERT INTO sindo2(mcode,rcode,irum,handphone) VALUES ('1100','01','같은이름','010-0000-0281');";
 const book=async label=>{
  const port=await getPort(),seats=[];
  const open=async i=>{
   const number=i+1+(label-1)*per;
   const folder=fresh('room-'+label,number),out=path.join(folder,'연습.hcheck');
   fs.writeFileSync(path.join(folder,'fixture.ini'),'[local]\nSERVER=temple.example.invalid\nPORT=3306\nDB=office_'+label+'\n');
   const run=spawnSync(program(number),
    ['--headless','--data',folder,'--survey','--desk',String(number),'--report',out],
    {windowsHide:true,timeout:25000});
   assert.equal(run.status,0);
   const survey=JSON.parse(fs.readFileSync(out,'utf8'));
   assert.equal(survey.data.source,'network');assert.equal(survey.desk,number);
   assert.match(survey.data.code,/^[A-F0-9]{4}(-[A-F0-9]{4}){2}$/);
   const desk=await start(port,number,folder);desk.code=survey.data.code;
   return desk
  };
  const host=await open(0);seats.push(host);
  const p=await host.api('bridge/file',upload(contents,'동일번호.sql',{installed:'yes'}));
  await host.api('bridge/apply',{ticket:p.ticket});await serve(host);
  for(let i=1;i<per;i+=2){
   const group=await batch(Array.from({length:Math.min(2,per-i)},(_,k)=>open(i+k)));
   for(const desk of group){
    assert.equal(desk.code,host.code);
    await connect(host,desk,seats.length+1,host.code);seats.push(desk)
   }
  }
  const member=(await host.state()).rows.find(x=>x.kind==='member');assert(member);
  const peers=(await host.api('status')).network.peers;
  assert.equal(peers.length,per-1);assert(peers.every(p=>p.bookCheck==='match'));
  return {seats,host,member,label}
 };
 const groups=await batch([book(1),book(2)]);
 assert.notEqual(groups[0].host.code,groups[1].host.code);
 assert.notEqual((await groups[0].host.state()).instance,(await groups[1].host.state()).instance);
 console.log('PASS two distinct books, identical member IDs, names and contacts.',per,'seats per book.');
 const receive=async(d,g,i,code=200)=>{
  const day=(await d.state()).today;
  await d.command('counter',{
   mode:'join',day,id:g.member.id,rev:g.member.rev,category:'기도',name:'연습 대조 '+g.label+' 호 '+String(i+1),
   method:'현금',paid:1000*g.label,amount:3000,nonce:nonce()
  },code)
 };
 await batch(groups.flatMap(g=>g.seats.map((d,i)=>receive(d,g,i))));
 for(const g of groups){
  // Another desk attempts to enter the exact same payment without reviewing it.
  await receive(g.seats[1],g,0,409);
  await batch(g.seats.map(async d=>{
   const s=await d.state(),calls=s.rows.filter(r=>r.kind==='request');
   assert.equal(s.rows.filter(r=>r.kind==='ledger').length,per);assert.equal(calls.length,per);
   assert(calls.every(r=>r.name.startsWith('연습 대조 '+g.label+' 호 ')));
   assert.equal(balance(s),per*1000*g.label)
  }));
  console.log('PASS group',g.label,'only its own payments are visible at every desk. Duplicate held. Total',per*1000*g.label)
 }
}

// A confirmed export may arrive only after new counter payments are on file.
async function delayedSource(start){
 const port=await getPort(),peers=[],passes=4;
 const primary=await start(port,1,fresh('provisional',1)),route=primary.api;
 const day=(await primary.state()).today;
 peers.push(primary);await serve(primary);
 for(let i=2;i<=count;i+=4){
  const group=await batch(Array.from({length:Math.min(count-i+1,4)},(_,k)=>start(port,i+k,fresh('provisional',i+k))));
  await batch(group.map((d,k)=>connect(primary,d,i+k)));
  peers.push(...group)
 }
 const provisional=new Map();
 async function transact(d,i){
  const suffix=String(i).padStart(4,'0'),name='임시보살'+suffix,phone='010-0000-'+suffix;
  const item=await d.save({kind:'member',name,phone});
  const row=(await d.state()).rows.find(r=>r.id===item.id);
  const prompt={mode:'join',day,id:row.id,rev:row.rev,name:'접수연습',
   category:'기도',method:'현금',amount:20000,paid:3000,nonce:nonce()};
  await d.command('counter',prompt);assert((await d.command('counter',prompt)).repeated);
  provisional.set(suffix,{id:row.id,number:row.code,name,phone})
 }
 for(let turn=0;turn<passes;turn++)await batch(peers.map((d,i)=>transact(d,turn*count+i+1)));
 const people=passes*count;assert.equal(provisional.size,people);
 const base=await primary.state(),initial=base.rows.filter(r=>r.kind!=='member');
 assert.equal(initial.length,people*2);
 console.log('PASS empty Haeju book,',count,'desks and',people,'provisional members, payments and replay checks');

 // Invented fixture values only. The importer reads these statements as data.
 const sql=[...provisional.entries()].map(([end,x])=>
  "INSERT INTO sindo1(mcode,daeju,juso) VALUES ('A"+end+"','"+x.name+"','원주소"+end+"');\n"+
  "INSERT INTO sindo2(mcode,rcode,irum,famiry,handphone,birum) VALUES "+
  "('A"+end+"','01','"+x.name+"','대주','"+x.phone.replaceAll('-','')+"','본인'),('A"+end+"','02','가족"+end+"','자녀','','');\n"+
  "INSERT INTO suib(mcode,num,irum,nalja,keum,suji) VALUES ('A"+end+"',"+Number(end)+",'"+x.name+"','20261103',13000,1);"
 ).join('\n');
 const packed=gzipSync(Buffer.from(sql));
 const preview=()=>route('bridge/file',upload(packed,'사본.sql.gz'));
 let p=await preview(),rounds=0,linked=0;
 assert.equal(p.linkable,people);assert.equal(p.held,people);
 while(p.linkable>0&&rounds<Math.ceil(people/75)){
  const keys=p.issues.filter(x=>x.linkable).map(x=>x.key);
  assert.equal(keys.length,Math.min(people-linked,75));
  const plan=await route('bridge/match',{ticket:p.ticket,keys});
  assert.equal(plan.matches.length,keys.length);
  await route('bridge/apply',{ticket:plan.ticket,recheck:true},409);
  await route('bridge/apply',{ticket:plan.ticket,recheck:true,confirmMatches:true});
  linked+=keys.length;rounds++;
  p=await preview();
  assert.equal(p.linkable,people-linked);assert.equal(p.held,people-linked);
  console.log('Confirmed',keys.length,'reviewed links in batch',rounds,'remaining',p.held)
 }
 assert.equal(linked,people);assert.equal(p.same,people*3);assert.equal(p.added+p.updated+p.held+p.skipped,0);
 const snap=await primary.state();
 await route('bridge/apply',{ticket:p.ticket});
 assert.equal((await primary.state()).version,snap.version);
 for(const row of initial)assert.deepEqual(snap.rows.find(r=>r.id===row.id),row);
 for(const [end,item] of provisional){
  const m=snap.rows.find(r=>r.id===item.id);assert.equal(m.name,item.name);assert.equal(m.code,item.number);
  assert.equal(m.external,'sindo:A'+end+'/01');
  const kin=snap.rows.find(r=>r.name==='가족'+end);assert.equal(kin.link,item.id);
  const history=snap.rows.filter(r=>r.kind==='history'&&r.link===item.id);
  assert.equal(history.length,1);assert.equal(history[0].amount,13000)
 }
 assert.equal(balance(snap),people*3000);
 for(const d of peers){
  const s=await d.state();
  assert.equal(balance(s),balance(snap));assert.equal(s.rows.filter(r=>r.kind==='member').length,people*2)
 }
 const password=nonce(),bytes=await route('backup',{password},200,true);
 const check=await start(port,2,fresh('delayed-restore',2));
 await check.api('restore',upload(bytes,'인계.kdb',{password,confirm:'yes'}));
 assert.deepEqual((await check.state()).rows,snap.rows);
 console.log('PASS delayed source, IDs, payments, household links, repeat preview and restored records. Cash',people*3000,'history',people*13000)
}

await exercise(replacement);
await exercise(separateBooks);
await exercise(delayedSource);
