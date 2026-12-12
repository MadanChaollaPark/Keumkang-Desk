import assert from 'node:assert/strict';
import {deskTest,launchDesk,upload,nonce} from './fixture.mjs';

const text=`INSERT INTO sindo2(mcode,rcode,irum) VALUES ('01','1','연습 신도');
INSERT INTO sujicd(ghm,suji,mcd) VALUES ('I-1',1,'연등'),('O-1',2,'사무용품'),('D-1',1,'시설'),('D-1',2,'건축');
INSERT INTO ysgs(ghm,yyyy,keum_ys) VALUES
 ('I-1','2025','30,000.00'),('O-1','2025',0),('O-1','2026',100),
 ('D-1','2025','700'),('X-9','2025',10),('I-1','2026','25,0'),
 ('I-1','bad','900'),('I-1','2022',2),('I-1','2022',1),('O-1','2021',NULL);
INSERT INTO suib(num,nalja,ghm,suji,mcd,keum) VALUES ('01','2025-01-02','I-1',1,'연등',700),('02','2025-01-02','O-1',2,'사무용품','1,0');`;
let copy;const password='sample-budget-verification';
await deskTest(async({api,state,command,save})=>{
 const preview=sql=>api('bridge/file',upload(sql,'example.sql'));
 const prev=await preview(text);
 assert.equal(prev.counts.ysgs,10);
 assert.equal(prev.proof.income,'700');assert.equal(prev.proof.expense,'0');
 assert(prev.warnings.some(x=>x.includes('중복')));
 await api('bridge/apply',{ticket:prev.ticket});
 const prior=(await state()).rows.filter(r=>r.category==='금강 예산');
 assert.equal(prior.length,6);assert.equal(prior.filter(x=>x.reviewNote).length,3);
 const income=prior.find(x=>x.flow==='in'&&x.budgetYear==='2025');assert.equal(income.amount,30000);
 assert.equal(prior.find(x=>x.flow==='out'&&x.budgetYear==='2025').amount,0);
 assert.equal(prior.filter(r=>r.budgetYear==='2022').length,0);
 const repeat=await preview(text.replace('30,000.00','40,000.00'));
 await api('bridge/apply',{ticket:repeat.ticket});
 assert.equal((await state()).rows.find(x=>x.id===income.id).amount,40000);
 assert.equal((await state()).rows.filter(x=>x.kind==='ledger').length,0);
 console.log('PASS annual plan and malformed amounts excluded from prior cash totals, missing and ambiguous codes held, no duplicate plan on refresh');
 const id=(await command('createAccount',{name:'연습 연등',accountNumber:'I-1',flow:'in'})).id;
 const account=async()=>(await state()).rows.find(r=>r.id===id);
 const operation=async(fields,status=200)=>command('budget',{id,rev:(await account()).rev,budgetYear:'2025',mode:'set',amount:500,...fields},status);
 const first={nonce:nonce(),rev:(await account()).rev};
 await operation(first);assert((await operation(first)).repeated);
 const approved=await account();assert.deepEqual(approved.budgets,{'2025':500});
 await operation({rev:first.rev,amount:600,reason:'목표 변경'},409);
 await operation({amount:600},400);
 await operation({amount:600,reason:'예산 회의 결과'});
 await operation({mode:'remove',amount:null,reason:'재검토'});
 assert.equal((await account()).budgets,undefined);
 for(const value of [-1,1000000000000])await operation({amount:value},400);
 for(const year of ['2555','1','0xxx','0000','2024 '])await operation({budgetYear:year},400);
 await operation({amount:0});
 await operation({budgetYear:'2026',amount:900000000000});
 const day='2025-12-01';
 await save({kind:'ledger',name:'연등',day,flow:'in',accountNumber:'I-1',amount:100,method:'현금'});
 await command('closeLedger',{day:'2025-12-31',rev:(await state()).version,totals:{count:1,income:'100',expense:'0',cashIn:'100',cashOut:'0'}});
 await operation({amount:10,reason:'연말 마감 후'},409);
 await operation({budgetYear:'2026',amount:1,reason:'변경'});
 await command('setAccount',{id,rev:(await account()).rev,mode:'retired'});
 await operation({budgetYear:'2027'},409);
 await command('setAccount',{id,rev:(await account()).rev,mode:'active'});
 await api('network',{op:'start',address:'127.0.0.1'});
 const ticket=await api('network',{op:'invite',name:'접수 연습'});
 const client=await launchDesk({lan:true});
 try{
  await client.api('network',{op:'connect',data:ticket.ticket});await client.state();
  await client.command('budget',{mode:'set',id,rev:(await account()).rev,budgetYear:'2027',amount:1000},403)
 }finally{await client.stop();await api('network',{op:'stop'})}
 copy=await api('backup',{password},200,true);
 console.log('PASS account budgets, retry, stale revision, change reason, explicit zero, withdrawal, bounds, closing, retirement and primary-only permissions');
},{lan:true});
await deskTest(async({api,state})=>{
 await api('restore',upload(copy,'budget.kdb',{password,confirm:'yes'}));
 const data=(await state()).rows;
 assert.deepEqual(data.find(x=>x.kind==='account').budgets,{'2025':0,'2026':1});
 assert.equal(data.find(x=>x.kind==='closing').closed.income,'100');
 assert.equal(data.filter(x=>x.category==='금강 예산').length,6);
 console.log('PASS encrypted restoration of annual budgets preserves the prior book and exact Haeju closing');
});
