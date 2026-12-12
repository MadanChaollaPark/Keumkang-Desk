import {launch} from './run.mjs';
import assert from 'node:assert/strict';
await launch(async(page,errors,root,url)=>{
 const click=s=>page.locator(s).first().click(),submit=()=>click('#layer [type=submit]');
 const nav=k=>click('#nav [data-go='+k+']'),action=k=>click('[data-fn='+k+']'),field=(k,v)=>page.locator('#field-'+k).fill(v);
 const title=k=>page.locator('#window-title').filter({hasText:k}).waitFor();
 const state=async()=>await (await fetch(url.origin+'/api/state',{headers:{Authorization:'Bearer '+url.hash.slice(1)}})).json();
 await nav('ledger');await action('finance');await action('accounts');await action('newAccount');
 await page.selectOption('#field-flow','out');await field('accountNumber','209-4');await field('name','시설 보수비');
 await submit();await title('계정과목 관리');assert.match(await page.locator('#layer').innerText(),/시설 보수비/);
 await action('close');await action('bookReturn');
 await click('#page [data-fn=new][data-arg=expense]');await page.selectOption('#field-category','#209-4');
 await field('name','기와 수리');await field('amount','79000');await submit();await title('회계 상세');await action('close');
 for(const [name,amount,method] of [['공양 연습','100000','현금'],['무주상 보시','32000','계좌이체']]){
  await click('#page [data-fn=new][data-arg=income]');await field('name',name);await field('amount',amount);
  await page.selectOption('#field-method',method);await submit();await title('회계 상세');await action('close')
 }
 await action('finance');assert.match(await page.locator('.moneyStats').innerText(),/53,000/);
 assert.match(await page.locator('.moneyStats').innerText(),/21,000/);
 assert.match(await page.locator('.reportCard').innerText(),/209-4/);
 await page.screenshot({path:'artifacts/finance.png',fullPage:true});
 await click('.reportCard tbody button');await title('거래 내역');await action('close');
 await click('[data-fn=bookPeriod][data-arg=year]');
 await click('[data-fn=bookGroup][data-arg=method]');
 const csv=page.waitForEvent('download');await action('csvBook');assert((await csv).suggestedFilename().includes('계표'));
 await page.evaluate(()=>window.print=()=>{});
 await action('printBook');assert.match(await page.locator('#paper').innerText(),/53,000/);
 await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
 await page.selectOption('[data-book=source]','previous');assert.equal(await page.locator('[data-fn=closeBook]').count(),0);
 assert.match(await page.locator('.reportCard').innerText(),/거래가 없습니다/);
 await page.selectOption('[data-book=source]','haeju');
 await action('closeBook');await title('회계 마감');await page.check('[name=checked]');await submit();await title('회계 마감표');
 assert((await state()).rows.find(r=>r.kind==='closing').closed.count===3);
 await action('reopenLedger');await field('reason','정정 연습');await page.check('.agree input');await submit();await title('회계 마감표');
 assert.match(await page.locator('#layer').innerText(),/아직 마감/);
 console.log('PASS browser chart of accounts, cash reconciliation, separate legacy books, year and method filters, CSV, print, closing and reopening');
},{demo:false,width:1366,height:860});
