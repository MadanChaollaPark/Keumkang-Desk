// Delay a real fixture SELECT. Verify withdrawal while a result is in transit,
// and then drop the disposable database connection during a second request.
import {withMaria} from './maria-fixture.mjs';
import {deskTest,nonce} from './fixture.mjs';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const settings={lan:true};
await withMaria(async({seed,blockRead,query})=>{
 await deskTest(async primary=>await deskTest(async reader=>await deskTest(async cashier=>{
  seed(primary.folder);
  const file=path.join(primary.folder,'fixture.ini');
  fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('[local]','[DB]'));
  const {offer}=await primary.api('bridge/check',{installed:true});
  const {live}=await primary.api('bridge/live-open',{ticket:offer.ticket,confirmRisk:true});
  const preview=await primary.api('bridge/live-preview',{id:live.id});
  await primary.api('bridge/apply',{ticket:preview.ticket});
  await primary.api('network',{op:'start',address:'127.0.0.1'});
  const invite=async(d,name,counterOnly=false)=>{
   const {ticket}=await primary.api('network',{op:'invite',name,counterOnly,maskContacts:counterOnly});
   await d.api('network',{op:'connect',data:ticket});await d.state();
   return (await primary.api('status')).network.peers.find(r=>r.name===name).id
  };
  const peer=await invite(reader,'원본 조회 모의');
  await invite(cashier,'접수 모의',true);
  const share=async allow=>primary.api('bridge/live-share',{id:live.id,desks:allow?[peer]:[],confirm:allow});
  const active=async()=>(await reader.api('live-desk',{mode:'status'})).live?.id;
  const search=(id,status)=>reader.api('live-desk',{id,mode:'name',term:'연습구름'},status);
  const redact=result=>{
   assert(!result.groups&&!/연습구름|010-0000|127\.0\.0\.1|kg_reader|kg_test/.test(JSON.stringify(result)))
  };
  await share(true);
  const old=await active();
  assert((await search(old)).groups[0].rows.length);
  const before=await cashier.state(),member=before.rows.find(r=>r.name==='연습구름'&&r.kind==='member');
  const command={nonce:nonce(),id:member.id,rev:member.rev,mode:'join',day:before.today,category:'기도',name:'읽기 중 접수',method:'현금',amount:2300,paid:2300};
  const stall=await blockRead(true);
  let done=false;
  const late=search(old,409).finally(()=>{done=true});late.catch(()=>{});
  await stall.waiting();
  redact(await search(old,429));
  await share(false);
  assert(!await active());
  await share(true);
  const current=await active();
  assert(current&&current!==old);
  await cashier.command('counter',command);
  assert((await cashier.command('counter',command)).repeated);
  assert(!done,'Late response arrived before the withdrawal and local payment');
  redact(await late);
  assert((await search(current)).groups[0].rows.length);
  assert.equal(query('SELECT keum FROM suib'),'6000');
  console.log('PASS a delayed lookup lost access even after reapproval. Concurrent local payment and retry posted once while the read was pending');
  const wait=await blockRead();
  const abort=search(current,503);abort.catch(()=>{});
  await wait.interrupt();
  redact(await abort);
  for(const d of [primary,reader,cashier]){
   const state=await d.state();
   assert(state.sourceAttention);
   assert.equal(state.rows.filter(r=>r.kind==='ledger'&&r.amount===2300).length,1);
   assert.equal(state.rows.filter(r=>r.kind==='member').length,2)
  }
  console.log('PASS database stopped while a paired live SELECT was waiting. Three desks warned, payment retained, no partial rows or login details returned');
 },settings),{...settings,exe:process.env.HAEJU_ALT_DESK||process.env.EXE}),settings)
},{disableTls:true});
