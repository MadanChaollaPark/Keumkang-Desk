import {deskTest,launchDesk,nonce} from './fixture.mjs';
import assert from 'node:assert/strict';
await deskTest(async host=>{
 const before=await host.state(),day=before.today;
 const report=()=>host.api('handover',{day});
 assert.equal((await report()).desks.length,1);
 await host.api('handover',{day:'2999-12-01'},400);
 await host.api('handover',{day:'2026-02-30'},400);
 await host.api('handover',{},400);
 const headers={Authorization:'Bearer '+host.url.hash.slice(1),'Content-Type':'application/json','X-Desk-Instance':nonce()};
 assert.equal((await fetch(host.url.origin+'/api/handover',{headers,method:'POST',body:JSON.stringify({day})})).status,409);
 await host.api('network',{op:'start',address:'127.0.0.1'});
 const clients=[];
 try{
  for(const [i,role] of [{},{counterOnly:true,maskContacts:true},{viewOnly:true}].entries()){
   const c=await launchDesk({lan:true,port:(await host.api('status')).network.port});clients.push(c);
   const {ticket}=await host.api('network',{op:'invite',name:'계수 '+(i+1),...role});
   await c.api('network',{op:'connect',data:ticket});await c.state();await c.api('handover',{day},403);
  }
  const [first,second]=clients;
  const base={day,kind:'ledger',name:'비공개 항목',note:'연습 비고',method:'현금',flow:'in'};
  const key=nonce();await second.api('counter-watch',{op:'begin',nonce:key});
  await Promise.all([
   first.save({...base,amount:10000}),first.save({...base,amount:930,flow:'out'}),
   second.command('counter',{nonce:key,day,mode:'gift',guest:'시주인 연습',category:'시주',name:'두번째',method:'현금',amount:5000}),
   host.save({...base,amount:500,method:'카드'}),host.save({...base,amount:600,method:'기타'}),
   host.save({...base,amount:900,method:'계좌이체',flow:'out'}),host.save({...base,amount:95000,day:'2020-09-02'})
  ]);
  const out=await report();
  assert.equal(out.desks.length,3);assert.equal(out.totals.count,6);
  assert.equal(out.totals.income,'16100');assert.equal(out.totals.expense,'1830');
  assert.equal(out.totals.cashIn,'15000');assert.equal(out.totals.cashOut,'930');
  assert.equal(out.desks.find(d=>d.name==='주 PC').other,1);
  assert.equal(out.desks.find(d=>d.name==='계수 1').totals.cashOut,'930');
  assert(out.desks.find(d=>d.name==='계수 2').pending);
  for(const v of ['비공개','연습 비고','시주인','두번째',key,before.instance,'127.0.0.1'])assert(!JSON.stringify(out).includes(v));
  await second.api('counter-watch',{op:'confirmed',nonce:key});await second.state();
  const earlier=await host.api('handover',{day:'2020-09-02'});
  assert.equal(earlier.totals.income,'95000');assert.equal(earlier.desks.length,1);
  const old=(await host.state()).rows.find(x=>x.amount===10000);
  await host.save(old,{op:'void',reason:'취소 검증'});await first.save({...base,amount:10000});
  const state=await host.state(),again=await report();
  assert.equal(again.voids,1);assert.deepEqual(again.totals,out.totals);
  assert(!again.desks.some(d=>d.pending));assert(again.last>out.last);assert.deepEqual(await host.state(),state);
  const paperRef=day.replaceAll('-','')+'-20-003';
  await host.command('counter',{day,mode:'gift',guest:'종이 연습인',name:'종이 테스트',category:'시주',method:'현금',amount:6700,paperRef});
  const entered=await report(),slip=entered.desks.find(d=>d.paper);
  assert.equal(entered.desks.length,4);assert.equal(slip.name,'종이 · 20번');assert.equal(slip.totals.cashIn,'6700');
  assert.equal(entered.desks.find(d=>d.name==='주 PC').totals.cashIn,'0');
  assert.equal(entered.totals.cashIn,'21700');assert(!JSON.stringify(entered).includes(paperRef));
  console.log('PASS paper amount separated from the transcribing primary');
  console.log('PASS primary only, pending masked counter, excluded read-only desk, privacy, methods, prior dates, no mutations and equal-value replacement changes the revision');
 }finally{for(const c of clients)await c.stop()}
},{lan:true});
