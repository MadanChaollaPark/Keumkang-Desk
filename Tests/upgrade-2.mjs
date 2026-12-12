// Pass the public Haeju 2.0 executable as the sole argument. Never touch live profiles.
import {deskTest,temp,nonce,upload} from './fixture.mjs';
import assert from 'node:assert/strict';
import path from 'node:path';
const folder=temp('v2-office-'),password=nonce(),operation=nonce(),memberKey=nonce();
assert(process.argv[2],'Supply the previously shipped Haeju 2.0 binary');
const old=path.resolve(process.argv[2]);
let source,previous,proof,newer;
await deskTest(async d=>{
 const s=await d.state();
 const member=await d.save({kind:'member',name:'구버전 연습'},{nonce:memberKey});
 const m=(await d.state()).rows.find(x=>x.id===member.id);
 await d.command('counter',{day:s.today,nonce:operation,id:m.id,rev:m.rev,mode:'join',method:'현금',amount:50000,paid:22000,category:'기도',name:'일전 기도'});
 proof=await d.command('lookupCounter',{nonce:operation});assert.equal(proof.received,22000);
 previous=await d.api('backup',{password},200,true);source=await d.state()
},{folder,exe:old});
// 2.1 adds a transient refresh flag. A book without a live source must
// open with it off. All other fields, including every record, must match.
assert(!Object.hasOwn(source,'sourceAttention'));
const upgraded={...source,sourceAttention:false};
await deskTest(async d=>{
 const check=await d.api('restore',upload(previous,'v2.kdb',{password}));
 assert.equal(check.protectedRequests,undefined);assert.equal(check.counterProofs,undefined);
 await d.api('restore',upload(previous,'v2.kdb',{password,confirm:'yes'}));
 assert.deepEqual((await d.state()).rows,source.rows);
 assert(!(await d.command('lookupCounter',{nonce:operation})).found);
 console.log('PASS 2.0 archive accepted with original totals, does not invent unavailable operation history')
});
await deskTest(async d=>{
 assert.deepEqual(await d.state(),upgraded);
 assert.deepEqual(await d.command('lookupCounter',{nonce:operation}),proof);
 newer=await d.api('backup',{password},200,true);
 const saved=await d.api('copies');
 assert.equal(saved.filter(f=>f.name.includes('-upgrade-')).length,1);
},{folder});
let opened=false;
await assert.rejects(deskTest(async()=>{opened=true},{folder,exe:old}));
assert(!opened);
await deskTest(async d=>{
 assert.deepEqual(await d.state(),upgraded);
 assert.equal((await d.api('copies')).filter(f=>f.name.includes('-upgrade-')).length,1)
},{folder});
console.log('PASS previous 2.0 program cannot reopen the upgraded book, and the verified pre-upgrade copy was retained exactly once')
await deskTest(async d=>{
 const check=await d.api('restore',upload(newer,'new.kdb',{password}));
 assert.equal(check.counterProofs,1);assert.equal(check.protectedRequests,2);
 await d.api('restore',upload(newer,'new.kdb',{password,confirm:'yes',fingerprint:check.fingerprint}));
 assert.deepEqual(await d.command('lookupCounter',{nonce:operation}),proof);
 assert.deepEqual((await d.state()).rows,source.rows);
 const prior=await d.save({kind:'member',name:'구버전 연습'},{nonce:memberKey},409);
 assert.match(prior.error,/이전 버전/);
 assert.deepEqual((await d.state()).rows,source.rows)
});
await deskTest(async d=>{
 await d.api('restore',upload(newer,'new.kdb',{password,confirm:'yes'}),400);
 assert.equal((await d.state()).rows.length,0)
},{exe:old});
console.log('PASS upgraded 2.0 book retained operation evidence through a new export. A 2.0 reader declined the newer format without modifying its book.');
