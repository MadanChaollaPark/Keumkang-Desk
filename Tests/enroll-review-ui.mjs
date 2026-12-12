import assert from 'node:assert/strict';
import {launch} from './run.mjs';
await launch(async(page,errors)=>{
 page.setDefaultTimeout(12000);
 const id=await page.evaluate(async()=>{
  const put=row=>api('save',{op:'save',row,nonce:nonce()});
  const head=await put({kind:'member',name:'연습 대표'});
  await put({kind:'member',name:'연습 가족',relation:'자녀',link:head.id});
  const e=await put({kind:'event',name:'일괄접수 대조',amount:45000,day:S.today,numberFrom:1,numberTo:88});
  await sync(true);draw();return e.id
 });
 const open=async()=>{
  await page.evaluate(id=>actions.enroll(id),id);
  await page.selectOption('#field-mode','family');await page.check('#enrollAll');
  await page.fill('#field-paid','15000')
 };
 const submit=()=>page.click('#utility [type=submit]');
 const count=async()=>page.evaluate(async()=>(await api('state')).rows.filter(r=>r.kind==='ledger').length);
 const complete=()=>page.locator('#window-title').filter({hasText:'행사 상세'}).waitFor();
 await open();assert(!(await page.isVisible('#enrollReview')));
 await page.check('[name=checked]');await submit();await complete();assert.equal(await count(),1);
 await open();await page.locator('#enrollReview:visible').waitFor();
 assert.match(await page.innerText('#enrollReview'),/기존 접수 1건/);
 await page.check('[name=checked]');await submit();assert.equal(await count(),1);
 await page.check('[name=additional]');await page.fill('#field-paid','10000');
 assert(!(await page.isChecked('[name=additional]')));assert(!(await page.isChecked('[name=checked]')));
 await page.fill('#field-amount','43000');assert(!(await page.isVisible('#enrollReview')));
 await page.fill('#field-amount','45000');await page.selectOption('#field-link',{index:1});
 await page.check('[name=additional]');await page.check('[name=checked]');
 await page.evaluate(async id=>{
  const event=find(id),family=rows('member'),prior=rows('request')[0];
  await api('work',{op:'enroll',nonce:nonce(),id,rev:event.rev,mode:'family',amount:45000,paid:12000,day:S.today,
   paymentDay:S.today,link:family[0].id,picks:family.map(r=>({id:r.id,rev:r.rev})),enrollReview:[prior.rev]})
 },id);
 const denied=page.waitForResponse(r=>r.url().endsWith('/api/work')&&r.status()===409);
 await submit();await denied;
 await page.locator('#utility .alert').filter({hasText:'저장하지 않았습니다'}).waitFor();
 assert.equal(await count(),2);assert.equal(await page.inputValue('#field-paid'),'10000');
 if(errors.length===1&&errors[0].includes('409'))errors.shift();
 await page.evaluate(async()=>{closeLayer(true);await sync(true);draw()});
 await open();assert.match(await page.innerText('#enrollReview'),/기존 접수 2건/);
 await page.check('[name=additional]');await page.check('[name=checked]');await submit();await complete();
 assert.equal(await count(),3);
 console.log('PASS event batch duplicate review, repeated family with another representative, edited inputs reset confirmation, stale second batch refused and intentional additional registration')
},{demo:false,width:1350,height:800})
