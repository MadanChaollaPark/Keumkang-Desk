import {launch} from './run.mjs';
import {upload,deskTest} from './fixture.mjs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';

const values=Array.from({length:16},(_,i)=>`('${i+1}','A','01','410',1,'2026-12-11',2000,1,2,'PrivateNote')`);
const sample=`INSERT INTO sindo1(mcode,daeju,phone1) VALUES ('A','연습 신청자','02-0000-8765');
INSERT INTO sindo2(mcode,rcode,irum,handphone) VALUES ('A','01','연습 신청자','010-9999-1000'),('A','02','다른 신도','010-1000-5577');
INSERT INTO suib(num,mcode,rcode,ghm,suji,nalja,keum,del_gb,si_gb,bigo) VALUES ${values.join(',')},
('101','A','01','911',2,'2026-12-11',7500,1,3,'PrivateNote'),
('102','A','01','911',2,'2026-12-11',8800,2,2,'PrivateNote'),
('103','A','01','911',2,'2026-12-11','1,2',1,2,'PrivateNote'),
('104','A','01','911',1,'2026-12-10',3300,1,2,'PrivateNote');`;
await deskTest(async({api,state})=>{
 const preview=await api('bridge/file',upload(sample,'sample.sql'));
 const query=(args,status=200)=>api('bridge/inspect',{ticket:preview.ticket,...args},status);
 const day='2026-12-11';
 await query({day,ticket:'no'},409);await query({day:'2026-02-31'},400);
 for(const amount of ['3.5','12,34','-1','1000000000000'])await query({day,amount},400);
 const whole=await query({day});assert.equal(whole.count,17);assert.equal(whole.matched,17);assert.equal(whole.income,'32000');assert.equal(whole.expense,'7500');
 assert.equal(whole.deleted,1);assert.equal(whole.excluded,2);assert.equal(whole.list.length,12);
 assert.deepEqual(whole.list[0],{serial:'101',flow:'out',amount:7500,account:'911',method:'카드'});
 assert(!/PrivateNote|신청자|신도|010-/.test(JSON.stringify(whole)));
 const more=await query({day,page:2});assert.equal(more.list.length,5);
 const match=await query({day,amount:'7500'});assert.equal(match.list.length,1);assert.equal(match.income,'32000');
 assert.equal((await query({day,amount:'8800'})).matched,0);
 assert.equal((await query({day:'2026-12-10'})).income,'3300');
 for(const term of ['1000','연습 신청자 1000','8765']){
  const hit=(await query({term})).found;assert.equal(hit.length,1);
  assert.equal(hit[0].phoneEnd,'1000');assert.equal(hit[0].landEnd,'8765');assert.equal(hit[0].lastIncome,'32000');assert.equal(hit[0].lastExpense,'7500')
 }
 assert.equal((await state()).rows.length,0);await api('bridge/cancel',{ticket:preview.ticket});
 await query({day},409);assert.equal((await state()).version,0);
 console.log('PASS paged day proof at preview, no raw records, full-day sums independent of filter, payment method, exclusions, suffix and name, expiry');
});
await launch(async p=>{
 const click=s=>p.locator(s).first().click();await click('[data-fn=bridgeFile]');
 await p.locator('input[type=file]').setInputFiles({name:'backup_test.sql',buffer:Buffer.from(sample),mimeType:'text/plain'});
 await click('#layer [type=submit]');await p.locator('#proofDay').waitFor();
 assert.equal(await p.inputValue('#proofDay'),'2026-12-11');await click('#inspectDay');
 await p.locator('#dayNext').waitFor();assert.equal(await p.locator('#proofDayResult tbody tr').count(),12);
 await click('#dayNext');await p.locator('#dayPrev').waitFor();assert.equal(await p.locator('#proofDayResult tbody tr').count(),5);
 await p.fill('#proofAmount','7500');assert.equal(await p.locator('#proofDayResult tr').count(),0);await p.press('#proofAmount','Enter');
 await p.locator('#proofDayResult tbody').waitFor();assert.equal(await p.locator('#proofDayResult tbody tr').count(),1);
 assert.match(await p.locator('#proofDayResult').innerText(),/32,000원.*7,500원/);
 await p.fill('[name=proofTerm]','연습 신청자 1000');await p.press('[name=proofTerm]','Enter');
 await p.locator('#proofFound .proofHit').waitFor();assert.match(await p.locator('#proofFound').innerText(),/32,000원.*7,500원/);
 await p.locator('.dayProof').evaluate(el=>el.scrollIntoView({block:'start'}));
 await p.screenshot({path:'artifacts/verify-day.png'});
 await p.evaluate(()=>window.print=()=>{});await click('#printProof');
 const text=await p.locator('#paper').innerText();assert.match(text,/2026-12-11 하루 전체/);assert(!/신청자|PrivateNote|1000번/.test(text));
 const pdf='artifacts/print-proof-day.pdf';await p.pdf({path:pdf,preferCSSPageSize:true});
 if(process.env.PRINT_CHECK==='1')assert.match(execFileSync('pdfinfo',[pdf],{encoding:'utf8',windowsHide:true}),/Pages:\s+1/);
 await p.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
 await p.fill('#proofDay','2026-12-09');assert.equal(await p.locator('#proofDayResult').innerText(),'');
 await click('#printProof');assert.doesNotMatch(await p.locator('#paper').innerText(),/하루 전체/);
 await p.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
 await click('#inspectDay');await p.locator('#proofDayResult .hint').waitFor();
 assert.equal(await p.evaluate(()=>db.size),0);
 console.log('PASS day, amount, paging, household and printable totals, filter edits clear stale proof, no apply from Enter');
},{demo:false,entry:'--transition',width:1280,height:840});
