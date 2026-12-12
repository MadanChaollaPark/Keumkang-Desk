import assert from 'node:assert/strict';
import {deskTest,nonce} from './fixture.mjs';
await deskTest(async h=>{
 const day=(await h.state()).today;
 const get=async id=>(await h.state()).rows.find(r=>r.id===id);
 const save=async r=>get((await h.save(r)).id);
 const ev=await save({kind:'event',name:'일괄 접수 연습',day,amount:50000,numberFrom:1,numberTo:500});
 const head=await save({kind:'member',name:'대표'});
 const child=await save({kind:'member',name:'가족',link:head.id,relation:'가족'});
 const other=await save({kind:'member',name:'그 외'});
 const one=await save({kind:'spirit',name:'영가1',link:head.id});
 const two=await save({kind:'spirit',name:'영가2',link:head.id});
 const person=r=>({id:r.id,rev:r.rev});
 const base={...person(ev),day,amount:50000,paid:10000,method:'현금',paymentDay:day};
 const events=async()=> (await h.state()).rows.filter(r=>r.eventId===ev.id);
 const each={...base,mode:'each',picks:[head,child].map(person)};
 const race=async payload=>{
  const jobs=Array.from({length:20},()=>({...payload,nonce:nonce()}));
  const result=await Promise.allSettled(jobs.map(cmd=>h.command('enroll',cmd)));
  assert.equal(result.filter(r=>r.status==='fulfilled').length,1,'exactly one whole batch should have been committed');
  assert(result.filter(r=>r.status==='rejected').every(r=>r.reason.message.includes('got 409')));
  const winner=jobs[result.findIndex(r=>r.status==='fulfilled')];
  assert((await h.command('enroll',winner)).repeated)
 };
 await race(each);
 const first=await events();assert.equal(first.length,2);
 const before=await h.state();
 const subset={...each,picks:[other,head].map(person)};
 await h.command('enroll',subset,409);assert.deepEqual(await h.state(),before);
 const match=first.find(r=>r.link===head.id);
 await h.command('enroll',{...subset,enrollReview:[match.rev+100]},409);
 const checked={...subset,enrollReview:[match.rev]};
 await race(checked);await h.command('enroll',checked,409);
 assert.equal((await events()).length,4);
 const family={...each,mode:'family',link:head.id};
 await race(family);
 await h.command('enroll',{...family,link:child.id,picks:[...each.picks].reverse()},409);
 const spirits={...each,mode:'spirits',picks:[one,two].map(person)};
 await race(spirits);
 const rows=await events();assert.equal(rows.length,7);assert.equal(new Set(rows.map(r=>r.place)).size,7);
 const ledger=(await h.state()).rows.filter(r=>r.kind==='ledger');
 assert.equal(ledger.length,7);assert.equal(ledger.reduce((a,r)=>a+r.amount,0),70000);
 console.log('PASS 4 races of 20 overlapping paid event batches, explicit second registration, stale review, mixed old/new rows, family order and two memorials')
})
