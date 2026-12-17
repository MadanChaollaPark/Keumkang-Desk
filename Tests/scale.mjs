// Generate an independent Korean office without reading any real user records.
import {deskTest,temp,upload,nonce} from './fixture.mjs';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const families=Number(process.argv[2]||10000);
assert(Number.isInteger(families)&&families>0&&families<=17000);
const folder=temp('volume-'),dir=path.join(folder,'backup'),file=path.join(dir,'backup_scale.sql');
fs.mkdirSync(dir);
const handle=fs.openSync(file,'wx');const write=txt=>fs.writeSync(handle,txt);
const measures={families};
async function timed(name,fn){
 const started=performance.now();const result=await fn();
 measures[name]=Math.round(performance.now()-started);
 console.log(name,measures[name],'ms');return result
}
try{
 write('-- MySQL dump 10.13\nUSE test_dataset;\n');
 const other="INSERT INTO unselected_table VALUES ('"+'x'.repeat(1024*256)+"');\n";
 for(let i=0;i<420;i++)write(other);
 write("INSERT INTO hmaster(hnum,h_title) VALUES (1,'모의 행사');\n");
 let block='';
 for(let i=1;i<=families;i++){
  block+=`INSERT INTO sindo1(mcode,daeju,juso) VALUES ('${i}','연습대주${i}','모의 주소 ${i}');\n`;
  block+=`INSERT INTO sindo2(mcode,rcode,irum,famiry,yy,mm,dd,pm) VALUES ('${i}',1,'연습대주${i}','본인',1960,5,5,'음'),('${i}',2,'연습가족${i}','배우자',1970,2,20,'양'),('${i}',3,'연습자녀${i}','자녀',1999,12,22,'양');\n`;
  block+=`INSERT INTO youngga(mcode,rcode,num,yirum,ibil) VALUES ('${i}',1,${i},'영가${i}','20000810');\n`;
  block+=`INSERT INTO haengsa(mcode,rcode,hsjsno,hnum,hcode,irum,s_date,keum,misu) VALUES ('${i}',1,${i},1,'${i}','연습대주${i}','20260312',10000,5000);\n`;
  block+=`INSERT INTO suib(mcode,rcode,num,irum,nalja,keum,ghm) VALUES ${Array.from({length:5},(_,n)=>`('${i}',1,${i*5+n},'연습대주${i}','20261201',1000,'모의 입금')`).join(',')};\n`;
  if(i%400===0){write(block);block=''}
 }
 write(block+'-- Dump completed on 2026-12-12 12:34:56\n');
}finally{fs.closeSync(handle)}
measures.bytes=fs.statSync(file).size;
console.log('Starting',measures.bytes,'byte backup,',families*10+1,'projected rows');
const pick=async api=>{
 const [{id}]=await api('bridge/backups');
 return api('bridge/pick',{confirm:true,id,scope:'all'})
};
const password='synthetic-test-copy';
await deskTest(async({api,state,save})=>{
 const preview=await timed('preview',()=>pick(api));assert.equal(preview.total,families*10+1);
 assert.equal((await state()).rows.length,0);
 await timed('apply',()=>api('bridge/apply',{ticket:preview.ticket}));
 const data=await timed('load',state);
 assert.equal(data.rows.length,families*10+1);assert.equal(data.rows.filter(x=>x.kind==='member').length,families*3);
 const sample=data.rows.find(x=>x.external==='sindo:1/1');assert(sample);
 assert.equal(data.rows.filter(r=>r.link===sample.id).length,9);
 assert.equal(data.rows.filter(r=>r.kind==='ledger').length,0);
 const repeated=await timed('secondPreview',()=>pick(api));assert.equal(repeated.same,data.rows.length);assert.equal(repeated.updated+repeated.held+repeated.added,0);
 await api('bridge/cancel',{ticket:repeated.ticket});
 const writes=await timed('twentyConcurrent',()=>Promise.all(Array.from({length:20},(_,i)=>save({kind:'request',name:'시험창구'+i,day:'2026-12-14',link:sample.id,amount:5000},{paid:1000,day:'2026-12-14',nonce:nonce()}))));
 assert.equal(new Set(writes.map(x=>x.code)).size,20);
 const delta=await api('state?since='+data.version+'&instance='+data.instance);
 assert.equal(delta.rows.length,40);
 const frozen='state?since='+delta.version+'&instance='+delta.instance;
 await timed('incremental200',async()=>{for(let i=0;i<10;i++)await Promise.all(Array.from({length:20},async()=>assert.equal((await api(frozen)).rows.length,0)))});
 const b=await timed('encryptedBackup',()=>api('backup',{password},200,true));
 measures.encryptedBytes=b.byteLength;
 await deskTest(async restored=>{
  const r=await timed('restore',()=>restored.api('restore',upload(b,'sample.kdb',{password,confirm:'yes'})));
  assert.equal(r.total,delta.version);const snap=await restored.state();
  assert.equal(snap.rows.length,delta.version);
  assert.equal(snap.rows.filter(x=>x.kind==='ledger').reduce((a,r)=>a+r.amount,0),20000);
  assert.equal(snap.bridge.code,data.bridge.code)
 });
},{folder});
await deskTest(async({state})=>{
 const s=await state();assert.equal(s.rows.length,families*10+1+40);
 assert.equal(s.rows.filter(r=>r.kind==='request').length,20);
},{folder});
console.log('PASS large import, family linkage, repeat preview, simultaneous writes, restore and restart',JSON.stringify(measures));
