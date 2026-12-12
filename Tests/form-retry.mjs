import {launch} from './run.mjs';
import {deskTest} from './fixture.mjs';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';

let connection,token,folder;
await launch(async (page,errors,root,url)=>{
 folder=root;connection=url.origin;token=url.hash.slice(1);
 const headers={Authorization:'Bearer '+token};
 const state=async()=>await (await fetch(connection+'/api/state',{headers})).json();
 const status=async()=>await (await fetch(connection+'/api/status',{headers})).json();
 const click=q=>page.locator(q).first().click();
 const title=t=>page.locator('#window-title').filter({hasText:t}).waitFor();
 const verify=async(send,type,amount,restart)=>{
  const count=(await state()).version;
  await click('#nav [data-go=ledger]');
  await click('#page [data-fn=new][data-arg='+type+']');
  await page.fill('#field-name',type==='income'?'모의 입금':'모의 지출');await page.fill('#field-amount',String(amount));
  await page.route('**/api/save',async route=>{
   const marker=(await status()).counterWatch;
   assert(marker?.pending);assert.equal(marker.nonce,route.request().postDataJSON().nonce);
   if(send){const saved=await route.fetch();assert(saved.ok())}
   await route.fulfill({status:503,contentType:'application/json',body:'{}'})
  },{times:1});
  await click('#record [type=submit]');await title('저장 확인 필요');
  const error=errors.findIndex(x=>x.includes('503'));if(error>=0)errors.splice(error,1);
  assert.equal(await page.locator('#record').count(),0);
  const marker=(await status()).counterWatch;assert(marker.pending);assert(!JSON.stringify(marker).includes('모의'));
  if(restart){await page.reload();await page.locator('#counterWatchBanner').waitFor();await click('#counterWatchBanner [data-fn=lastCounter]')}
  else await click('#layer [data-fn=lastCounter]');
  if(send){
   const proof=page.locator('#lastCounterProof');await proof.waitFor();
   const text=await proof.innerText();
   assert(text.includes(amount.toLocaleString('ko-KR')+'원'));assert(text.includes(type==='income'?'받은 금액':'지출 금액'));
   await click('#acknowledgeCounter')
  }else{
   await page.locator('#counterUnresolved').waitFor();await page.check('[name=manualReview]');
   await click('#utility [type=submit]')
  }
  await page.locator('#counterWatchBanner').waitFor({state:'hidden'});
  assert.equal((await state()).version,count+(send?1:0));
  assert(!(await status()).counterWatch?.pending)
 };
 await verify(true,'income',23000,true);
 await verify(true,'expense',40000,false);
 await verify(false,'income',88000,true);
 const working=await state();assert.equal(working.rows.length,2);
 assert.equal(working.rows.filter(x=>x.flow==='out').length,1);
 const file=path.join(root,'book.kdb');
 const result=await fetch(connection+'/api/backup',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({password:'TEST-xxxx-yyyy'})});
 assert(result.ok);fs.writeFileSync(file,new Uint8Array(await result.arrayBuffer()));
 console.log('PASS dropped replies in the full income and expense forms, including a browser reload and loss before sending. Confirmation reads the original amount and never repeats it.');
},{demo:false,width:1280,height:800});
await deskTest(async d=>{
 const parts=new FormData();
 parts.append('file',new Blob([fs.readFileSync(path.join(folder,'book.kdb'))]),'test.kdb');parts.append('password','TEST-xxxx-yyyy');
 assert.equal((await d.api('restore',parts)).counterProofs,2);
 parts.set('confirm','yes');await d.api('restore',parts);
 assert.equal((await d.state()).rows.length,2)
});
console.log('PASS standard incoming and outgoing confirmation history validated on portable restore.');
