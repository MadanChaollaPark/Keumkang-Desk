import {deskTest,nonce,upload,temp} from './fixture.mjs';
import assert from 'node:assert/strict';
const folder=temp('form-retry-'),password=nonce();
let form,receipt,request,command,archive,total;
async function retry(d){
 const same=await d.api('save',{row:{...form.row},nonce:form.nonce,op:'save'});
 assert(same.repeated&&same.id===receipt.id);
 await d.api('save',{...form,row:{...form.row,amount:33100}},409);
 await d.api('save',{...form,op:'void'},409);
 await d.api('work',{...command,nonce:form.nonce},409);
 await d.api('save',{...form,nonce:command.nonce},409);
 await d.api('work',{...command,paid:11001},409);
 const proof=await d.api('work',command);
 assert(proof.repeated&&proof.id===request.id);
 assert.equal(same.code,receipt.code);
 assert.equal(proof.code,request.code);
 assert.equal((await d.state()).version,total);
 assert.equal((await d.command('lookupCounter',{nonce:command.nonce})).received,11000)
}
await deskTest(async d=>{
 const day=(await d.state()).today;
 form={op:'save',nonce:nonce(),row:{kind:'ledger',flow:'in',name:'가상 시주',day,amount:33000}};
 receipt=await d.api('save',form);
 const id=(await d.save({kind:'member',name:'가상 신도'})).id;
 command={op:'counter',nonce:nonce(),id,rev:(await d.state()).rows.find(x=>x.id===id).rev,mode:'join',day,amount:20000,paid:11000,method:'현금',name:'가상 기도',category:'기도'};
 request=await d.api('work',command);total=(await d.state()).version;
 await retry(d);
 archive=await d.api('backup',{password},200,true);
 console.log('PASS changed payments, cancelled requests and cross-route key collisions refused while identical retries return the original number')
},{folder});
await deskTest(retry,{folder});
await deskTest(async d=>{
 await d.api('restore',upload(archive,'test.kdb',{password,confirm:'yes'}));
 await retry(d);
 const proof=await d.command('lookupCounter',{nonce:command.nonce});
 const money=(await d.state()).rows.find(r=>r.id===proof.paymentId);
 await d.save(money,{op:'void',reason:'연습 취소'});
 const replay=await d.api('work',command);assert(replay.voided&&replay.repeated);
});
await deskTest(async d=>{
 const jobs=Array.from({length:20},(_,index)=>({...form,row:{...form.row,amount:30000+index}}));
 const results=await Promise.allSettled(jobs.map(job=>d.api('save',job)));
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
 assert(results.filter(x=>x.status==='rejected').every(x=>x.reason.message.includes('got 409')));
 const state=await d.state();assert.equal(state.rows.length,1);
 const key=jobs[results.findIndex(x=>x.status==='fulfilled')];
 assert.equal(state.rows[0].amount,key.row.amount);
 assert((await d.api('save',key)).repeated)
});
console.log('PASS exact retry evidence survives restart and encrypted restore. 20 simultaneous different amounts with one request key produced exactly one acknowledgement and one ledger entry.');
