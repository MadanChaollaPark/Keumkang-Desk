import {launchDesk,deskTest,temp,upload} from './fixture.mjs';
import {setTimeout as delay} from 'node:timers/promises';
import {createServer} from 'node:net';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const listener=createServer();await new Promise(ok=>listener.listen(0,'127.0.0.1',ok));
const port=listener.address().port;await new Promise(ok=>listener.close(ok));assert(port>=49152);
const folder=temp('recovery-'),opts={lan:true,port,folder},password='Recovery-practice';
let bytes;
await deskTest(async({api,save,state})=>{
 assert.equal((await api('status')).copies.enabled,false);
 await api('recovery',{op:'manual'},400);
 await save({kind:'office',name:'연습 사찰'});
 const entry=await save({kind:'ledger',name:'시험',day:'2024-11-14',flow:'in',amount:8740,method:'현금'});
 const cm=await api('recovery',{op:'manual'});assert.match(cm.name,/-manual-/);
 bytes=await api('copies',{name:cm.name,password},200,true);
 const csv='신도번호,이름,휴대전화\nTF-001,등록연습,010-0000-0001';
 const incoming=await api('import',upload(csv,'test.csv'));
 await api('import',upload(csv,'test.csv',{fingerprint:incoming.fingerprint,confirm:'yes',version:incoming.version}));
 assert((await api('copies')).some(c=>c.name.includes('-import-')));
 await api('recovery',{op:'enable'});assert((await api('status')).copies.enabled);
 await api('network',{op:'start',address:'127.0.0.1'});
 const live=await state(),preview=await api('restore',upload(bytes,'check.kdb',{password}));
 assert.equal(preview.empty,false);assert.equal(preview.name,'연습 사찰');assert.equal(preview.total,2);
 assert.equal(preview.finance.income,'8740');assert.equal(preview.last,'2024-11-14');
 assert.equal(preview.fingerprint,createHash('sha256').update(bytes).digest('hex').toUpperCase());
 assert((await api('status')).network.hosting);
 await api('restore',upload(bytes,'check.kdb',{password,confirm:'yes'}),400);
 assert.deepEqual(live,await state());
 const pair=await api('network',{op:'invite',name:'일반 접수'}),client=await launchDesk({lan:true,port});
 try{
  await client.api('network',{op:'connect',data:pair.ticket});await client.state();
  await client.api('recovery',{op:'manual'},403);
  await client.api('books',undefined,403);
  await client.api('books',{op:'new',name:'연습'},403);
  await client.api('copies',undefined,403);
 }finally{await client.stop();await api('network',{op:'stop'})}
 console.log('PASS validated manual and pre-import copies, backup proof during sharing, matching SHA256, unchanged active rows and admin-only access');
 let today;
 for(let i=0;i<55;i++){
  today=(await api('copies')).find(f=>f.name.includes('-day-'));if(today)break;await delay(350)
 }
 assert(today);assert((await api('status')).copies.today);
 await api('recovery',{op:'disable'});assert(!(await api('status')).copies.enabled);
 const raw=fs.readFileSync(path.join(folder,'safety',today.name));
 assert(!raw.includes('연습 사찰'));assert.equal(raw.subarray(0,8).toString(),'HAEJUCP1');
 console.log('PASS opt-in daily protection ran under the main profile and export survived disabling');
},opts);
await deskTest(async({api})=>{
 assert.equal((await api('copies')).length,3);
 assert(!(await api('status')).copies.enabled)
},opts);
await deskTest(async({api,state})=>{
 await api('restore',upload(bytes,'a.kdb',{password,confirm:'yes',fingerprint:'wrong'}),409);
 assert.equal((await state()).rows.length,0);
 const proof=await api('restore',upload(bytes,'a.kdb',{password}));
 await api('restore',upload(bytes,'a.kdb',{password,fingerprint:proof.fingerprint,confirm:'yes'}));
 assert.equal((await state()).rows.length,2);
 assert.equal((await state()).rows.find(r=>r.kind==='ledger').amount,8740);
 console.log('PASS changed file rejected and original manually verified copy restored into an isolated blank desk')
});
