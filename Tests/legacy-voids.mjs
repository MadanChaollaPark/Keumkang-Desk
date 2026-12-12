import {launch} from './run.mjs';
import {deskTest,temp,upload} from './fixture.mjs';
import {withMaria} from './maria-fixture.mjs';
import assert from 'node:assert/strict';
const dump=(flag=2)=>`INSERT INTO sindo1(mcode,daeju) VALUES ('A1','연습 신도');
INSERT INTO sindo2(mcode,rcode,irum) VALUES ('A1','01','연습 신도');
INSERT INTO suib(mcode,rcode,num,nalja,mcd,suji,keum,del_gb) VALUES
('A1','01',1,'2026-12-04','참가',1,10000,1),('A1','01',2,'2026-12-11','취소건',1,900000,${flag}),
('A1','01',3,'2026-12-05','보수',2,6000,1),('A1','01',4,'2026-12-10','의심건',2,300000,8),
('A1','01',5,'2026-12-09','빈구분',1,200000,NULL);`;
await deskTest(async({api,state})=>{
 const preview=flag=>api('bridge/file',upload(dump(flag),'void.sql'));
 const d=await preview();
 assert.equal(d.proof.deletedLedger,1);assert.equal(d.proof.income,'10000');assert.equal(d.proof.expense,'6000');
 assert.equal(d.proof.investigate,2);assert.equal(d.proof.lastEntry,'2026-12-05');
 const hit=(await api('bridge/inspect',{ticket:d.ticket,term:'연습'})).found[0];
 assert.equal(hit.lastEntry,'2026-12-05');
 await api('bridge/apply',{ticket:d.ticket});
 const removed=(await state()).rows.find(x=>x.name==='취소건');
 assert.equal(removed.category,'금강 삭제 내역');assert.equal(removed.amount,900000);
 const renewed=await preview(1);assert.equal(renewed.updated,1);assert.equal(renewed.proof.income,'910000');
 await api('bridge/apply',{ticket:renewed.ticket});
 assert.equal((await state()).rows.find(x=>x.id===removed.id).category,'이전 회계');
 const again=await preview(2);assert.equal(again.updated,1);await api('bridge/apply',{ticket:again.ticket});
 assert.equal((await state()).rows.find(x=>x.id===removed.id).category,'금강 삭제 내역');
 console.log('PASS deleted, restored and re-deleted Kumgang row retains identity. Unknown flags and deleted amounts excluded from proof totals and last confirmed date.');
});
await launch(async page=>{
 const click=s=>page.locator(s).first().click(),submit=()=>click('#layer [type=submit]');
 await click('#page [data-fn=bridgeFile]');await page.locator('input[type=file]').setInputFiles({name:'sample.sql',mimeType:'text/plain',buffer:Buffer.from(dump())});
 await submit();await page.locator('#layer [name=verified]').check();
 assert.match(await page.locator('.proofNumbers').innerText(),/금강 삭제 내역/);await submit();await page.locator('#layer .modal').waitFor({state:'hidden'});
 await click('#nav [data-go=ledger]');await click('[data-fn=finance]');
 await page.selectOption('[data-book=source]','previous');await page.fill('[data-book=anchor]','2026-12-03');
 const summary=await page.locator('#page').innerText();
 assert.match(summary,/금강 삭제 내역 1건/);assert.match(summary,/10,000/);assert.match(summary,/6,000/);
 assert(!/900,000|취소건|의심건|빈구분/.test(summary));
 await click('#nav [data-go=history]');await click('[data-arg="금강 삭제 내역"]');
 assert.equal(await page.locator('#results tbody tr').count(),1);assert.match(await page.locator('#results').innerText(),/취소건/);
 console.log('PASS browser proof, legacy finance exclusions, deleted record filter');
},{demo:false,entry:'--transition'});
await withMaria(async({seed,query})=>{
 const folder=temp('voids-');seed(folder);
 query('ALTER TABLE suib ADD COLUMN suji int, ADD COLUMN del_gb int;UPDATE suib SET suji=1,del_gb=2;');
 await deskTest(async({api})=>{
  const read=async()=>api('bridge/preview',{installed:true,localPlain:true});
  let result=await read();assert.equal(result.proof.deletedLedger,1);assert.equal(result.proof.income,'0');
  query('UPDATE suib SET del_gb=NULL;');result=await read();assert.equal(result.proof.deletedLedger,0);assert.equal(result.proof.income,'0');
  query('UPDATE suib SET del_gb=1;');result=await read();assert.equal(result.proof.income,'6000');
  console.log('PASS read-only fixture refresh excludes database deletion flags and unknown values');
 },{folder});
});
