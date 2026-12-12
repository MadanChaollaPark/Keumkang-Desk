import {deskTest,launchDesk,nonce} from './fixture.mjs';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import {createServer} from 'node:net';
const socket=createServer();await new Promise(ok=>socket.listen(0,'127.0.0.1',ok));
const port=socket.address().port;await new Promise(ok=>socket.close(ok));assert(port>=49152);
await deskTest(async d=>{
 const check=()=>d.api('office-check',{});
 const empty=await check();
 assert.equal(empty.local.state,'none');assert(!empty.office&&!empty.portable.checkedCopy);
 assert(empty.integrity&&empty.available>0&&empty.bytes>0&&!empty.source);
 const name='가상 사찰명';
 await d.save({kind:'office',name});
 await d.save({kind:'member',name:'비공개 성명',phone:'010-0000-8765'});
 const marker=nonce();
 await d.api('counter-watch',{op:'begin',nonce:marker});
 const file=(await d.api('recovery',{op:'manual'})).name;
 fs.mkdirSync(path.join(d.folder,'backup-destination'));
 await d.api('backup-local',{password:nonce()});
 const report=await check();assert.equal(report.rows,2);
 assert(report.office&&report.pending&&report.local.current&&report.portable.current);
 for(const value of [name,'비공개','010-0000-8765',marker,d.folder])assert(!JSON.stringify(report).includes(value));
 await d.api('counter-watch',{op:'dismiss',nonce:marker,reviewed:true});
 await d.save({kind:'ledger',name:'연습',flow:'in',day:empty.today,amount:777777});
 const prior=await d.state();
 const older=await check();
 assert.equal(older.recentPayment,empty.today);assert(!older.pending&&!older.local.current&&!older.portable.current);
 fs.truncateSync(path.join(d.folder,'safety',file),80);
 assert.equal((await check()).local.state,'error');
 assert.deepEqual(await d.state(),prior);
 await d.api('network',{op:'start',address:'127.0.0.1'});
 const client=await launchDesk({lan:true,port});
 try{
  await client.api('network',{op:'connect',data:(await d.api('network',{op:'invite',name:'연습 창구'})).ticket});await client.state();
  await client.api('office-check',{},403);
  assert((await check()).integrity)
 }finally{await client.stop()}
},{lan:true,port});
await deskTest(d=>d.api('office-check',{},403),{demo:true});
console.log('PASS pre-opening integrity, date, space, pending saves and matching/stale backup versions. Damaged checkpoint reported. Local primary only, no automatic source access or record changes.');
