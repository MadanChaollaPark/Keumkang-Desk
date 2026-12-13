// Disposable MariaDB, actual Haeju processes, certificate-pinned loopback.
import {withMaria} from './maria-fixture.mjs';
import {temp,launchDesk} from './fixture.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const count=Number(process.argv[2]||4);
assert(Number.isInteger(count)&&count>=3&&count<=20);
const other=process.argv[3]||process.env.HAEJU_ALT_DESK||process.env.EXE;
async function batch(tasks){
 const finished=await Promise.allSettled(tasks);
 for(const item of finished)if(item.status==='rejected')throw item.reason;
 return finished.map(item=>item.value)
}
await withMaria(async({seed,client,query})=>{
 const folder=temp('office-live-');seed(folder);
 const file=path.join(folder,'fixture.ini');fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('[local]','[DB]'));
 const host=await launchDesk({folder,lan:true}),all=[host],seats=[];
 try{
  await host.api('network',{op:'start',address:'127.0.0.1'});
  const enroll=async(i,role={})=>{
   const d=await launchDesk({lan:true,exe:i%2===0?other:process.env.EXE});all.push(d);
   const name='조회 연습 '+i;
   const {ticket}=await host.api('network',{op:'invite',name,...role});
   await d.api('network',{op:'connect',data:ticket});await d.state();
   const peer=(await host.api('status')).network.peers.find(p=>p.name===name);assert(peer);
   const get=(mode,values={},status=200)=>d.api('live-desk',{mode,...values},status);
   return {d,get,peer}
  };
  for(let first=2;first<=count;first+=4){
   const ids=Array.from({length:Math.min(4,count-first+1)},(_,i)=>first+i);
   seats.push(...await batch(ids.map(i=>enroll(i))));
  }
  const offer=(await host.api('bridge/check',{installed:true})).offer;
  const {live}=await host.api('bridge/live-open',{ticket:offer.ticket,confirmRisk:true});
  const allow=(desks,confirm=true,status=200)=>host.api('bridge/live-share',{id:live.id,desks,confirm},status);
  const ids=seats.map(s=>s.peer.id);
  for(const s of seats)assert(!(await s.get('status')).live);
  await allow(ids,false,409);await allow([...ids,'no'],true,409);assert(!(await seats[0].get('status')).live);
  await seats[0].d.api('bridge/live-open',{ticket:offer.ticket,confirmRisk:true},403);
  await seats[0].d.api('bridge/live-share',{id:live.id,desks:ids,confirm:true},403);
  await seats[0].d.api('bridge/live-preview',{id:live.id},403);
  assert.equal((await allow(ids)).live.desks.length,count-1);
  const ends=await batch(seats.map(async s=>{
   const {live:reader}=await s.get('status');assert(reader.legacy&&reader.id!==live.id&&!reader.desks);
   const find=(mode,data={},status=200)=>s.get(mode,{id:reader.id,...data},status);
   const result=await find('name',{term:'연습구름'});
   const hit=result.groups[0].rows[0];assert.equal(hit.handphone,'0101');
   for(const key of [client.user,client.password,client.database,client.server,live.id,'연습동 1','010-0000-0101'])assert(!JSON.stringify([reader,result]).includes(key));
   return {...s,reader,find,pick:hit.pick}
  }));
  assert.equal(new Set(ends.map(x=>x.reader.id)).size,count-1);
  await ends[0].find('family',{pick:ends[1].pick},409);
  await ends[0].get('family',{id:ends[1].reader.id,pick:ends[1].pick},409);
  const readAll=async price=>batch(ends.map(async s=>{
   const card=await s.find('family',{pick:s.pick});
   assert.equal(card.groups.find(g=>g.table==='haengsa').rows[0].misu,price);
   assert.equal((await s.d.state()).rows.length,0);assert(!fs.existsSync(path.join(s.d.folder,'source.dpapi')));
  }));
  await readAll('4000');
  query("UPDATE haengsa SET misu=2200 WHERE mcode='001'");
  await readAll('2200');
  assert.equal((await host.state()).rows.length,0);
  assert.equal(query("SELECT misu FROM haengsa WHERE mcode='001'"),'2200');
  console.log('PASS',count,'process office, every paired desk saw the changed source balance without local imports or DB logins. Cross-desk selections and admin endpoints refused');
  await allow(ids.slice(1));
  assert(!(await ends[0].get('status')).live);
  await ends[0].find('family',{pick:ends[0].pick},409);
  await ends[1].find('family',{pick:ends[1].pick});
  await allow(ids);
  const again=(await ends[0].get('status')).live;assert(again.id!==ends[0].reader.id);
  await ends[0].get('family',{id:again.id,pick:ends[0].pick},409);
  await host.api('network',{op:'revoke',id:ids[0]});await ends[0].get('status',{},403);
  for(const [i,role] of [{counterOnly:true},{counterOnly:true,maskContacts:true},{viewOnly:true}].entries()){
   const denied=await enroll(30+i,role);
   await allow([denied.peer.id],true,409);
   await denied.get('status',{},403);
   await denied.get('name',{id:ends[1].reader.id,term:'연습'},403)
  }
  await host.api('network',{op:'stop'});
  await host.api('network',{op:'start',address:'127.0.0.1'});
  assert(!(await ends[1].get('status')).live);
  await allow(ids.slice(1));
  await host.api('screen',{op:'end'});
  assert(!(await ends[1].get('status')).live);
  await ends[1].find('name',{term:'연습'},409);
  console.log('PASS per-desk withdrawal, no stale grants, constrained roles, network restart and main-screen logout');
 }finally{await batch(all.map(d=>d.stop()))}
},{disableTls:true});
