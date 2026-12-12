import {deskTest,temp,nonce} from './fixture.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const folder=temp('blocked-profile-'),op=nonce();
let source,first,second,id;
await deskTest(async d=>{
 await d.api('recover-copy',undefined,403);
 await d.save({kind:'office',name:'복구 연습 사찰'});
 const a=await d.save({kind:'member',name:'복구 연습'});
 first=(await d.api('recovery',{op:'manual'})).name;
 const member=(await d.state()).rows.find(x=>x.id===a.id);
 await d.command('counter',{day:(await d.state()).today,nonce:op,id:a.id,rev:member.rev,mode:'join',method:'현금',amount:11000,paid:10000,category:'기도',name:'가상 기도'});
 second=(await d.api('recovery',{op:'manual'})).name;
 source=await d.state();
 await d.save({kind:'member',name:'사본 이후 미확인'})
},{folder});
const file=path.join(folder,'desk.sqlite3'),bad=Buffer.alloc(1024,1);
fs.writeFileSync(file,bad);
await deskTest(async d=>{
 const s=await d.api('status');
 assert.equal(s.rescue.id,'main');id=s.book.id;assert.notEqual(id,'main');
 const choices=await d.api('recover-copy');assert.equal(choices.length,2);
 await d.api('recover-copy',{name:'../'+second},400);
 await d.api('recover-copy',{name:'desk.sqlite3'},400);
 await d.api('recover-copy',{name:second,confirm:true},409);
 const check=await d.api('recover-copy',{name:second});
 assert.equal(check.total,4);assert.equal(check.name,'복구 연습 사찰');
 assert.equal(check.counterProofs,1);
 await d.api('recover-copy',{name:first,confirm:true,fingerprint:check.fingerprint},409);
 const p=path.join(folder,'safety',second),safe=fs.readFileSync(p);
 const change=Buffer.from(safe);change[change.length-1]^=0x11;fs.writeFileSync(p,change);
 await d.api('recover-copy',{name:second},400);
 await d.api('recover-copy',{name:second,confirm:true,fingerprint:check.fingerprint},409);
 assert.equal((await d.state()).version,0);
 fs.writeFileSync(p,safe);
 await d.api('network',{op:'start',address:'127.0.0.1'});
 await d.api('recover-copy',{name:second},403);
 await d.api('network',{op:'stop'});
 await d.api('recover-copy',{name:second,confirm:true,fingerprint:check.fingerprint});
 assert.deepEqual((await d.state()).rows,source.rows);
 assert.equal((await d.api('status')).rescue,undefined);
 assert.equal((await d.command('lookupCounter',{nonce:op})).received,10000);
 await d.api('recover-copy',{name:second,confirm:true,fingerprint:check.fingerprint},409);
 assert.deepEqual(fs.readFileSync(file),bad);assert.deepEqual(fs.readFileSync(p),safe)
},{folder,lan:true,rescue:true});
await deskTest(async d=>{
 assert.deepEqual((await d.state()).rows,source.rows);
 await d.api('recover-copy',undefined,403);
 assert.deepEqual(fs.readFileSync(file),bad)
},{folder,book:id});
console.log('PASS a damaged primary stays byte-identical, the selected local checkpoint reopens in a separate book with exact evidence. Wrong source, corruption, changed preview, active sharing and repeated restore blocked.');
