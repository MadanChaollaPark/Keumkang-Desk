// Twenty separate application processes. A random loopback port is used only by headless tests.
// Example: set EXE to a published Haeju.exe, then node Tests/cluster.mjs 45 90
import {temp,launchDesk,nonce,upload} from './fixture.mjs';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import {inflateRawSync} from 'node:zlib';
const start=Date.now(),duration=Number(process.argv[2]||0),cadence=Number(process.argv[3]||90);
assert(duration>=0&&cadence>=1&&cadence<=1800);
const deadline=start+60000*duration;
async function localPort(){
 const s=createServer();await new Promise((ok,fail)=>{s.once('error',fail);s.listen(0,'127.0.0.1',ok)});
 const port=s.address().port;
 await new Promise(ok=>s.close(ok));assert(port>=49152&&port<=65535);return port
}
function extract(data){
 const zip=Buffer.from(data),all=new Map();let offset=0;
 while(zip.readUInt32LE(offset)===0x04034b50){
  const method=zip.readUInt16LE(offset+8),size=zip.readUInt32LE(offset+18),n=zip.readUInt16LE(offset+26),other=zip.readUInt16LE(offset+28);
  assert(!(zip.readUInt16LE(offset+6)&8));const name=zip.toString('utf8',offset+30,offset+30+n);
  const body=offset+30+n+other;const block=zip.subarray(body,body+size);
  if(name.endsWith('.kdesk'))all.set(name,(method===8?inflateRawSync(block):block).toString('utf8'));
  offset=body+size;
 }
 return all
}
const root=temp('cluster-'),port=await localPort(),lan=true,active=new Set(),clients=[],members=[];
const run=async id=>{
 const folder=path.join(root,'seat-'+id);fs.mkdirSync(folder,{recursive:true});
 const d=await launchDesk({folder,port,lan});active.add(d);return d
};
const stop=async d=>{await d.stop();active.delete(d)};
const day='2026-12-14';let host,cycles=0,paid=0,restarts=0,interruptions=0,worst=0;
const log=state=>console.log(JSON.stringify({state,at:new Date().toISOString(),cycles,paid,restarts,interruptions,worst}));
try{
 host=await run(1);
 const link=async(body,code=200,zip=false)=>host.api('network',body,code,zip);
 const membership=async()=>(await host.api('status')).network;
 await link({op:'start',address:'127.0.0.1'});
 assert.equal((await membership()).port,port);
 const data="INSERT INTO sindo1(mcode,daeju) VALUES('1','금강연습');";
 const preview=await host.api('bridge/file',upload(data,'demo.sql'));
 await host.api('bridge/apply',{ticket:preview.ticket});
 await link({op:'batch',name:'잘못된초대',start:2,count:55},400);
 const batch=extract(await link({op:'batch',name:'연습창구',start:2,count:19,minutes:60},200,true));
 assert.equal(batch.size,19);assert.equal((await membership()).waiting,19);
 assert.equal(new Set([...batch.values()].map(x=>JSON.parse(x).secret)).size,19);
 for(let i=2;i<=20;i++){
  const d=await run(i);clients.push(d);
  const file=batch.get('Haeju-'+String(i).padStart(2,'0')+'.kdesk');
  assert.match(preview.code,/^FILE-/);
  // An unlinked file fingerprint cannot verify a database on another desk.
  assert.equal(JSON.parse(file).sourceCode,undefined);
  await d.api('network',{op:'connect',data:file});
  assert.equal((await d.state()).rows[0].name,'금강연습');
 }
 assert.equal((await membership()).peers.length,19);assert.equal((await membership()).waiting,0);
 const all=()=>[host,...clients];
 const people=await Promise.all(all().map((d,i)=>d.save({kind:'member',name:'연습창구'+(i+1)})));
 assert.equal(new Set(people.map(x=>x.code)).size,20);members.push(...people.map(x=>x.id));
 await host.save({kind:'memo',name:'비공개',link:members[0],day,note:'연습 상담'});
 for(const client of clients){assert(!(await client.state()).rows.some(r=>r.kind==='memo'))}
 const last=await host.save({kind:'request',name:'중복 결제 검사',link:members[0],day,amount:1200});
 const settle=()=>({kind:'ledger',flow:'in',name:'마지막 입금',requestId:last.id,day,amount:1200});
 const observed={requestRev:(await host.state()).rows.find(r=>r.id===last.id).rev,expectedDue:1200};
 const attempts=await Promise.allSettled(all().map(d=>d.save(settle(),observed)));
 assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);
 assert(attempts.filter(x=>x.status==='rejected').every(x=>x.reason.message.includes('409')));paid=1200;
 const check=async()=>{
  const source=await host.state();
  const expected=source.rows.filter(x=>x.kind!=='memo');
  assert.equal(expected.filter(r=>r.kind==='ledger').reduce((a,r)=>a+r.amount,0),paid);
  assert.equal(new Set(expected.map(x=>x.code)).size,expected.length);
  const ids=expected.map(x=>x.id).sort();
  for(let offset=0;offset<clients.length;offset+=4){
   await Promise.all(clients.slice(offset,offset+4).map(async d=>{
    const remote=await d.state();assert.equal(remote.version,source.version);
    assert.deepEqual(remote.rows.map(x=>x.id).sort(),ids)
   }))
  }
 };
 log('20 processes enrolled; concurrent last-payment race passed');
 do{
  const next=Date.now()+cadence*1000;
  const before=await host.state(),from=before.version;
  const now=Date.now(),jobs=all().map((d,i)=>{
   const args={nonce:nonce(),paid:100*(i+1),day};
   const row={kind:'request',day,link:members[i],amount:3000,name:'연습 접수 '+cycles};
   if((i+cycles)%2===0){
    const member=before.rows.find(x=>x.id===members[i]);
    const payload={...args,id:member.id,rev:member.rev,mode:'join',day:before.today,name:row.name,category:'기도',amount:row.amount,method:'현금'};
    return d.command('counter',payload).then(async r=>{assert((await d.command('counter',payload)).repeated);return r})
   }
   return d.save(row,args).then(async r=>{assert((await d.save(row,args)).repeated);return r})
  });
  const results=await Promise.all(jobs);
  worst=Math.max(worst,Date.now()-now);assert.equal(new Set(results.map(r=>r.code)).size,20);
  paid+=21000;cycles++;
  const current=await host.state();assert.equal(current.version,from+40);
  await Promise.all(clients.map(async d=>{
   const state=await d.api('state?instance='+current.instance+'&since='+from);
   assert.equal(state.version,current.version);assert.equal(state.rows.length,40);
   assert.equal(state.rows.filter(x=>x.kind==='ledger').reduce((a,r)=>a+r.amount,0),21000)
  }));
  if(cycles===1||cycles%10===0){
   await check();
   if(restarts%2===0){await host.interrupt();active.delete(host);interruptions++}
   else await stop(host);
   await clients[0].api('state',undefined,503);
   host=await run(1);restarts++;assert.equal((await membership()).peers.length,19);
   await check()
  }
  log('ok');
  if(duration===0)break;
  await delay(Math.max(0,Math.min(deadline,next)-Date.now()))
 }while(Date.now()<deadline);
 await check();
 const peer=(await membership()).peers[0];assert(peer.seen);
 await link({op:'revoke',id:peer.id});await clients[0].api('state',undefined,403);
 await clients[0].api('network',{op:'disconnect'});
 const invite=await link({op:'invite',name:'읽기전용',viewOnly:true});
 await clients[0].api('network',{op:'connect',data:invite.ticket});
 await clients[0].state();
 assert.equal((await clients[0].api('status')).network.viewOnly,true);
 await clients[0].save({kind:'member',name:'저장 거절'},{},403);
 const unused=await link({op:'invite',name:'미사용 초대'});assert(unused.ticket);
 await link({op:'withdraw'});assert.equal((await membership()).waiting,0);
 log('PASS revocation, read-only enforcement, unused invite withdrawal and final consistency');
}finally{
 await Promise.allSettled([...active].map(stop));
 assert.equal(active.size,0);log('closed')
}
