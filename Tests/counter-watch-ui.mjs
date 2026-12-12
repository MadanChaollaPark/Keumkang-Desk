import {launch} from './run.mjs';
import assert from 'node:assert/strict';
await launch(async(page,errors,root,url)=>{
 const click=s=>page.locator(s).first().click(),action=k=>click('[data-fn='+k+']'),submit=()=>click('#layer [type=submit]');
 const headers={Authorization:'Bearer '+url.hash.slice(1)};
 const state=async()=>await (await fetch(url.origin+'/api/state',{headers})).json();
 const drop=async(paid,send)=>{
  await action('counterGuest');await page.fill('#field-guest','확인 연습');await submit();
  await action('counterGift');await click('[data-quick="'+paid+'"]');await submit();await page.check('#layer [name=confirmed]');
  await page.route('**/api/work',async route=>{
   if(send){const r=await route.fetch();assert(r.ok())}
   await route.fulfill({status:503,contentType:'application/json',body:'{}'})
  },{times:1});
  await submit();await page.locator('#layer .alert').filter({hasText:'저장 여부'}).waitFor();
  const err=errors.findIndex(e=>e.includes('503'));if(err>=0)errors.splice(err,1);
  await page.goto(url.href);
  await page.locator('#counterWatchBanner').waitFor();await action('lastCounter')
 };
 await drop(10000,true);
 const proof=page.locator('#lastCounterProof');await proof.waitFor();
 assert.match(await proof.innerText(),/10,000원/);assert.match(await proof.innerText(),/확인 연습/);
 await page.screenshot({path:'artifacts/counter-proof.png'});
 await click('#acknowledgeCounter');await page.locator('#counterWatchBanner').waitFor({state:'hidden'});
 assert.equal((await state()).rows.length,1);
 await action('lastCounter');await click('#acknowledgeCounter');await page.locator('#layer .modal').waitFor({state:'hidden'});
 await drop(30000,false);
 await page.locator('#counterUnresolved').waitFor();await submit();
 assert(await page.locator('#counterUnresolved').isVisible());
 await page.check('#layer [name=manualReview]');await submit();
 await page.locator('#counterWatchBanner').waitFor({state:'hidden'});
 assert.equal((await state()).rows.length,1);
 console.log('PASS browser loss after commit and before sending, fresh screen warning, original amount, no automatic retry, manual comparison required for unconfirmed work');
},{demo:false,entry:'--counter',width:1280,height:830});
