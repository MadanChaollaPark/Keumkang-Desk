import {withMaria} from './maria-fixture.mjs';
import {deskTest,temp,upload} from './fixture.mjs';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const folder=temp('tls-dump-');
let snapshot,backup;
await withMaria(async({query,client,seed,pin,dump})=>{
 seed(folder);
 assert.equal(query("SELECT @@have_ssl"),'YES');
 const before=query("SELECT * FROM sindo2 ORDER BY rcode;");
 const pinned={...client,pin:pin.toLowerCase().match(/../g).join(':')};
 await deskTest(async({api,state})=>{
  const bad={...client,pin:'F'.repeat(64)};
  const untrusted=await api('bridge/check',client);
  assert.equal(untrusted.ready,false);assert.match(untrusted.message,/인증서.*발급 경로/);
  assert.match((await api('bridge/check',bad)).message,/지문이 일치하지/);
  await api('bridge/preview',client,503);
  const reject=await api('bridge/preview',bad,503);
  assert(!JSON.stringify(reject).includes(client.password));
  await api('bridge/preview',{...pinned,localPlain:true},400);
  assert.equal((await state()).rows.length,0);
  const check=await api('bridge/check',pinned);
  assert.equal(check.ready,true,check.message);
  const ready=await api('bridge/check',{installed:true,pin});
  assert(ready.ready&&ready.consistent);
  assert(!JSON.stringify(ready).includes(client.password));assert(!JSON.stringify(ready).includes(pin));
  const live=await api('bridge/preview',pinned);assert(live.live&&live.consistent);assert.equal(live.total,6);
  assert.equal(live.coverage.tables.length,15);
  assert(live.coverage.tables.some(t=>t.table==='sindo1'&&t.state==='read'));
  assert(!JSON.stringify(live).includes(client.password));
  await api('bridge/apply',{ticket:live.ticket,remember:true});
  assert.equal((await state()).rows.length,6);
  snapshot=await state();
  const encrypted=fs.readFileSync(path.join(folder,'source.dpapi'));
  assert(!encrypted.includes(client.password));assert(!encrypted.includes(pin));
  await api('bridge/preview',bad,503);
  assert.deepEqual((await state()).rows,snapshot.rows);
  console.log('PASS real loopback TLS, correct and incorrect SHA-256 pin, verified source readiness, SELECT-only reader and protected settings');
  for(const complete of [false,true]){
   backup=dump(complete);
   assert(backup.includes('CREATE TABLE'));assert(backup.includes('EXCLUDED-DATA'));
   const p=await api('bridge/file',upload(complete?gzipSync(backup):backup,complete?'backup_2026.sql.gz':'backup_2026.sql'));
   assert.equal(p.total,live.total);
   assert.equal(p.same,live.total);assert.equal(p.held,0);
   assert(!/EXCLUDED-DATA|UNSELECTED-FIELD/.test(JSON.stringify(p)));
   assert.deepEqual((await state()).rows,snapshot.rows);
   await api('bridge/cancel',{ticket:p.ticket});
  }
  assert.equal(query("SELECT * FROM sindo2 ORDER BY rcode;"),before);
  console.log('PASS real mariadb-dump, positional and named INSERT, GZip and matching live records without duplicate registrations');
 },{folder});
 await deskTest(async({api})=>{const p=await api('bridge/refresh',{});assert.equal(p.same,6)},{folder});
},{tls:true});
await deskTest(async({api,state,save})=>{
 await api('bridge/refresh',{},503);
 assert((await state()).sourceAttention);
 assert.deepEqual((await state()).rows,snapshot.rows);
 await save({kind:'member',name:'연결 중단 후 접수'});
 const p=await api('bridge/file',upload(backup,'backup_2026.sql'));
 assert.equal(p.same,6);assert.equal(p.held,0);
 await api('bridge/apply',{ticket:p.ticket});
 assert.equal((await state()).rows.length,7);
 assert((await state()).rows.some(r=>r.name==='연결 중단 후 접수'));
 assert.equal((await api('bridge/status')).info.mode,'file');assert(!(await state()).sourceAttention);
 console.log('PASS after server shutdown, previous data and new local work retained through SQL fallback');
},{folder});
