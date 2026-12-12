// Run with Tests/Verify-Transition.ps1. Uses synthetic fixtures on loopback only.
// Verify atomic SQL import during a forced exit. Reopen, retry and restore on the other build.
// Interrupt only the isolated primary created by this test.
import {deskTest,launchDesk,temp,nonce,upload} from './fixture.mjs';
import {gzipSync} from 'node:zlib';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';
const n=Number(process.env.HAEJU_ROWS||12000),start=Date.now();
assert(Number.isInteger(n)&&n>0&&n<=25000);
const times=[0,35,125,325,550,825,1175,'after'];
const seed="INSERT INTO sindo1(mcode,daeju) VALUES('1','이전 가구');\n"+
 "INSERT INTO sindo2(mcode,rcode,irum,handphone) VALUES('1','1','이전 가구','010-0000-0401');\n"+
 "INSERT INTO haengsa(mcode,rcode,hnum,hcode,hsjsno,keum,misu,irum,s_date) VALUES('1','1','01','120','01',10000,4000,'이전 가구','2026-12-11');\n";
const update=gzipSync(seed.replace('10000,4000','10000,2000')+Array.from({length:n},(_,i)=>
 "INSERT INTO sindo2(mcode,rcode,irum,bigo) VALUES('T"+String(i).padStart(5,'0')+"','01','가상신도"+i+"','연습 명부');").join('\n'));
const totals={trials:0,before:0,after:0,savedWithoutReply:0,restored:0};
const report=(event,other={})=>console.log(JSON.stringify({event,seconds:Math.round((Date.now()-start)/10)/100,n,...totals,...other}));
const read=(d,file=true)=>d.api('bridge/file',upload(file?update:seed,file?'backup_2026년12월13일.sql.gz':'backup_2026년12월12일.sql'));
const apply=(d,v)=>d.api('bridge/apply',{ticket:v.ticket,checkedDate:true});
for(const ms of times){
 const folder=temp('source-interruption-'),params={folder};
 let d=await launchDesk(params),archive,confirmed;
 try{
   await apply(d,await read(d,false));
   const original=await d.state(),src=original.rows.find(x=>x.category==='이전 행사'),head=original.rows.find(x=>x.kind==='member');
   const order=await d.command('carry',{id:src.id,rev:src.rev,amount:10000,due:4000});
   const req=(await d.state()).rows.find(x=>x.id===order.id);
   const saved={mode:'pay',day:original.today,requestId:req.id,requestRev:req.rev,id:head.id,rev:head.rev,due:4000,amount:1000,method:'현금',nonce:nonce()};
   const paid=await d.command('counter',saved);
   const early=await d.state();assert.equal(early.rows.length,4);
   const proposal=await read(d);
   assert.equal(proposal.added,n);assert.equal(proposal.updated,1);assert.equal(proposal.held,0);
   const pending=apply(d,proposal).then(answer=>({response:answer}),problem=>({error:problem.message}));
   if(ms==='after')await pending;else await wait(ms);
   await d.interrupt();d=null;
   const attempt=await pending;
   if(attempt.error)assert.match(attempt.error,/fetch failed|terminated|socket|network|aborted|connection/i);
   d=await launchDesk(params);
   const reopened=await d.state();
   const newBook=reopened.rows.length===n+4;
   if(!newBook){
     assert(!attempt.response);
     assert.deepEqual(reopened,early);totals.before++;
     const retry=await read(d);assert.equal(retry.added,n);assert.equal(retry.updated,1);
     await apply(d,retry);
   }else{
     if(!attempt.response)totals.savedWithoutReply++;
     totals.after++;
   }
   const complete=await d.state();
   assert.equal(complete.instance,early.instance);assert.equal(complete.rows.length,n+4);
   assert.equal(complete.rows.filter(x=>x.kind==='member').length,n+1);
   const map=new Map(complete.rows.map(r=>[r.id,r]));assert.equal(map.size,n+4);
   assert.deepEqual(map.get(paid.id),early.rows.find(r=>r.id===paid.id));
   assert.deepEqual(map.get(head.id),head);
   assert.equal(map.get(src.id).legacyDue,2000);
   assert.notEqual(map.get(src.id).sourceHash,map.get(req.id).originHash);
   assert.equal(complete.rows.filter(x=>x.kind==='ledger').length,1);
   assert.equal((await d.command('lookupCounter',{nonce:saved.nonce})).received,1000);
   assert((await d.command('counter',saved)).repeated);
   await d.command('counter',{...saved,nonce:nonce(),due:3000},409);
   const same=await read(d);
   assert.equal(same.same,n+2);assert.equal(same.updated+same.added+same.held+same.absent,0);
   await d.api('bridge/cancel',{ticket:same.ticket});
   assert.equal((await d.state()).version,complete.version);
   const password=nonce();archive={password,data:await d.api('backup',{password},200,true)};confirmed=map;
   totals.trials++;
 }finally{if(d)await d.stop()}
 await deskTest(async target=>{
   const check=await target.api('restore',upload(archive.data,'reset.kdb',{password:archive.password}));
   await target.api('restore',upload(archive.data,'reset.kdb',{password:archive.password,confirm:'yes',fingerprint:check.fingerprint}));
   const state=await target.state();
   assert.equal(state.rows.length,confirmed.size);
   for(const row of state.rows)assert.deepEqual(row,confirmed.get(row.id));
   totals.restored++;
 },{exe:process.env.HAEJU_ALT_DESK});
 report('tested',{ms});
}
assert.equal(totals.trials,times.length);assert.equal(totals.restored,times.length);
assert(totals.before>0&&totals.after>0);
report('PASS');
