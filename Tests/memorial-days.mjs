import {launch} from './run.mjs';
import {nonce,deskTest,upload} from './fixture.mjs';
import assert from 'node:assert/strict';
await deskTest(async d=>{
 const key=nonce();
 const id=(await d.save({kind:'spirit',name:'연습영가',guest:'복위예시'})).id;
 const s=(await d.state()).rows.find(r=>r.id===id);
 const ref={id,rev:s.rev,day:'2024-01-01',calendar:'음력',time:'10:00',place:'예시전',steps:[0,1,2,3,4,5,6,7,100]};
 for(const steps of [[],[-1],[8],[99],[0,0],[100,100],[1,100,8]])await d.command('memorial',{...ref,steps},400);
 assert.equal((await d.state()).version,1);
 const race=await Promise.allSettled(Array.from({length:20},()=>d.command('memorial',ref)));
 assert.equal(race.filter(x=>x.status==='fulfilled').length,1);
 for(const outcome of race)if(outcome.status==='rejected')assert.match(outcome.reason.message,/got 409/);
 const plans=(await d.state()).rows.filter(r=>r.kind==='plan');
 assert.equal(plans.length,9);
 const three=plans.find(x=>x.sequence===0),hundred=plans.find(x=>x.sequence===100);
 assert.equal(three.day,'2024-02-12');assert.match(three.name,/반혼재/);
 assert.equal(hundred.day,'2024-05-19');assert.match(hundred.name,/100재/);
 await d.command('memorial',{...ref,day:'2024-02-10',calendar:'양력',steps:[0,100]},409);
 await d.save(three,{op:'void',reason:'연습 취소'});
 const replace=await d.command('memorial',{...ref,steps:[0],nonce:key});
 assert.equal((await d.command('memorial',{...ref,steps:[0],nonce:key})).id,replace.id);
 await d.save({...hundred,day:'2024-05-18',time:'09:30'});
 const before=await d.state();
 const password=nonce(),bundle=await d.api('backup',{password},200,true);
 await deskTest(async spare=>{
  await spare.api('restore',upload(bundle,'복구.kdb',{password,confirm:'yes'}));
  const all=(await spare.state()).rows;
  assert.equal(all.filter(x=>x.spiritId===id).length,9);
  assert.equal(all.find(x=>x.sequence===100).day,'2024-05-18');
  assert.deepEqual(all.sort((a,b)=>a.rev-b.rev),before.rows.sort((a,b)=>a.rev-b.rev));
  await spare.command('memorial',ref,409)
 });
 console.log('PASS nine linked ceremonies across lunar and solar input. Exactly one of 20 concurrent submissions, cancellation, edited service, replay and restore.')
});
await launch(async(page,errors,root,url)=>{
 const click=s=>page.locator(s).first().click(),nav=p=>click('#nav [data-go='+p+']');
 const act=k=>click('#layer [data-fn='+k+']'),submit=()=>click('#layer [type=submit]'),field=(n,v)=>page.fill('#field-'+n,v);
 const headers={Authorization:'Bearer '+url.hash.slice(1)};
 const state=async()=>await (await fetch(url.origin+'/api/state',{headers})).json();
 const print=async fn=>{
  await page.evaluate(()=>{window.print=()=>{}});await fn();
  await page.locator('#paper article').waitFor({state:'attached'});
  const doc=await page.locator('#paper').textContent();await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  return doc
 };
 await nav('plan');await click('#page [data-fn=memorial]');
 assert.equal(await page.inputValue('#field-day'),'');
 await field('day','2024-02-10');await field('who','인쇄연습');await field('owner','예시');
 await page.check('[name=third]');await page.check('[name=hundred]');await submit();
 await page.locator('.memorialDays').waitFor();assert.equal(await page.locator('.memorialDays label').count(),9);
 await page.uncheck('[name=step][value="1"]');await field('time','14:00');await field('place','시험실');
 const draft=await print(submit);assert.match(draft,/반혼재/);assert.match(draft,/100재/);assert.match(draft,/시험실/);assert(!draft.includes('초재'));
 assert.equal((await state()).version,0);page.on('dialog',d=>d.accept());await act('close');
 await nav('spirit');await click('#page [data-fn=new]');await field('name','새영가');await field('guest','복위예시');await submit();
 await act('memorial');assert.equal(await page.inputValue('#field-day'),'');assert.equal(await page.inputValue('#field-calendar'),'');
 await field('day','2023-02-01');await page.selectOption('#field-calendar','윤달');await page.check('[name=hundred]');await page.check('[name=third]');await submit();
 await page.locator('.memorialDays').waitFor();
 for(let i=1;i<=7;i++)await page.uncheck('[name=step][value="'+i+'"]');
 await field('place','큰법당');await field('time','11:30');await field('reason','인쇄제외');
 await page.screenshot({path:'artifacts/memorial-long.png'});
 const selected=await print(()=>click('#printMemorial'));assert(!selected.includes('인쇄제외'));assert(!selected.includes('초재'));
 await submit();await page.locator('.slot').first().waitFor();
 assert.match(await page.locator('.slot').first().innerText(),/반혼재/);
 const s=await state();assert.equal(s.rows.length,3);
 assert.equal(s.rows.find(x=>x.sequence===0).day,'2023-03-24');
 assert.equal(s.rows.find(x=>x.sequence===100).day,'2023-06-29');
 await nav('spirit');await click('#page [data-fn=detail]');
 const scheduled=await print(()=>act('printSavedMemorial'));
 assert.match(scheduled,/등록 재일/);assert.match(scheduled,/11:30/);assert(!scheduled.includes('인쇄제외'));assert(!scheduled.includes('초재'));
 assert.equal((await state()).version,3);
 console.log('PASS stand-alone print without writes, no assumed death date, third and hundredth days, leap-month entry, selected and registered printouts omit private notes.')
},{demo:false,width:1310,height:920})
