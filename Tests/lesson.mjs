import {launch} from './run.mjs';
import assert from 'node:assert/strict';

await launch(async(page,errors,root,url)=>{
 const click=s=>page.locator(s).first().click(),act=k=>click('[data-fn='+k+']');
 const submit=()=>click('#layer button[type=submit]');
 const check=async()=>{await page.check('[name=confirmed]');await submit();await page.locator('.counterComplete').waitFor()};
 const active=async()=>page.locator('.counterPage .lesson').innerText();
 const search=async q=>{await page.fill('#counterFind',q);await click('#counterMatches [data-fn=counterChoose]')};
 const get=async()=>page.evaluate(()=>rows('ledger').reduce((sum,t)=>sum+t.amount,0));
 assert(await page.evaluate(()=>S.status.demo));assert.match(await active(),/1000/);
 const amount=await get();
 await page.screenshot({path:'artifacts/lesson-search.png'});
 await page.fill('#counterFind','1000');assert.equal(await page.locator('#counterMatches button').count(),1);
 await page.fill('#counterFind','ㄱㅅㅇ 1000');assert.equal(await page.locator('#counterMatches button b').innerText(),'김서윤');
 await page.fill('#counterFind','김서윤 1001');assert.equal(await page.locator('#counterMatches button').count(),0);
 await search('1001');assert.match(await active(),/다른 분/);
 await act('counterJoin');assert.equal(await page.locator('form').count(),0);
 await act('counterReset');await search('1000');assert.match(await active(),/신청자를 확인/);
 await act('counterJoin');
 assert.equal(await page.inputValue('[name=name]'),'창구 연습 1');
 await page.fill('[name=amount]','100000');await click('[data-quick="50000"]');await submit();
 assert.match(await page.locator('#layer .alert').innerText(),/30000/);assert.equal(await get(),amount);
 await click('[data-quick="30000"]');await page.locator('#layer .modalBody').evaluate(el=>el.scrollTop=0);
 await page.screenshot({path:'artifacts/lesson-amount.png'});
 await submit();assert.match(await page.locator('#layer .lesson').innerText(),/30,000원.*70,000원/);
 await click('#counterEdit');assert.equal(await page.inputValue('[name=paid]'),'30000');await submit();
 await check();assert.equal(await get(),amount+30000);assert.match(await active(),/4 \/ 6/);
 await click('.counterComplete [data-fn=counterReset]');await search('김서윤');
 const key=await page.evaluate(()=>lesson().request);assert(key);
 const wrong=page.locator('.dueCard').filter({hasText:'영가 천도재'}).locator('[data-fn=counterPay]');
 await wrong.click();assert.equal(await page.locator('form').count(),0);
 await page.setViewportSize({width:1024,height:768});await click('[data-fn=layout][data-arg=classic]');
 await page.waitForFunction(()=>getComputedStyle(document.querySelector('#rail .navItem:not(.active)')).color==='rgb(255, 255, 255)');
 await page.screenshot({path:'artifacts/lesson-pay.png',fullPage:true});
 await click('[data-fn=counterPay][data-arg="'+key+'"]');await click('[data-quick=all]');
 await submit();assert.match(await page.locator('#layer .lesson').innerText(),/70,000원.*0원/);
 await check();assert.equal(await get(),amount+100000);assert.match(await active(),/자동으로 기록/);
 await act('startLesson');await page.setViewportSize({width:375,height:760});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 assert.equal(await page.evaluate(()=>lesson().title),'창구 연습 2');
 await act('stopLesson');assert.equal(await page.locator('.lesson').count(),0);
 await act('startLesson');await click('.counterTop [data-go=home]');
 assert.equal(await page.evaluate(()=>S.lesson),null);
 assert.equal(await page.evaluate(()=>S.status.network.hosting),false);
 console.log('PASS practice-only real counter, wrong member and amount, edit, split payment, wrong request, repeat, narrow classic, navigation')
},{entry:'--counter',demo:true,width:1280,height:840});
await launch(async page=>{
 assert.equal(await page.locator('.lesson').count(),0);
 await page.evaluate(()=>{S.lesson={instance:S.instance};actions.startLesson();paintPage()});
 assert.equal(await page.locator('.lesson').count(),0);
 assert.equal(await page.evaluate(()=>db.size),0);
 console.log('PASS office never loads lesson sample data or coaching from counter route')
},{demo:false,entry:'--counter'});
