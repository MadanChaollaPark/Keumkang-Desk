import {withMaria} from './maria-fixture.mjs';
import {deskTest,upload} from './fixture.mjs';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';

// All schema and data changes are made by the private test server's fixture owner.
// Haeju itself only has the fixture reader's SELECT privilege.
await withMaria(async({query,client,pin,dump})=>{
 query(`ALTER TABLE sindo2 ADD COLUMN ox varchar(1);
 UPDATE sindo2 SET ox='.' WHERE rcode='01';
 ALTER TABLE haengsa ADD COLUMN num int AUTO_INCREMENT PRIMARY KEY;
 CREATE TABLE keumcld(no int PRIMARY KEY,nalja date,head varchar(40),memo text);
 INSERT INTO keumcld VALUES (34,'2026-12-21','연습 일정','법회');
 CREATE TABLE chuck_memo(no int PRIMARY KEY,nalja date,mcode varchar(30),memo text);
 INSERT INTO chuck_memo VALUES (74,'2026-12-15','001','현장 메모');`);
 await deskTest(async({api,state})=>{
  const read=()=>api('bridge/preview',{...client,pin});
  const file=()=>api('bridge/file',upload(gzipSync(dump(true)),'backup_연습.sql.gz'));
  const apply=p=>api('bridge/apply',{ticket:p.ticket,checkedDate:true});
  const live=await read();assert.equal(live.total,8);assert.equal(live.held,0);
  await apply(live);
  const before=(await state()).rows;
  const x=await file();assert.equal(x.same,8);assert.equal(x.held,0);
  await api('bridge/cancel',{ticket:x.ticket});
  query("UPDATE haengsa SET hcode='22',misu=3000; UPDATE keumcld SET nalja='2026-12-22'; UPDATE chuck_memo SET memo='수정';");
  const p=await file();assert.equal(p.added+p.absent+p.held,0);assert.equal(p.updated,3);
  await apply(p);
  const after=(await state()).rows;
  assert.equal(after.length,before.length);
  for(const r of before)assert.equal(after.find(x=>x.id===r.id).code,r.code);
  assert.equal(after.find(x=>x.category==='이전 행사').place,'22');
  assert.equal(after.find(x=>x.category==='이전 행사').legacyDue,3000);
  assert.equal(after.find(x=>x.category==='이전 일정').day,'2026-12-22');
  assert.match(after.find(x=>x.category==='이전 축원').note,/수정/);
  const liveAgain=await read();
  assert.equal(liveAgain.same,8);assert.equal(liveAgain.updated+liveAgain.held,0);
  console.log('PASS original IDs across live TLS, real gzipped export, changed lantern, calendar and prayer, back to live without a duplicate');
 });
},{tls:true});
