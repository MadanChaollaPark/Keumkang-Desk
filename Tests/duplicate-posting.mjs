import {deskTest,nonce} from './fixture.mjs';
import assert from 'node:assert/strict';
const options={lan:true};
await deskTest(async primary=>{
 const day=(await primary.state()).today;
 const m=await primary.save({kind:'member',name:'연습 보시자'});
 const get=async id=>(await primary.state()).rows.find(r=>r.id===id);
 const person=await get(m.id);
 await primary.api('network',{op:'start',address:'127.0.0.1'});
 const {ticket}=await primary.api('network',{op:'invite',name:'다른 PC'});
 await deskTest(async other=>{
  await other.api('network',{op:'connect',data:ticket});await other.state();
  for(const kind of ['request','ledger']){
   const gift=kind==='ledger',name=gift?'연습 시주':'연습 기도';
   const intent={kind,name:' '+name.normalize('NFD')+' ',day,link:m.id,amount:30000,flow:gift?'in':undefined};
   const cmd={mode:gift?'gift':'join',name,day,id:m.id,rev:person.rev,amount:30000,method:'현금',paid:gift?0:8000,category:gift?'시주':'기도'};
   const standard={day,paid:cmd.paid,method:'현금'};
   const race=async prior=>{
    const jobs=Array.from({length:20},(_,i)=>{
     const client=i%2?primary:other,key=nonce();
     return i%4<2?()=>client.command('counter',{...cmd,nonce:key,picks:prior.map(({id,rev})=>({id,rev}))})
      :()=>client.save(intent,{...standard,nonce:key,similarRev:prior.at(-1)?.rev})
    });
    const all=await Promise.allSettled(jobs.map(job=>job()));
    assert.equal(all.filter(x=>x.status==='fulfilled').length,1,JSON.stringify(all.map(x=>x.reason?.message)));
    assert(all.filter(x=>x.status==='rejected').every(x=>/got 409/.test(x.reason.message)));
    const win=all.findIndex(x=>x.status==='fulfilled');
    assert((await jobs[win]()).repeated);
    return get(all[win].value.id)
   };
   const one=await race([]);assert.equal(one.name,name);
   await primary.save(intent,{...standard,allowDuplicate:true},409);
   await other.command('counter',{...cmd,picks:[null]},409);
   const two=await race([one]);assert.notEqual(one.id,two.id);
   await primary.save(intent,{...standard,similarRev:one.rev},409);
   const held=await primary.state();
   assert.equal(held.rows.filter(x=>x.kind===kind&&x.name===name).length,2);
   if(!gift){
    const firstReceipt=held.rows.find(x=>x.requestId===one.id);
    assert.equal(firstReceipt.amount,8000);
    await other.save({kind:'ledger',flow:'in',day,link:m.id,amount:8000,name}, {},409);
    await other.command('counter',{...cmd,mode:'gift',category:'시주',paid:0,amount:8000},409)
   }
  }
  const expense={kind:'ledger',flow:'out',day,amount:1000,name:'같은 지출'};
  const result=await primary.save(expense);
  await other.save(expense,{},409);
  const key=nonce(),same={nonce:key,similarRev:(await get(result.id)).rev};
  await other.save(expense,same);assert((await primary.save(expense,same)).repeated);
  await primary.save(expense,{nonce:key},409);
  const {rows}=await primary.state();
  assert.equal(rows.filter(x=>x.kind==='ledger'&&x.flow==='in').reduce((s,x)=>s+x.amount,0),76000);
  assert.equal(rows.filter(x=>x.kind==='ledger'&&x.flow==='out').length,2)
 },options)
},options);
console.log('PASS four simultaneous 20-way races on new registrations and donations across both forms. Only a freshly reviewed repeat can post, even for a direct entry matching an earlier deposit.');
