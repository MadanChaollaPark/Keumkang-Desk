// A partial read cannot authorize collection on a balance saved by an older backup.
import assert from 'node:assert/strict';
import {deskTest,temp,nonce,upload} from './fixture.mjs';
const people=`INSERT INTO sindo1(mcode,daeju) VALUES ('1','연습');
INSERT INTO sindo2(mcode,rcode,irum) VALUES ('1','1','연습');`;
const full=people+`
INSERT INTO haengsa (mcode,rcode,hnum,hcode,hsjsno,keum,misu,irum,s_date) VALUES
 ('1','1',1,'120','01',10000,4000,'연습','2026-12-02'),
 ('1','1',1,'121','02',15000,5000,'연습','2026-12-02');`;
const folder=temp('balance-holds-'),password=nonce();
const view=(d,sql,scope='all')=>d.api('bridge/file',upload(sql,'sample.sql',{scope}));
const accept=(d,p,accept=[])=>d.api('bridge/apply',{ticket:p.ticket,checkedDate:true,accept});
async function selection(d){
 const {rows,today:day}=await d.state();
 const member=rows.find(x=>x.kind==='member'),[a,b]=['120','121'].map(place=>rows.find(x=>x.kind==='history'&&x.place===place));
 const req=rows.find(x=>x.kind==='request');
 const pay=(status,due=4000)=>d.save({kind:'ledger',amount:1000,flow:'in',name:'입금',day,requestId:req.id},{requestRev:req.rev,expectedDue:due},status);
 const reconcile=(status,due=4000)=>d.command('reconcile',{id:req.id,rev:req.rev,originRev:a.rev,amount:a.amount,due,reason:'연습 내역 대조'},status);
 const carry=(r,status)=>d.command('carry',{id:r.id,rev:r.rev,amount:r.amount,due:r.legacyDue},status);
 return {a,b,req,pay,carry,reconcile,rows,member,day}
}
async function blocked(d){
 const {a,b,pay,carry,reconcile,member,req,day}=await selection(d);
 for(const source of [a,b]){assert(source.sourceHeld);assert.match(source.reviewNote,/확인하지 못/)}
 assert.equal(a.sourceHash,req.originHash);
 await pay(409);await reconcile(409);await carry(b,400);
 await d.command('counter',{mode:'pay',id:member.id,rev:member.rev,requestId:req.id,requestRev:req.rev,day,amount:1000,method:'현금',due:4000},409);
 const check=await d.api('office-check',{});assert.equal(check.source.reviewed,1);assert.equal(check.source.heldBalances,2);
 assert(!(await d.state()).rows.some(x=>x.kind==='ledger'))
}
let copy;
await deskTest(async d=>{
 await accept(d,await view(d,full));
 const {a,carry}=await selection(d);await carry(a,200);
 const partial=await view(d,people,'people');assert.equal(partial.balanceHolds,0);
 await accept(d,partial);assert(!(await selection(d)).a.sourceHeld);
 const next=await view(d,people);assert.equal(next.absent,2);assert.equal(next.balanceHolds,2);
 assert(!(await selection(d)).a.sourceHeld,'preview changes nothing');
 await accept(d,next);await blocked(d);
 const repeat=await view(d,people);assert.equal(repeat.balanceHolds,0);
 const prior=(await d.state()).version;await accept(d,repeat);assert.equal((await d.state()).version,prior);
 await accept(d,await view(d,full,'people'));await blocked(d);
 copy=await d.api('backup',{password},200,true)
},{folder});
await deskTest(async d=>{
 await blocked(d);
 const next=await view(d,full);assert.equal(next.updated,2);assert.equal(next.held,0);
 await accept(d,next);
 const {a,b,pay,carry}=await selection(d);assert(!a.sourceHeld&&!a.reviewNote&&!b.sourceHeld);
 await pay(200);await carry(b,200);
 assert.equal((await d.state()).rows.filter(x=>x.kind==='ledger').length,1)
},{folder});
await deskTest(async d=>{
 const preview=await d.api('restore',upload(copy,'copy.kdb',{password}));
 await d.api('restore',upload(copy,'copy.kdb',{password,fingerprint:preview.fingerprint,confirm:'yes'}));
 await blocked(d);
 const fresh=await view(d,full.replace('10000,4000','10000,3000'));
 await accept(d,fresh);
 const {a,req,pay,reconcile}=await selection(d);assert(!a.sourceHeld);assert.notEqual(req.originHash,a.sourceHash);
 await pay(409);await reconcile(200,3000);await (await selection(d)).pay(200,3000);
 assert.equal((await d.state()).rows.filter(x=>x.kind==='ledger').length,1)
});
await deskTest(async d=>{
 await accept(d,await view(d,full));
 const disputed=await view(d,full.replaceAll('연습','동명이인'));
 assert(disputed.held>0);assert.equal(disputed.skipped,2);assert.equal(disputed.balanceHolds,2);
 await accept(d,disputed);assert((await selection(d)).a.sourceHeld);
 const again=await view(d,full);await accept(d,again);assert(!(await selection(d)).a.sourceHeld)
});
if(process.argv[2]){
 const prior=temp('earlier-sql-');
 await deskTest(async d=>{
 const preview=await d.api('import',upload(full,'older.sql'));
 await d.api('import',upload(full,'older.sql',{confirm:'yes',version:preview.version,fingerprint:preview.fingerprint}));
 },{folder:prior,exe:process.argv[2]});
 await deskTest(async d=>{
 const {a,carry}=await selection(d);await carry(a,200);
 const next=await view(d,people);assert.equal(next.balanceHolds,2);
 await accept(d,next);await blocked(d)
 },{folder:prior});
 console.log('PASS 2.0 generic SQL read protected after upgrade');
}
console.log('PASS missing and skipped registrations block collection across both counters, people-only refresh, restart and restore. Matching or reconciled data safely reopens collection.');
