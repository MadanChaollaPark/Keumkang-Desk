import assert from 'node:assert/strict';
import {withMaria} from './maria-fixture.mjs';
import {deskTest,upload} from './fixture.mjs';
await withMaria(async({client,query,pin,dump})=>{
 query(`ALTER TABLE suib ADD COLUMN suji CHAR(1) DEFAULT '1';
 INSERT INTO suib (mcode,rcode,num,irum,nalja,keum,suji) VALUES
 ('001','01',11,'연습구름','2025-06-03',32000,'2'),('001','01',12,'연습구름',NULL,8000,'1');`);
 await deskTest(async({api,state})=>{
  const live=(scope,code=200)=>api('bridge/preview',{...client,pin,scope},code);
  const sql=(scope,code=200)=>api('bridge/file',upload(dump(false),'backup_연습.sql',{scope}),code);
  const apply=p=>api('bridge/apply',{ticket:p.ticket,checkedDate:true});
  for(const scope of ['year-18','year-0000','year-ABCD','year-4000','other'])await live(scope,400);
  await sql('year-202',400);
  const d=await live('desk');assert.equal(d.proof.ledger,0);assert.equal(d.proof.due,'4000');assert.equal(d.total,5);
  await apply(d);assert.equal((await state()).bridge.scope,'desk');
  const p=await sql('year-2026');assert.equal(p.proof.ledger,1);assert.equal(p.proof.income,'6000');
  assert.equal(p.proof.due,'4000');assert.equal(p.added,1);assert.equal(p.same,5);
  await apply(p);
  const older=await live('year-2025');assert.equal(older.proof.ledger,1);assert.equal(older.proof.expense,'32000');
  assert.equal(older.added,1);assert.equal(older.absent,0);assert.equal(older.updated,0);await apply(older);
  const check=await sql('year-2025');assert.equal(check.same,6);assert.equal(check.absent,0);
  await apply(check);assert.equal((await state()).rows.length,7);
  const none=await sql('desk');assert.equal(none.same,5);assert.equal(none.absent,0);
  await apply(none);assert.equal((await state()).rows.length,7);
  const full=await live('all');assert.equal(full.total,8);assert.equal(full.proof.investigate,1);assert.equal(full.proof.ledger,3);
  assert.equal(full.added,1);assert.equal(full.absent,0);await apply(full);
  assert.equal((await state()).rows.filter(x=>x.kind==='ledger').length,0);
  const again=await live('year-2026');assert.equal(again.absent,0);assert.equal(again.same,6);
  console.log('PASS desk scope retains event balances, TLS and actual SQL year projections agree, earlier years retained, undated posted only for full review, no Haeju income');
 });
},{tls:true});
