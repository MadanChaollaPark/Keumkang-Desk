// 200,001 old cash rows with intact member and registration records.
import {deskTest,upload} from './fixture.mjs';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
const segments=[`INSERT INTO sindo1(mcode,daeju) VALUES ('A01','대주예시');
INSERT INTO haengsa(mcode,num,hnum,hcode,s_date,keum,misu) VALUES ('A01',1,6,'00032','20250101',40000,13000);\n`];
for(let part=0;part<201;part++){
 const group=[];
 for(let i=0;i<(part<200?1000:1);i++){
  const n=part*1000+i;group.push(`('A01',${n+1},'${n%2===0?'2025':'2026'}0201',1000,'1')`);
 }
 segments.push('INSERT INTO suib(mcode,num,nalja,keum,suji) VALUES '+group.join(',')+';\n');
}
const data=gzipSync(segments.join(''));
await deskTest(async({api,state})=>{
 const read=(scope,code=200)=>api('bridge/file',upload(data,'backup_대량.sql.gz',{scope}),code);
 const problem=await read('all',400);assert.match(problem.error,/20만/);
 assert.equal((await state()).rows.length,0);
 const first=await read('desk');
 assert.equal(first.proof.due,'13000');assert.equal(first.total,2);assert.equal(first.proof.ledger,0);
 await api('bridge/apply',{ticket:first.ticket});
 const annual=await read('year-2026');
 assert.equal(annual.proof.ledger,100000);assert.equal(annual.same,2);assert.equal(annual.added,100000);
 assert.equal(annual.proof.income,'100000000');assert.equal(annual.absent,0);
 if(process.argv.includes('--commit-both'))await api('bridge/apply',{ticket:annual.ticket});
 const old=await read('year-2025');assert.equal(old.proof.ledger,100001);assert.equal(old.proof.income,'100001000');
 if(process.argv.includes('--commit-both')){
  assert.equal(old.absent,0);assert.equal(old.same,2);assert.equal(old.added,100001);
  await api('bridge/apply',{ticket:old.ticket});
  const again=await read('year-2026');
  assert.equal(again.absent,0);assert.equal(again.same,100002);assert.equal(again.added+again.updated,0);
  await api('bridge/cancel',{ticket:again.ticket});
  const password='sample-large-book';
  const packageBytes=await api('backup',{password},200,true);
  await deskTest(async restored=>{
   const result=await restored.api('restore',upload(packageBytes,'both.kdb',{password,confirm:'yes'}));
   assert.equal(result.total,200003);
   const check=await restored.state();
   assert.equal(check.rows.length,200003);
   assert.equal(check.rows.filter(x=>x.kind==='ledger').length,0);
   assert.equal(check.rows.filter(x=>x.category==='이전 회계').reduce((sum,x)=>sum+x.amount,0),200001000);
   assert.equal(check.rows.find(x=>x.category==='이전 행사').legacyDue,13000)
  });
  console.log('PASS applied and backed up both years, restored 200003 records, prior ledger sum 200001000, no current cash posted');
 }else assert.equal((await state()).rows.length,2);
 console.log('PASS 200001 prior postings exceed single preview limit, desk plus two annual previews partition accurately, earlier payment balance is still available');
});
