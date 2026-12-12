import assert from 'node:assert/strict';
import {deskTest} from './fixture.mjs';
await deskTest(async({api,command,state,save})=>{
 const convert=(day,calendar='양력',code)=>api('calendar',{day,calendar},code);
 for(const year of ['1001-02-02','1101-02-06','1189-01-21','1301-02-17','2051-02-11']){
  const historical=await convert(year);
  assert.equal(historical.solar,year);assert(!historical.lunar);
  assert(!historical.steps.some(s=>s.lunar.includes('13월')))
 }
 const newYear=await convert('2024-02-10');
 assert.equal(newYear.lunar,'2024-01-01');assert.equal(newYear.leap,false);assert.equal(newYear.zodiac,'용');
 assert.equal((await convert('2024-01-01','음력')).solar,'2024-02-10');
 assert.equal((await convert('2023-02-01','윤달')).solar,'2023-03-22');
 assert.equal((await convert('2023-03-22')).leap,true);
 await convert('2024-02-01','윤달',400);await convert('2024-02-30','양력',400);await convert('2024-02-31','음력',400);
 let checked=0;
 for(const month of ['2000-02','2023-03','2024-02','2025-07','2026-12','2032-01']){
  const m=await api('calendar?month='+month);assert.equal(m.days.length,42);
  for(const d of m.days){assert.equal((await convert(d.lunar,d.leap?'윤달':'음력')).solar,d.solar);checked++}
 }
 console.log('PASS solar and lunar conversion, leap months, out-of-range dates and '+checked+' round trips');
 await save({kind:'spirit',name:'연습영가',guest:'예시',annual:'13-20',annualCalendar:'양력'},{},400);
 await save({kind:'spirit',name:'연습영가',guest:'예시',annual:'0201',annualCalendar:'윤달'});
 const spirit=(await state()).rows[0];assert.equal(spirit.annual,'02-01');
 const cmd={id:spirit.id,rev:spirit.rev,day:'2024-01-01',calendar:'음력',time:'10:00',steps:[1,2,3,4,5,6,7]};
 await command('memorial',{...cmd,steps:[1,1]},400);
 await command('memorial',cmd);await command('memorial',cmd,409);
 const plans=(await state()).rows.filter(r=>r.kind==='plan');
 assert.equal(plans.length,7);assert.equal(plans.find(x=>x.sequence===1).day,'2024-02-16');
 assert.equal(plans.find(x=>x.sequence===7).day,'2024-03-29');
 assert(plans.every(x=>x.spiritId===spirit.id&&x.time==='10:00'));
 await save(spirit,{op:'void',reason:'연결된 영가'},400);
 console.log('PASS separate yearly anniversary, inclusive seven-week schedule, prevention of duplicates and orphaned memorials');
});
