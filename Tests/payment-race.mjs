// Both the general ledger editor and simple counter must stop a second desk
// from posting a partial payment against a stale balance.
import assert from 'node:assert/strict';
import {launchDesk,nonce,deskTest} from './fixture.mjs';
import {createServer} from 'node:net';

const probe=createServer();await new Promise(ok=>probe.listen(0,'127.0.0.1',ok));
const port=probe.address().port;await new Promise(ok=>probe.close(ok));assert(port>=49152);
const opts={port,lan:true};
await deskTest(async main=>{
 const day=(await main.state()).today,find=async id=>(await main.state()).rows.find(r=>r.id===id);
 const donor=await main.save({kind:'member',name:'연습 신도 1'});
 const other=await main.save({kind:'member',name:'연습 신도 2'});
 const person=await find(donor.id);
 const req=await find((await main.save({kind:'request',name:'연습기도',day,link:donor.id,amount:300000})).id);
 await main.api('network',{op:'start',address:'127.0.0.1'});
 const ticket=(await main.api('network',{op:'invite',name:'연습 02'})).ticket;
 await deskTest(async desk=>{
  await desk.api('network',{op:'connect',data:ticket});await desk.state();
  const ledger={kind:'ledger',name:req.name,day,method:'현금',amount:10000,requestId:req.id,flow:'in'};
  const check={requestRev:req.rev,expectedDue:req.amount};
  const jobs=Array.from({length:20},(_,i)=>({
   desk:i%2===0?desk:main,nonce:nonce(),simple:i%4===0
  }));
  const payment={mode:'pay',day,id:person.id,rev:person.rev,requestId:req.id,requestRev:req.rev,due:req.amount,method:'현금',amount:10000};
  const run=x=>x.simple?x.desk.command('counter',{...payment,nonce:x.nonce}):x.desk.save(ledger,{...check,nonce:x.nonce});
  const results=await Promise.allSettled(jobs.map(run));
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1,'stop partial duplicates below the total due');
  assert(results.filter(x=>x.status==='rejected').every(x=>x.reason.message.includes('got 409')));
  const original=jobs[results.findIndex(x=>x.status==='fulfilled')];assert((await run(original)).repeated);
  let s=await main.state();assert.equal(s.rows.filter(x=>x.kind==='ledger').length,1);
  await main.save(ledger,{},409);
  await main.save(ledger,{...check,expectedDue:290000,requestRev:undefined},409);
  await main.save(ledger,{...check,expectedDue:290000,requestRev:req.rev-1},409);
  await main.save({...req,link:other.id},{},409);
  await desk.save({...req,guest:'다른 신청자',link:null},{},409);
  assert.equal((await main.state()).version,s.version);
  await desk.save({...req,note:'기도 내용 수정'});
  await main.save(ledger,{...check,expectedDue:290000},409);
  const latest=await find(req.id);assert.equal(latest.note,'기도 내용 수정');
  const updated={requestRev:latest.rev,expectedDue:290000};
  await main.save(ledger,updated);
  await main.save({...ledger,amount:1000},updated,409);
  const now=await main.state();
  assert.equal(now.rows.filter(r=>r.kind==='ledger').reduce((t,r)=>t+r.amount,0),20000);
  assert(now.rows.filter(r=>r.kind==='ledger').every(r=>r.link===donor.id));
  console.log('PASS 20 simultaneous partial payments below the amount owed, one winner, replay, refreshed balance, payee lock and edit revision across two real processes.')
 },opts)
},opts);
await deskTest(async ({state,save,api})=>{
 const day=(await state()).today;
 const r=await save({kind:'request',day,guest:'비회원',amount:15000,name:'기도'},{paid:5000,day});
 const s=await state(),item=s.rows.find(x=>x.id===r.id),paid=s.rows.find(x=>x.kind==='ledger');
 await save({...item,guest:'옆 창구'},{},409);
 await api('save',{op:'void',row:paid,reason:'오입금 확인',nonce:nonce()});
 await save({...item,guest:'정정 신청자'});
 assert.equal((await state()).rows.find(x=>x.id===item.id).guest,'정정 신청자');
 console.log('PASS corrected recipient only after cancelling the linked payment. Unregistered guests receive the same protection.')
});
