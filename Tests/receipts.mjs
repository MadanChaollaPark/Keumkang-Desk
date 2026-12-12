import assert from 'node:assert/strict';
import {deskTest,launchDesk,upload,nonce} from './fixture.mjs';
let copy,issued;const password='practice-only-009';
await deskTest(async({api,state,save,command})=>{
 const item=async id=>(await state()).rows.find(r=>r.id===id);
 const prior='2024-02-10',ledger={kind:'ledger',flow:'in',day:prior,amount:1000,name:'연습 기부',method:'현금'};
 const org=await item((await save({kind:'office',name:'가상 사찰',address:'연습동'})).id);
 const donor=await item((await save({kind:'member',name:'모의 납부자'})).id);
 const records=[];
 for(const props of [{link:donor.id},{link:donor.id},{link:donor.id,flow:'out'},{},{link:donor.id,day:'9999-01-01'}]){
  records.push(await item((await save({...ledger,...props},records.length===1?{similarRev:records[0].rev}:{})).id))
 }
 const picks=(...idx)=>idx.map(i=>({id:records[i].id,rev:records[i].rev}));
 const params={category:'기부금',id:donor.id,rev:donor.rev,originRev:org.rev,picks:picks(0,1),amount:2000};
 await command('issueReceipt',{...params,originRev:0},409);
 for(const vals of [picks(0,0),picks(0,2),picks(0,3),picks(0,4)])await command('issueReceipt',{...params,picks:vals},400);
 await command('issueReceipt',{...params,amount:1},400);
 const race=await Promise.allSettled([command('issueReceipt',params),command('issueReceipt',params)]);
 assert.equal(race.filter(x=>x.status==='fulfilled').length,1);
 assert.match(race.find(x=>x.status==='rejected').reason.message,/409/);
 const first=await item(race.find(x=>x.status==='fulfilled').value.id);
 assert.equal(first.amount,2000);assert.equal(first.name,donor.name);assert.equal(first.printCount,0);
 assert.equal(first.code,'G000001');assert.equal(first.issuer,'가상 사찰 · 연습동');
 const job={id:first.id,rev:first.rev,nonce:nonce()};
 await command('printReceipt',job);assert((await command('printReceipt',job)).repeated);
 const after=await item(first.id);assert.equal(after.printCount,1);
 await command('cancelReceipt',{id:first.id,rev:first.rev,reason:'재발급'},409);
 await save(records[1],{op:'void',reason:'정정'},409);
 await save(first,{op:'void',reason:'취소'},403);
 await command('cancelReceipt',{id:first.id,rev:after.rev,reason:'내용 정정'});
 assert.equal((await item(first.id)).state,'cancelled');
 await save(records[1],{op:'void',reason:'정정'});
 const second=await command('issueReceipt',{...params,picks:picks(0),amount:1000});
 issued=await item(second.id);assert.equal(issued.code,'G000002');
 await command('issueReceipt',{...params,picks:picks(3),amount:1000,name:'손님'});
 await save({...org,name:'바꾸기 연습'});assert.equal((await item(second.id)).issuer,first.issuer);
 assert.equal((await state()).rows.filter(x=>x.kind==='ledger'&&!x.deleted).length,4);
 console.log('PASS unique per posting, one donor per document, no expenses or future gifts, captured issuer, tracked print attempts, immutable numbering and correction order');
 await api('network',{op:'start',address:'127.0.0.1'});
 const target=await api('network',{op:'invite',name:'수납 창구'});
 const client=await launchDesk({lan:true});
 try{
  await client.api('network',{op:'connect',data:target.ticket});const remote=await client.state();
  assert(!remote.rows.some(r=>r.kind==='receipt'));
  await client.command('issueReceipt',params,403);
  await client.command('printReceipt',{id:issued.id,rev:issued.rev},403);
  await client.command('cancelReceipt',{id:issued.id,rev:issued.rev,reason:'권한 확인'},403);
 }finally{await client.stop();await api('network',{op:'stop'})}
 copy=await api('backup',{password},200,true)
},{lan:true});
await deskTest(async({api,state,save})=>{
 await api('restore',upload(copy,'receipts.kdb',{password,confirm:'yes'}));
 const rows=(await state()).rows;
 assert.equal(rows.filter(x=>x.kind==='receipt').length,3);
 await save(rows.find(x=>x.id===issued.receiptLines[0]),{op:'void',reason:'확인'},409);
 console.log('PASS primary-only registry and restore of current and cancelled documents after voiding a transaction');
});
