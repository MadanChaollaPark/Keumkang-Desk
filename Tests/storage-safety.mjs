// All corruption here is deliberate and confined to synthetic, stopped copies.
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {deskTest,temp,launchDesk,nonce} from './fixture.mjs';
import assert from 'node:assert/strict';

const source=temp('intact-'),data='desk.sqlite3',profile='book.id';
let intact;
await deskTest(async d=>{
 const m=await d.save({kind:'member',name:'연습 신도'});
 await d.save({kind:'request',name:'시험 접수',amount:31000,link:m.id,day:(await d.state()).today},{paid:26000,day:(await d.state()).today});
 intact=await d.state();
 // Only one process may issue numbers, including when two path spellings are used.
 const alias=source+path.sep;
 const marker=path.join(source,'second.txt');
 const check=spawnSync(process.env.EXE,['--headless','--data',alias,'--endpoint',marker],{timeout:4500,windowsHide:true,stdio:'ignore'});
 assert(!fs.existsSync(marker),'same directory was opened twice via a trailing slash');
 assert(!check.error&&check.status===0,'second launch did not hand off cleanly');
 assert.deepEqual(await d.state(),intact)
},{folder:source});
function copy(){
 const dir=temp('fault-');
 fs.cpSync(source,dir,{recursive:true});
 return dir
}
async function blocked(dir,label){
 let attempted;
 try{attempted=await launchDesk({folder:dir})}catch{}
 if(attempted){await attempted.stop();assert.fail('opened a damaged or mismatched book: '+label)}
 const info=fs.readdirSync(dir).filter(x=>x.endsWith('.txt.error'));
 assert.equal(info.length,1,label);
 const error=fs.readFileSync(path.join(dir,info[0]),'utf8');
 assert(error.startsWith('DeskError '),label+' needs a recovery message');
 assert(!error.includes('연습 신도'))
}
async function damage(label,file,action){
 const dir=copy(),target=path.join(dir,file);action(target);
 const previous=fs.existsSync(target)?fs.readFileSync(target):null;
 await blocked(dir,label);
 if(previous===null)assert(!fs.existsSync(target),label+' was silently regenerated');
 else assert.deepEqual(fs.readFileSync(target),previous)
}
await damage('missing file',data,p=>fs.unlinkSync(p));
await damage('zero length',data,p=>fs.truncateSync(p));
await damage('broken header',data,p=>fs.writeFileSync(p,new Uint8Array(8192)));
await damage('missing name',profile,p=>fs.unlinkSync(p));
await damage('replaced file',profile,p=>fs.writeFileSync(p,nonce()));
await damage('missing mode','mode',p=>fs.unlinkSync(p));
for(const sql of [
 'ALTER TABLE processed DROP COLUMN fingerprint',"UPDATE processed SET fingerprint='incorrect'",'DROP TABLE item','DROP TABLE audit','DROP TABLE processed','DROP TABLE counter_proof',
 'DELETE FROM meta','UPDATE meta SET instance=lower(hex(randomblob(16)))','UPDATE meta SET format=120',
 'UPDATE item SET rev=rev+100','UPDATE item SET id=lower(hex(randomblob(16)))',
 "UPDATE item SET body='{}' WHERE rev=1",
 'DELETE FROM audit WHERE rev=1','DELETE FROM item WHERE rev=2',
 "UPDATE audit SET data=json_set(data,'$.code','R000099') WHERE rev=2"
]){
 const dir=copy(),file=path.join(dir,data),db=new DatabaseSync(file);
 try{db.exec(sql)}finally{db.close()}
 await blocked(dir,sql)
}
console.log('PASS one writer per book, missing or replaced profiles, files, metadata, tables, rows and inconsistent histories refused without silently initializing data');
await deskTest(async d=>{
 assert.deepEqual(await d.state(),intact);
 await d.api('network',{op:'start',address:'127.0.0.1'});
 await d.api('network',{op:'stop'})
},{folder:source,lan:true});
await damage('missing pairing file','network.dat',p=>fs.unlinkSync(p));
await damage('damaged pairing file','network.dat',p=>fs.truncateSync(p,2));
await deskTest(async d=>assert.deepEqual(await d.state(),intact),{folder:source,lan:true});
console.log('PASS unreadable pairing configuration cannot open a new local book. Untouched original reopened with all payments.');
