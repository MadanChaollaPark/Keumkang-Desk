// Modify only stopped synthetic databases. These are well-formed SQLite
// updates that quick_check cannot distinguish from a genuine operation.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {deskTest,launchDesk,nonce,temp,upload} from './fixture.mjs';
const primary=temp('accounting-'),replica=temp('copied-'),password=nonce();
const sql="INSERT INTO sindo1 (mcode,daeju,juso) VALUES ('101','회계 시험','시험 주소');";
let snapshot,backup;
await deskTest(async({api,save,state,command})=>{
 const sync=async str=>{
  const plan=await api('bridge/file',upload(str,'backup.sql'));
  return api('bridge/apply',{ticket:plan.ticket})
 };
 await sync(sql);await sync(sql.replace('시험 주소','새 시험 주소'));await sync(sql.replace('시험 주소','새 시험 주소'));
 const person=(await state()).rows.find(r=>r.kind==='member');
 const day=(await state()).today;
 const add=await save({kind:'member',name:'예시 이름',phone:'010-0000-1111'});
 const current=(await state()).rows.find(x=>x.id===add.id);
 await save({...current,name:'수정 이름'});
 await command('counter',{mode:'gift',name:'보시',category:'시주',id:person.id,rev:person.rev,day,method:'현금',amount:99000});
 await save({kind:'request',day,link:person.id,name:'정정 시험',amount:120000},{paid:54000,day});
 const csv='신도번호,이름,휴대전화\nTF-001,등록연습,010-0000-0001';
 const inspect=await api('import',upload(csv,'test.csv'));
 await api('import',upload(csv,'test.csv',{confirm:'yes',fingerprint:inspect.fingerprint,version:inspect.version}));
 snapshot=await state();
 await api('recovery',{op:'manual'});
 backup=await api('backup',{password},200,true);
 assert((await api('office-check',{})).integrity)
},{folder:primary});
await deskTest(async d=>assert.deepEqual(await d.state(),snapshot),{folder:primary});
const alter=(folder,statement)=>{
 const copy=temp('changed-copy-');
 fs.cpSync(folder,copy,{recursive:true});
 const sqlite=new DatabaseSync(path.join(copy,'desk.sqlite3'));
 try{
  sqlite.exec(statement);
  assert(sqlite.prepare('select changes() as n').get().n>0||statement.startsWith('DROP'));
  assert.equal(sqlite.prepare('pragma quick_check').get().quick_check,'ok')
 }finally{sqlite.close()}
 return copy
};
const refused=async (src,statement)=>{
 const folder=alter(src,statement);
 let desk;
 try{desk=await launchDesk({folder})}catch{}
 if(desk){await desk.stop();assert.fail('accepted an inconsistent copy for '+statement)}
 assert(fs.readdirSync(folder).some(name=>name.endsWith('.txt.error')))
};
for(const instruction of [
 "UPDATE item SET body=json_set(body,'$.amount',120100) WHERE json_extract(body,'$.kind')='request'",
 "UPDATE item SET body=json_set(body,'$.name','다른 이름') WHERE json_extract(body,'$.name')='수정 이름'",
 "UPDATE audit SET data=json_set(data,'$.who','다른 창구') WHERE rev=1",
 "UPDATE audit SET data=json_set(data,'$.before',NULL) WHERE rev=2",
 "UPDATE processed SET fingerprint=hex(randomblob(32))",
 "DELETE FROM processed WHERE nonce NOT IN (SELECT nonce FROM counter_proof)",
 "DELETE FROM counter_proof",
 "DELETE FROM imports",
 "UPDATE bridge SET body=json_set(body,'$.scope','people')",
 "DELETE FROM bridge",
 "UPDATE meta SET format=4",
 "UPDATE book_check SET value=randomblob(32)",
 "DELETE FROM book_check",
 "DROP TABLE book_check"
])await refused(primary,instruction);
await deskTest(async d=>{
 const preview=await d.api('restore',upload(backup,'test.kdb',{password}));
 await d.api('restore',upload(backup,'test.kdb',{password,fingerprint:preview.fingerprint,confirm:'yes'}));
 assert((await d.api('office-check',{})).integrity);
 await d.save({kind:'ledger',name:'복원 후 변경',day:snapshot.today,flow:'out',amount:1000});
 await d.api('backup',{password},200,true)
},{folder:replica});
await refused(replica,'UPDATE restored_counter SET tag=hex(randomblob(32))');
await deskTest(async d=>assert.equal((await d.state()).version,snapshot.version+1),{folder:replica});
const previous=alter(primary,'DROP TABLE book_check; UPDATE meta SET format=4');
await deskTest(async d=>{
 assert.deepEqual(await d.state(),snapshot);
 const copies=await d.api('copies');assert.equal(copies.filter(f=>f.name.includes('-upgrade-')).length,1)
},{folder:previous});
await deskTest(async d=>assert.deepEqual(await d.state(),snapshot),{folder:previous});
await deskTest(async d=>assert.deepEqual(await d.state(),snapshot),{folder:primary});
console.log('PASS 15 silent changes rejected despite intact SQLite pages. Live and restored book checks, pre-upgrade checkpoint, normal updates and repeat opens passed.');
