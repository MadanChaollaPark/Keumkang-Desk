import {launch} from './run.mjs';
import {spirit,prayer,hidden} from './register-fixture.mjs';
import {list} from './list-fixture.mjs';
import assert from 'node:assert/strict';
await launch(async(page,errors,root,url)=>{
 page.on('dialog',d=>d.accept());
 const click=s=>page.locator(s).first().click(),submit=()=>click('#layer [type=submit]'),close=()=>click('#layer [data-fn=close]');
 const text=()=>page.locator('#layer').innerText();
 const privateText=async()=>{const t=await text();for(const word of [...hidden,'1012379421'])assert(!t.includes(word))};
 const inspect=async (buffer,kind,share)=>{
  await click('#page [data-fn=listOpen]');
  await page.locator('#layer [type=file]').setInputFiles({name:'연습.xlsx',buffer,mimeType:'application/octet-stream'});
  await submit();const grant=page.locator('#layer [name=share]');await grant.waitFor();assert(!await grant.isChecked());
  if(kind==='prayer'){
   assert.match(await text(),/입금과 취소/);assert.match(await text(),/금액 대조 필요/);
   await privateText();
  }
  if(kind==='spirit'){assert.match(await text(),/복위명이 없는/);await privateText()}
  if(share)await grant.check();await page.check('#layer [type=checkbox][required]');await submit();
  await page.locator('#referenceStatus').waitFor()
 };
 await inspect(list,'people',false);await close();
 await inspect(prayer,'prayer',true);
 const input=page.locator('#field-query');
 await input.fill('001210');await submit();await page.locator('.registerLine').waitFor();
 assert.match(await text(),/연습 법회/);assert.match(await text(),/20000/);await privateText();
 assert.equal(await page.locator('[data-list-new],[data-fn=counterPay]').count(),0);
 await page.screenshot({path:'artifacts/prayer-lookup.png'});
 await close();await inspect(spirit,'spirit',false);
 await input.fill('연습복위');await submit();await page.locator('.registerLine').waitFor();
 assert.match(await text(),/연습영가/);assert.match(await text(),/부친/);await privateText();
 await close();assert.equal(await page.locator('#page [data-fn=listClose]').count(),3);
 await click('#nav [data-go=home]');await click('.hero [data-go=counter]');
 assert.equal(await page.locator('.refCounter [data-fn=listFind]').count(),3);
 await page.setViewportSize({width:412,height:760});await page.locator('.refCounter button').filter({hasText:'기도 조회'}).click();
 await input.fill('SE000043');await submit();await page.locator('.registerLine').waitFor();
 assert.match(await text(),/금액 대조 필요/);assert(await page.locator('#layer .modalBody').evaluate(el=>el.scrollWidth<=el.clientWidth+2));
 const headers={Authorization:'Bearer '+url.hash.slice(1),'Content-Type':'application/json'};
 const state=async()=>await (await fetch(url.origin+'/api/state',{headers})).json();
 const s=await state();assert.equal(s.version,0);assert.equal(s.rows.length,0);
 const id=s.directory.other.find(d=>d.kind==='prayer').id;
 const response=await fetch(url.origin+'/api/list-close',{headers:{...headers,'X-Desk-Instance':s.instance},method:'POST',body:JSON.stringify({id})});assert(response.ok);
 await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await page.locator('#layer .modal').waitFor({state:'hidden'});
 assert.equal(await page.locator('.refCounter [data-fn=listFind]').count(),2);
 assert(!((await page.innerText('body')).includes('다른 법회')));
 console.log('PASS select three workbooks, consent per report, find by prayer receipt or memorial holder, private fields omitted, mobile cash warnings and close in another tab');
},{demo:false,entry:'--transition',width:1260,height:920});
