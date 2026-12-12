// By default, give the browser a stale copy of yesterday's working date.
// --midnight runs a real Asia/Seoul midnight transition without changing the PC.
import {launch} from './run.mjs';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';

const real=process.argv.includes('--midnight');
await launch(async(page,errors,root,url)=>{
 const state=async()=>await (await fetch(url.origin+'/api/state',{headers:{Authorization:'Bearer '+url.hash.slice(1)}})).json();
 const first=await state();
 const day=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+86400000*n).toISOString().slice(0,10);
 const previous=real?first.today:day(first.today,-1);
 const next=day(previous,1);
 const midnight=Date.parse(next+'T00:00:00+09:00');
 if(!real)await page.evaluate(date=>{S.today=date},previous);
 await page.click('#nav [data-go=ledger]');
 await page.click('#page [data-fn=new][data-arg=income]');
 await page.fill('#field-name','연습 날짜 경계');
 await page.fill('#field-amount','21000');
 assert.equal(await page.inputValue('#field-day'),previous);
 const submit=()=>page.click('#record [type=submit]');
 if(real){
  const ms=midnight-Date.now();
  assert(ms>2000&&ms<3600000,'Start this check during the last hour of the Korean day');
  console.log(new Date().toISOString(),'Watching an open form through the Korean date change',previous,'->',next);
  await wait(ms+1200)
 }
 assert.equal((await state()).today,next);
 await submit();
 await page.locator('#dayReview').waitFor();
 assert.equal((await state()).version,0);
 const i=errors.findIndex(x=>x.includes('412'));if(i>=0)errors.splice(i,1);
 assert.equal(await page.inputValue('#field-day'),previous,'never silently change the entered date');
 assert.equal(await page.inputValue('#field-name'),'연습 날짜 경계');
 assert((await page.locator('#dayReview').innerText()).includes(next));
 await submit();assert.equal((await state()).version,0);
 await page.click('#useCurrentDay');assert.equal(await page.inputValue('#field-day'),next);
 await page.check('#confirmWorkingDay');await submit();
 await page.locator('#window-title').filter({hasText:'회계 상세'}).waitFor();
 const result=await state();
 assert.equal(result.rows.length,1);assert.equal(result.rows[0].day,next);assert.equal(result.rows[0].amount,21000);
 console.log('PASS',real?'live midnight':'stale day','submission refused, amount preserved, a deliberate date check required and one payment recorded',previous,'to',next);
},{demo:false,width:1250,height:760});
