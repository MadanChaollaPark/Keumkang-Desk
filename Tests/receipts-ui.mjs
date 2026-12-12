import {launch} from './run.mjs';
import assert from 'node:assert/strict';
await launch(async(page,errors,root,url)=>{
 const click=s=>page.locator(s).first().click(),submit=()=>click('#layer [type=submit]');
 const nav=k=>click('#nav [data-go='+k+']'),action=k=>click('#layer [data-fn='+k+']'),field=(k,v)=>page.locator('#field-'+k).fill(v);
 const title=k=>page.locator('#window-title').filter({hasText:k}).waitFor();
 const state=async()=>await (await fetch(url.origin+'/api/state',{headers:{Authorization:'Bearer '+url.hash.slice(1)}})).json();
 await click('#rail [data-fn=office]');await field('name','예시 사찰');await submit();await page.locator('#record').waitFor({state:'hidden'});
 await nav('member');await click('#page [data-fn=new]');await field('name','모의 기부');await submit();await title('신도 상세');
 await action('donate');await field('amount','100000');await submit();await title('회계 상세');
 await action('singleReceipt');await title('수납 확인서 발급');await page.selectOption('#field-category','기부금');
 await page.check('#utility [name=confirmed]');await submit();await title('기부금 수납 확인서');await page.screenshot({path:'artifacts/receipt.png'});
 assert.match(await page.locator('#layer').innerText(),/G000001/);
 await page.evaluate(()=>window.print=()=>{});
 for(let i=1;i<=2;i++){
  await action('printReceipt');await page.locator('#paper h1').waitFor({state:'attached'});
  const text=await page.locator('#paper').textContent();assert.match(text,/모의 기부/);assert.match(text,/100,000원/);assert.match(text,/내부 수납/);
  if(i===2)assert.match(text,/재출력 2회차/);
  await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')))
 }
 await action('receiptBook');await page.locator('#receiptTerm').fill('G000001');await click('#issuedList .cellname');
 await action('cancelReceipt');await field('reason','입력 정정');await submit();
 await page.locator('#layer .note.warn').filter({hasText:'입력 정정'}).waitFor();
 assert.equal(await page.locator('#layer [data-fn=printReceipt]').count(),0);
 const rows=(await state()).rows;assert.equal(rows.find(x=>x.kind==='receipt').printCount,2);
 assert.equal(rows.filter(x=>x.kind==='ledger'&&!x.deleted).length,1);
 console.log('PASS browser primary receipt issue, covered amount, print and reprint, registry lookup and cancellation preserving the underlying payment');
},{demo:false,width:1366,height:860});
