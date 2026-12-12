// Allow a real five-minute period. No simulated clock or accelerated API.
import assert from 'node:assert/strict';
import {deskTest,nonce,upload} from './fixture.mjs';
import {setTimeout as wait} from 'node:timers/promises';
import fs from 'node:fs';
let bytes;
const password=nonce();
await deskTest(async host=>{
 const dir=host.folder+'/backup-destination';fs.mkdirSync(dir);
 await host.save({kind:'office',name:'주기 검증'});
 const {repeat}=await host.api('backup-local',{password,every:5,confirmRepeat:true});
 assert(repeat.active&&repeat.current);
 const start=Date.now();
 await host.api('network',{op:'start',address:'127.0.0.1'});
 const ticket=(await host.api('network',{op:'invite',name:'검증창구'})).ticket;
 await deskTest(async client=>{
  await client.api('network',{op:'connect',data:ticket});
  const {today}=await client.state();
  await client.save({kind:'ledger',flow:'in',amount:43000,day:today,name:'확인 수입',method:'현금'});
  assert(!(await host.api('status')).repeat.current);
  console.log('Started real 5-minute repeat with a remote posting, waiting until '+repeat.next+' KST');
  // No status or click can trigger the backup. Observe only the destination.
  while(fs.readdirSync(dir).filter(f=>f.endsWith('.kdb')).length===1&&Date.now()-start<380000)await wait(2500);
  const elapsed=(Date.now()-start)/1000;
  assert(elapsed>=292&&elapsed<380);
  assert.equal(fs.readdirSync(dir).filter(f=>f.endsWith('.kdb')).length,2);
  const next=(await host.api('status')).repeat;
  assert(next.current&&next.active&&next.checked!==repeat.checked&&next.next!==repeat.next);
  const proof=await host.api('backup-local');
  assert(proof.checkedCopy&&proof.current);
  bytes=fs.readFileSync(dir+'/'+proof.receipt.file);
  assert(!(await host.api('backup-repeat',{id:repeat.id,op:'stop'})).repeat);
  assert.equal((await client.state()).rows.length,2);
  console.log('PASS real timer, primary sharing stayed active, verified encrypted file after '+elapsed+'s')
 },{lan:true})
},{lan:true});
await deskTest(async d=>{
 const preview=await d.api('restore',upload(bytes,'timed.kdb',{password}));
 await d.api('restore',upload(bytes,'timed.kdb',{password,fingerprint:preview.fingerprint,confirm:'yes'}));
 assert.equal((await d.state()).rows.find(r=>r.kind==='ledger').amount,43000);
 assert(!(await d.api('status')).repeat);
 console.log('PASS scheduled export restored in another profile without carrying the destination or schedule')
})
