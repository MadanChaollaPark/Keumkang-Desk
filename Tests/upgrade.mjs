import assert from 'node:assert/strict';
import {deskTest,upload,temp} from './fixture.mjs';
import path from 'node:path';
const legacy=path.resolve(process.argv[2]||'../KeumkangDesk.exe');
const folder=temp('previous-'),password='migration-practice';
let file,initial,member;
await deskTest(async({save,api,state})=>{
 member=await save({kind:'member',name:'연습용 신도',phone:'010-0000-0132'});
 await save({kind:'request',name:'이전 접수',link:member.id,day:'2026-12-11',amount:23000},{paid:4000,day:'2026-12-11'});
 file=await api('backup',{password},200,true);
 assert.equal(Buffer.from(file).subarray(0,8).toString(),'KGDESK01');
 initial=await state()
},{exe:legacy,folder});
await deskTest(async({api,state,save})=>{
 const s=await state();assert.equal(s.instance,initial.instance);assert.equal(s.version,3);
 const request=s.rows.find(x=>x.kind==='request');
 await save({kind:'ledger',name:'입금',day:'2026-12-14',amount:19000,flow:'in',requestId:request.id},{requestRev:request.rev,expectedDue:19000});
 const snaps=await api('copies');assert.equal(snaps.length,1);assert.match(snaps[0].name,/-upgrade-/);
 const data=await api('backup',{password},200,true);assert.equal(Buffer.from(data).subarray(0,8).toString(),'HAEJUK02');
 await deskTest(async d=>{
  await d.api('restore',upload(data,'archive.kdb',{password,confirm:'yes'}));
  assert.deepEqual((await d.state()).rows,(await state()).rows);
 });
},{folder});
await deskTest(async({state})=>{assert.equal((await state()).rows.length,4)},{folder});
await deskTest(async({api,state})=>{
 await api('restore',upload(file,'old.kdb',{password,confirm:'yes'}));
 const restored=await state();
 assert.equal(restored.version,3);assert.equal(restored.rows.find(x=>x.kind==='ledger').amount,4000);
 assert.equal(restored.rows.find(x=>x.kind==='member').id,member.id);
});
console.log('PASS v1 in-place upgrade, pre-write checkpoint, old backup restore, new compressed encryption and payment continuity');
