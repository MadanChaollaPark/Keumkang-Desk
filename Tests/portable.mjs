import {temp,nonce,deskTest,upload,launchDesk} from './fixture.mjs';
import path from 'node:path';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {createServer} from 'node:net';
import assert from 'node:assert/strict';
const socket=createServer();await new Promise(ok=>socket.listen(0,'127.0.0.1',ok));
const port=socket.address().port;await new Promise(ok=>socket.close(ok));assert(port>=49152);
const folder=temp('folder-backup-'),selected=path.join(folder,'backup-destination'),password=nonce(),options={folder,lan:true,port};
let first,second,data;
await deskTest(async d=>{
 assert(!(await d.api('backup-local')).checkedCopy);
 const submit=(code=200)=>d.api('backup-local',{password,path:'ignored',filename:'ignored.kdb'},code);
 await submit(400);
 await d.save({kind:'office',name:'연습 시험 사찰'});
 assert((await submit()).cancelled);
 fs.mkdirSync(selected);
 const original=path.join(selected,'ignored.kdb');fs.writeFileSync(original,'previous archive');
 await d.api('backup-local',{password:'abc'},400);
 assert.equal(fs.readdirSync(selected).length,1);
 const result=await submit();assert(result.current&&result.logged);
 first=result.receipt;
 assert.match(first.file,/^Haeju-[0-9]{8}-[0-9]{6}-[a-f0-9]{8}\.kdb$/);
 assert(!first.otherDriveLetter);
 assert(!JSON.stringify(first).includes(folder));assert(!JSON.stringify(first).includes(password));
 data=fs.readFileSync(path.join(selected,first.file));assert.equal(data.length,first.bytes);
 assert.equal(createHash('sha256').update(data).digest('hex').toUpperCase(),first.fingerprint);
 assert(!data.includes('시험 사찰'));assert(!data.includes(password));
 const web=await d.api('backup-local');assert(web.checkedCopy&&web.today&&web.current);
 assert.deepEqual(web.receipt,first);
 await d.save({kind:'ledger',name:'시험 거래',amount:95000,flow:'in',day:(await d.state()).today});
 assert(!(await d.api('backup-local')).current);
 await d.api('network',{op:'start',address:'127.0.0.1'});
 const c=await launchDesk({lan:true,port});
 try{
  await c.api('network',{op:'connect',data:(await d.api('network',{op:'invite',name:'시험'})).ticket});
  await c.state();await c.api('backup-local',undefined,403);await c.api('backup-local',{password},403);
  await c.save({kind:'member',name:'모의 원격 신도'});
  const proof=await submit();assert(proof.current);second=proof.receipt;
  assert.equal(second.rows,3);assert.notEqual(second.file,first.file);
  assert.deepEqual(fs.readFileSync(path.join(selected,first.file)),data);
  assert.equal(fs.readFileSync(original,'utf8'),'previous archive');
  assert.equal(fs.readdirSync(selected).length,3)
 }finally{await c.stop();await d.api('network',{op:'stop'})}
},options);
await deskTest(async d=>{
 const result=await d.api('backup-local');assert(result.current);assert.deepEqual(result.receipt,second);
 const file=path.join(folder,'portable-check.dat');
 assert(!fs.readFileSync(file).includes(password));assert(!fs.readFileSync(file).includes(first.fingerprint));
 fs.writeFileSync(file,Buffer.from('test damaged proof'));
 const damaged=await d.api('backup-local');assert(!damaged.checkedCopy&&damaged.warning);
 assert.equal((await d.state()).rows.length,3)
},options);
await deskTest(async d=>{
 await d.api('restore',upload(data,first.file,{password:nonce()}),400);
 const current=fs.readFileSync(path.join(selected,second.file));
 const check=await d.api('restore',upload(current,second.file,{password}));
 assert.equal(check.fingerprint,second.fingerprint);assert.equal(check.total,3);
 await d.api('restore',upload(current,second.file,{password,confirm:'yes',fingerprint:check.fingerprint}));
 assert.equal((await d.state()).rows.length,3);
 assert(!(await d.api('backup-local')).checkedCopy)
});
await deskTest(d=>d.api('backup-local',{password},403),{demo:true});
console.log('PASS cancelled selection, password rules, read-back and SHA256, independent encrypted exports, same-drive warning, record changes, access rules, damaged receipt and recovery with a fresh profile');
