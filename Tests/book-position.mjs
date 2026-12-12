// Simulate file substitution only in generated, isolated books. A coherent
// older database can have the same book ID and pass every internal check.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import {deskTest,temp,launchDesk,nonce} from './fixture.mjs';
const source=temp('progress-'),where='book.last',database='desk.sqlite3',marker=path.join(source,where);
const position=dir=>Number(fs.readFileSync(path.join(dir,where),'utf8').split('|')[1]);
const copy=()=>{
 const dir=temp('progress-copy-');fs.cpSync(source,dir,{recursive:true});return dir
};
const denied=async dir=>{
 let desk;
 try{desk=await launchDesk({folder:dir})}catch{}
 if(desk){await desk.stop();assert.fail('Older database or missing position marker accepted')}
 assert(fs.readdirSync(dir).filter(n=>n.endsWith('.error')).length>0)
};
let first,current;
await deskTest(async d=>{
 assert.equal(position(source),0);
 await d.save({kind:'member',name:'보존신도'});first=await d.state();
 assert.equal(position(source),first.version)
},{folder:source});
const original=copy();
await deskTest(async d=>{
 const day=first.today,entry={kind:'ledger',name:'장부 복원 확인',day,amount:27100,flow:'in'};
 await d.save(entry);
 const sealed=fs.readFileSync(marker);
 fs.renameSync(marker,marker+'.held');
 try{
  const error=await d.save({...entry,amount:1},{},409);assert.match(error.error,/저장하지 않았/);
  assert.equal((await d.state()).version,first.version+1)
 }finally{fs.renameSync(marker+'.held',marker)}
 assert.deepEqual(fs.readFileSync(marker),sealed);
 const stamp=nonce();
 // A separate reader opens only this synthetic file and denies rename until
 // released. The data transaction succeeds, and a repeat can never charge twice.
 const lock=spawn('pwsh.exe',['-NoProfile','-NonInteractive','-Command',
  '$f=[IO.File]::OpenRead($env:HAEJU_TEST_POSITION);try{[Console]::WriteLine("ready");[void][Console]::ReadLine()}finally{$f.Dispose()}'],
  {windowsHide:true,env:{...process.env,HAEJU_TEST_POSITION:marker},stdio:['pipe','pipe','pipe']});
 try{
  const [msg]=await once(lock.stdout,'data');assert.equal(msg.toString().trim(),'ready');
  const extra={...entry,amount:17600};
  const ack=await d.save(extra,{nonce:stamp});
  const locked=await d.state();
  assert.match(locked.positionWarning,/저장되었습니다/);assert.equal(locked.version,first.version+2);
  assert.equal((await d.api(`state?limit=1&since=${locked.version}&instance=${locked.instance}`)).positionWarning,locked.positionWarning);
  assert.equal((await d.save(extra,{nonce:stamp})).id,ack.id);
  await d.save({...entry,amount:3},{},409);
  assert.equal((await d.state()).version,locked.version)
 }finally{
  const closed=once(lock,'close');lock.stdin.end('done\n');await closed
 }
 await d.api('office-check',{});
 assert(!(await d.state()).positionWarning);
 assert.equal(position(source),first.version+2);
 await d.save({...entry,flow:'out',amount:2000});
 current=await d.state();assert.equal(position(source),current.version);
 assert.equal(current.rows.filter(r=>r.kind==='ledger').length,3)
},{folder:source});
const back=copy();
fs.copyFileSync(path.join(original,database),path.join(back,database));
const old=new DatabaseSync(path.join(back,database),{readOnly:true});
try{assert.equal(old.prepare('pragma quick_check').get().quick_check,'ok')}finally{old.close()}
await denied(back);assert.equal(position(back),current.version);
for(const name of ['missing','short','swapped']){
 const dir=copy(),file=path.join(dir,where);
 if(name==='missing')fs.unlinkSync(file);
 else fs.writeFileSync(file,name==='short'?'001':nonce().repeat(4));
 await denied(dir)
}
const lag=copy();
fs.copyFileSync(path.join(original,where),path.join(lag,where));
await deskTest(async d=>{assert.deepEqual(await d.state(),current);assert.equal(position(lag),current.version)},{folder:lag});
const abrupt=copy();
let desk=await launchDesk({folder:abrupt}),saved;
try{
 saved=await desk.save({kind:'ledger',name:'전원 시험',day:current.today,amount:11300,flow:'in'});
 assert.equal(position(abrupt),current.version+1)
}finally{await desk.interrupt()}
await deskTest(async d=>assert((await d.state()).rows.some(x=>x.id===saved.id)),{folder:abrupt});
await deskTest(async d=>assert.deepEqual(await d.state(),current),{folder:source});
console.log('PASS coherent older file and missing marker refused. Late marker and forced stop recover. Locked marker keeps exact payment evidence, stops new postings and recovers after inspection.');
