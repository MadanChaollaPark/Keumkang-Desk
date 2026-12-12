// An interrupted counter submission must still have its original evidence on a restored primary.
import {deskTest,nonce,upload,temp} from './fixture.mjs';
import assert from 'node:assert/strict';
const password=nonce(),folder=temp('receipt-restore-');
const memberKey=nonce(),key=nonce(),pay=nonce(),gift=nonce(),pending=nonce(),cancel=nonce();
const input={op:'save',nonce:memberKey,row:{kind:'member',name:'연습 신도 원본'}};
let before,member,entry,proof,copy,manual,second,first;
await deskTest(async({api,state,command})=>{
 const saved=await api('save',input);
 const s=await state();member=s.rows.find(r=>r.id===saved.id);first=s.instance;
 const base={day:s.today,id:member.id,rev:member.rev,method:'현금'};
 entry={...base,mode:'join',name:'동참기도',category:'기도',amount:50000,paid:19000,nonce:key};
 await command('counter',entry);
 proof=await command('lookupCounter',{nonce:key});assert.equal(proof.received,19000);
 const request=(await state()).rows.find(x=>x.id===proof.id);
 await command('counter',{...base,nonce:pay,mode:'pay',requestId:request.id,requestRev:request.rev,due:31000,amount:31000});
 await command('counter',{...base,nonce:gift,mode:'gift',category:'시주',name:'보시',amount:7000});
 await command('counter',{...entry,nonce:pending,name:'분납 확인',paid:0});
 const money=(await state()).rows.find(x=>x.amount===7000);
 await api('save',{op:'void',row:money,reason:'연습 취소',nonce:cancel});
 await api('counter-watch',{op:'begin',nonce:key});
 before=await state();
 copy=await api('backup',{password},200,true);
 const checkpoint=await api('recovery',{op:'manual'});
 manual=await api('copies',{name:checkpoint.name,password},200,true);
});
const confirm=async d=>{
 const {api,command,state}=d;
 const current=await state();assert.notEqual(current.instance,first);
 assert.deepEqual(current.rows,before.rows);
 assert.equal((await api('status')).counterWatch,undefined,'local marker must stay on its original workstation');
 assert.deepEqual(await command('lookupCounter',{nonce:key}),proof,'preserve exact registration and original payment proof after restore');
 const cancelled=await command('lookupCounter',{nonce:gift});assert(cancelled.cancelled);assert.equal(cancelled.received,7000);
 const final=await command('lookupCounter',{nonce:pay});assert.equal(final.received,31000);assert.equal(final.paymentId,final.id);
 const zero=await command('lookupCounter',{nonce:pending});assert.equal(zero.received,0);assert(!zero.paymentId);
 assert.equal((await command('lookupCounter',{nonce:nonce()})).found,false);
 assert.equal((await command('counter',entry)).repeated,true);
 assert.equal((await api('save',input)).repeated,true);
 assert.equal((await state()).version,before.version);
 assert.deepEqual((await state()).rows,before.rows)
};
const restore=async(d,b)=>{
 const proof=await d.api('restore',upload(b,'handover.kdb',{password}));
 await d.api('restore',upload(b,'handover.kdb',{password,fingerprint:proof.fingerprint,confirm:'yes'}));
 await confirm(d);return proof
};
await deskTest(async d=>{
 const info=await restore(d,copy);
 assert.equal(info.counterProofs,4);assert.equal(info.protectedRequests,6);
 second=await d.api('backup',{password},200,true)
},{folder});
await deskTest(confirm,{folder});
await deskTest(d=>restore(d,manual));
await deskTest(d=>restore(d,second));
console.log('PASS retry prevention and exact proof of initial, final, unpaid and cancelled transactions through backup, checkpoint conversion, restart and a second restore.');
