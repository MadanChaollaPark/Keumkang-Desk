// Supply the prior 2.1.1 executable. Only synthetic profiles on loopback.
import {withMaria} from './maria-fixture.mjs';
import {deskTest,nonce,temp,upload} from './fixture.mjs';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
assert(process.argv[2],'Pass the previously shipped 2.1.1 executable');
const previous=path.resolve(process.argv[2]);
const alternate=process.env.HAEJU_ALT_DESK||process.env.EXE;
const key=nonce();
await withMaria(async({query,pin,client,seed})=>{
 const folder=temp('live-upgrade-');seed(folder);const f=path.join(folder,'fixture.ini');
 fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace('[local]','[DB]'));
 const installed={installed:true,pin};
 let before,archive,command,result;
 await deskTest(async d=>{
  assert.equal((await d.api('status')).release,'2.1.1');
  const preview=await d.api('bridge/preview',installed);
  await d.api('bridge/apply',{ticket:preview.ticket,remember:true});
  const s=await d.state(),member=s.rows.find(r=>r.kind==='member'&&r.name==='연습구름');
  command={mode:'join',id:member.id,rev:member.rev,nonce:nonce(),category:'기도',day:s.today,name:'인계 시험',method:'현금',amount:9900,paid:5000};
  await d.command('counter',command);
  result=await d.command('lookupCounter',{nonce:command.nonce});
  before=await d.state();
  archive=await d.api('backup',{password:key},200,true);
 },{folder,exe:previous});
 const saved=fs.readFileSync(path.join(folder,'source.dpapi'));
 assert(!saved.includes(client.password));
 query("UPDATE sindo2 SET birum='최근법명' WHERE rcode='02'");
 await deskTest(async d=>{
  const status=await d.api('status');
  assert.equal(status.release,'2.2.0');assert(status.bridgeOptions.saved&&!status.bridgeOptions.live);
  assert.deepEqual((await d.state()).rows,before.rows);
  assert.deepEqual(await d.command('lookupCounter',{nonce:command.nonce}),result);
  const check=await d.api('bridge/check',installed);
  assert(check.ready&&!check.offer.legacy);
  const {live}=await d.api('bridge/live-open',{ticket:check.offer.ticket});
  const fresh=await d.api('bridge/live-find',{id:live.id,mode:'name',term:'최근법명'});
  assert.equal(fresh.groups[0].rows[0].irum,'연습하늘');
  assert.deepEqual((await d.state()).rows,before.rows);
  assert.deepEqual(fs.readFileSync(path.join(folder,'source.dpapi')),saved);
  await d.api('bridge/live-preview',{id:live.id},409);
  const changes=await d.api('bridge/refresh',{});
  assert.equal(changes.updated,1);assert.equal(changes.added,0);
  await d.api('bridge/apply',{ticket:changes.ticket,remember:true});
  assert(!(await d.api('status')).bridgeOptions.live);
  await d.api('bridge/live-find',{id:live.id,mode:'number',term:'001'},409);
  assert((await d.state()).rows.some(r=>r.dharma==='최근법명'));
  assert((await d.command('counter',command)).repeated);
  assert.equal((await d.state()).rows.filter(r=>r.kind==='ledger').length,1);
  console.log('PASS upgrade with a saved pinned reader. Lookup saw a source change before import, retained old evidence and did not overwrite the saved connection');
 },{folder});
 await deskTest(async d=>{
  const st=await d.api('status');assert(st.bridgeOptions.saved&&!st.bridgeOptions.live);
  const v=await d.api('bridge/refresh',{});
  assert.equal(v.same,6);assert.equal(v.updated+v.added,0);
  assert.deepEqual(await d.command('lookupCounter',{nonce:command.nonce}),result);
 },{folder,exe:alternate});
 await deskTest(async d=>{
  const file=extra=>upload(archive,'archive.kdb',{password:key,...extra});
  const check=await d.api('restore',file());
  await d.api('restore',file({confirm:'yes',fingerprint:check.fingerprint}));
  assert.deepEqual((await d.state()).rows,before.rows);
  assert.deepEqual(await d.command('lookupCounter',{nonce:command.nonce}),result);
  const {bridgeOptions:o}=await d.api('status');assert(!o.saved&&!o.live);
  console.log('PASS the upgraded book reopened. Prior encrypted backup restored the original payment without granting database access');
 },{exe:alternate});
},{tls:true});
