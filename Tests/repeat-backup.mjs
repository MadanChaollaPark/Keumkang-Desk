import {temp,deskTest,nonce,upload} from './fixture.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
const folder=temp('repeat-'),dir=path.join(folder,'backup-destination'),pwd=nonce()+'한글',options={folder,lan:true};
let first,latest,start;
const files=()=>fs.readdirSync(dir).filter(name=>name.endsWith('.kdb'));
const read=name=>fs.readFileSync(path.join(dir,name));
const cmd={password:pwd,every:5,confirmRepeat:true};
const inspect=(report)=>{
 assert(!JSON.stringify(report).includes(pwd));assert(!JSON.stringify(report).includes(dir))
};
await deskTest(async host=>{
 const {save,api,state}=host;
 const repeat=async ()=>(await api('status')).repeat;
 const store=(body=cmd,code=200)=>api('backup-local',body,code);
 assert(!(await repeat()));
 await save({kind:'office',name:'복사본 검증'});
 await store({...cmd,confirmRepeat:false},400);await store({...cmd,every:-5},400);await store({...cmd,every:20},400);
 assert((await store()).cancelled);assert(!(await repeat()));
 fs.mkdirSync(dir);
 const initial=await store();
 start=initial.repeat;assert(start.active&&start.current);assert.equal(start.minutes,5);
 inspect(initial);assert.equal(files().length,1);
 first=read(initial.receipt.file);
 const update=(op='now',id=start.id,code=200)=>api('backup-repeat',{id,op},code);
 await store(cmd,409);await update('now',nonce(),409);await update('wrong',start.id,400);
 assert((await update()).repeat.current);assert.equal(files().length,1);
 await api('network',{op:'start',address:'127.0.0.1'});
 const {ticket}=await api('network',{op:'invite',name:'접수 전용'});
 await deskTest(async client=>{
  await client.api('network',{op:'connect',data:ticket});const s=await client.state();
  assert(!(await client.api('status')).repeat);
  await client.api('backup-repeat',{id:start.id,op:'stop'},403);
  await client.api('backup-local',cmd,403);
  await client.save({kind:'ledger',day:s.today,amount:33000,flow:'in',name:'복사본 결제'})
 },{lan:true});
 assert(!(await repeat()).current);
 const now=await update();inspect(now);assert(now.repeat.current);
 assert.equal(files().length,2);assert.deepEqual(read(initial.receipt.file),first);
 const after=(await api('backup-local')).receipt;latest=read(after.file);
 assert.equal(createHash('sha256').update(latest).digest('hex').toUpperCase(),after.fingerprint);
 assert(!latest.includes(pwd)&&!latest.includes('복사본 결제'));
 const extra=await store({password:nonce()});
 assert.equal(extra.repeat.id,start.id);assert.equal(files().length,3);
 await save({kind:'member',name:'새 등록'});
 const marker=path.join(dir,after.file);
 // Damage only this temporary fixture. Never direct a test outside it.
 const corrupt=Buffer.from(latest);corrupt[corrupt.length-1]^=0x10;fs.writeFileSync(marker,corrupt);
 const failure=await update();assert(failure.repeat.warning&&!failure.repeat.active);
 assert.equal(files().length,3);assert.deepEqual(read(initial.receipt.file),first);
 assert.equal((await state()).rows.length,3);
 const second=await store({...cmd,every:15});assert(second.repeat.active);
 await update('stop',start.id,409);
 assert(!(await update('stop',second.repeat.id)).repeat);
 assert(!(await repeat()));
 const next=await store({...cmd,every:60});
 fs.renameSync(dir,dir+'-disconnected');fs.mkdirSync(dir);
 await save({kind:'member',name:'교체 확인'});
 assert((await update('now',next.repeat.id)).repeat.warning);
 assert.deepEqual(fs.readdirSync(dir),[]);
 const res=await store({...cmd,every:30});assert(res.repeat.active&&res.repeat.minutes===30);
 console.log('PASS repeat opt-in, password protection, same-revision skip, one-off coexistence, failed checksum, replacement drive, client restrictions and stale stop')
},options);
for(const file of fs.readdirSync(folder,{withFileTypes:true}).filter(f=>f.isFile())){
 const bytes=fs.readFileSync(path.join(folder,file.name));
 assert(!bytes.includes(pwd)&&!bytes.includes(Buffer.from(pwd,'utf16le')))
}
await deskTest(async d=>{
 assert(!(await d.api('status')).repeat);
 assert.equal((await d.state()).rows.length,4);
 await d.api('backup-repeat',{id:start.id,op:'now'},409);
 await d.api('network',{op:'stop'});
 await d.api('backup-local',cmd);
 await deskTest(async host=>{
  await host.api('network',{op:'start',address:'127.0.0.1'});
  const invitation=await host.api('network',{op:'invite',name:'임시 창구'});
  await d.api('network',{op:'connect',data:invitation.ticket});
  assert(!(await d.api('status')).repeat);await d.api('network',{op:'disconnect'});
  const check=(await d.api('status')).repeat;
  assert(check.warning&&!check.active)
 },{lan:true})
},options);
for(const [copy,size] of [[first,1],[latest,2]])await deskTest(async d=>{
 const h=await d.api('restore',upload(copy,'check.kdb',{password:pwd}));
 await d.api('restore',upload(copy,'check.kdb',{password:pwd,confirm:'yes',fingerprint:h.fingerprint}));
 assert.equal((await d.state()).rows.length,size);assert(!(await d.api('status')).repeat)
});
await deskTest(d=>d.api('backup-repeat',{op:'now'},403),{demo:true});
console.log('PASS prior and latest versions restorable separately, no destination on restart or transfer, role change stops the job and practice cannot start one');
