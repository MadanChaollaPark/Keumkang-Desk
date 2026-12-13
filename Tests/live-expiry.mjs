// Real wall-clock test. Two local test processes, one temporary database.
// Neither another desk's activity nor status polling counts as primary input.
import {withMaria} from './maria-fixture.mjs';
import {deskTest} from './fixture.mjs';
import {setTimeout as wait} from 'node:timers/promises';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

await withMaria(async({seed})=>{
 await deskTest(async main=>await deskTest(async desk=>{
  seed(main.folder);const file=path.join(main.folder,'fixture.ini');
  fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('[local]','[DB]'));
  await main.api('network',{op:'start',address:'127.0.0.1'});
  const invite=await main.api('network',{op:'invite',name:'만료 시험 창구'});
  await desk.api('network',{op:'connect',data:invite.ticket});await desk.state();
  const offer=async()=>(await main.api('bridge/check',{installed:true})).offer.ticket;
  const start=await main.api('bridge/live-open',{ticket:await offer(),confirmRisk:true});
  const peer=(await main.api('status')).network.peers[0];
  await main.api('bridge/live-share',{id:start.live.id,desks:[peer.id],confirm:true});
  const reader=async()=>(await desk.api('live-desk',{mode:'status'})).live;
  const {id}=await reader();
  const card=await desk.api('live-desk',{id,mode:'name',term:'연습구름'});
  const pick=card.groups[0].rows[0].pick;
  const stale=await offer();
  const begin=Date.now();
  const until=async seconds=>wait(Math.max(0,begin+seconds*1000-Date.now()));
  const check=async()=>assert.equal((await reader()).id,id);
  console.log('Real-time grant checks started',new Date(begin).toISOString());
  for(let i=1;i<=6;i++){await until(30*i);await check()}
  await until(185);
  await main.api('bridge/live-open',{ticket:stale,confirmRisk:true},409);
  await desk.api('live-desk',{id,mode:'family',pick});
  await main.api('screen',{op:'set',minutes:5});
  const lastActivity=Date.now();
  console.log('PASS unused offer expired. Independent primary idle countdown started at',new Date(lastActivity).toISOString());
  for(let i=7;i<=10;i++){await until(i*30);await check()}
  await until(306);
  await desk.api('live-desk',{id,mode:'family',pick},409);
  const fresh=await desk.api('live-desk',{id,mode:'number',term:'001'});
  assert.equal(fresh.groups[0].rows[0].mcode,'001');
  console.log('PASS five-minute stale household choice refused. A new search remains available');
  for(let i=11;i<=15;i++){
   await until(i*30);await check();
   const current=await desk.api('live-desk',{id,mode:'name',term:'연습구름'});assert(current.groups[0].rows.length);
   await main.api('status')
  }
  await wait(Math.max(0,lastActivity+305000-Date.now()));
  assert(!(await reader()));
  await desk.api('live-desk',{id,mode:'number',term:'001'},409);
  await main.api('status',undefined,401);
  assert.equal((await desk.state()).rows.length,0);
  console.log('PASS primary timeout ends all lookups while paired desks are active. No Haeju or source postings');
 },{lan:true,exe:process.env.HAEJU_ALT_DESK||process.env.EXE}),{lan:true})
},{disableTls:true});
