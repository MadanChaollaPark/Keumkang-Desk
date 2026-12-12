import {launch} from './run.mjs';
import {nonce} from './fixture.mjs';
import assert from 'node:assert/strict';
await launch(async(page,errors,root,url)=>{
 const headers={Authorization:'Bearer '+url.hash.slice(1),'Content-Type':'application/json'};
 const state=async()=>await (await fetch(url.origin+'/api/state',{headers})).json();
 const blank=await state();headers['X-Desk-Instance']=blank.instance;
 const save=async row=>{
  const response=await fetch(url.origin+'/api/save',{method:'POST',headers,body:JSON.stringify({op:'save',row,nonce:nonce()})});
  assert.equal(response.status,200);return response.json()
 };
 const m=await save({kind:'member',name:'연습 보살',phone:'000-0000-5522',dharma:'명월'});
 const ev=await save({kind:'event',name:'희망 연등',category:'연등',day:blank.today,numberFrom:11,numberTo:50,amount:50000});
 const click=s=>page.locator(s).first().click(),action=k=>click('[data-fn='+k+']'),submit=()=>click('#layer button[type=submit]');
 const input=(k,v)=>page.fill('#field-'+k,v),verify=()=>page.check('#layer [name=confirmed]');
 const next=async()=>{await page.locator('.counterComplete').waitFor();await click('.counterComplete [data-fn=counterReset]');await page.locator('#counterFind').waitFor()};
 const total=async()=>{const r=(await state()).rows;return r.filter(t=>t.kind==='ledger').reduce((s,t)=>s+t.amount,0)};
 assert.equal(await page.locator('#lookup').count(),0);
 await action('refresh');await page.waitForFunction(()=>S.version===2);
 await page.keyboard.press('F2');await page.locator('#counterFind').fill('5522');
 assert.match(await page.locator('#counterMatches').innerText(),/연습 보살/);
 assert(!/000-0000-5522/.test(await page.locator('#counterMatches').innerText()));
 await page.locator('#message').waitFor({state:'hidden',timeout:5600});await page.screenshot({path:'artifacts/counter-find.png'});
 await page.press('#counterFind','ArrowDown');await page.press('#counterFind','Enter');
 await action('counterJoin');await page.selectOption('#field-quickEvent',ev.id);
 assert.equal(await page.inputValue('#field-amount'),'50000');await click('[data-quick="30000"]');
 await input('intention','평안 기원');await submit();await verify();
 assert.equal(await total(),0);await click('#counterEdit');assert.equal(await page.inputValue('#field-paid'),'30000');
 await submit();await verify();await page.screenshot({path:'artifacts/counter-check.png'});
 let attempts=0,nonceUsed;
 await page.route('**/api/work',async route=>{
  const payload=route.request().postDataJSON();
  if(payload.op!=='counter')return route.continue();
  attempts++;
  if(attempts===1){
   nonceUsed=payload.nonce;const response=await route.fetch();assert.equal(response.status(),200);
   return route.fulfill({status:503,contentType:'application/json',body:'{}'})
  }
  assert.equal(payload.nonce,nonceUsed);return route.continue()
 });
 await submit();await page.locator('#layer .alert').filter({hasText:'저장 여부'}).waitFor();
 assert.equal(await total(),30000);assert(await page.isDisabled('#counterEdit'));
 await submit();await page.locator('.counterComplete').waitFor();await page.unroute('**/api/work');
 assert.equal(attempts,2);assert.equal(await total(),30000);
 assert((await state()).rows.find(x=>x.kind==='request').link===m.id);
 assert.match(await page.locator('.counterComplete').innerText(),/20,000원/);
 assert.equal(await page.locator('.counterComplete [data-fn=print]').count(),1);
 await page.screenshot({path:'artifacts/counter-done.png'});
 const intentional=errors.findIndex(e=>e.includes('503'));if(intentional!==-1)errors.splice(intentional,1);
 await next();assert.equal(await page.inputValue('#counterFind'),'');
 await page.fill('#counterFind','ㅁㅇ');await action('counterChoose');
 await page.screenshot({path:'artifacts/counter-tasks.png'});
 await action('counterPay');await click('[data-quick=all]');await submit();await verify();await submit();await next();
 assert.equal(await total(),50000);
 await action('counterGuest');await input('guest','연습 방문자');await submit();await action('counterGift');
 await click('[data-quick="10000"]');await submit();await verify();await submit();await next();
 assert.equal(await total(),60000);
 await action('counterGuest');await input('guest','연습 방문자');await submit();await action('counterGift');
 await click('[data-quick="10000"]');await submit();await verify();await submit();
 assert.equal(await total(),60000);await page.check('[name=additional]');await submit();await next();
 assert.equal(await total(),70000);
 await action('new');await input('name','창구 신규');await submit();await page.locator('.counterName').filter({hasText:'창구 신규'}).waitFor();
 await action('counterReset');await click('#page [data-go=home]');await page.locator('.hero').waitFor();
 await page.screenshot({path:'artifacts/counter-home.png',fullPage:true});
 await click('#page [data-go=counter]');await page.locator('.counterPage').waitFor();
 for(const width of [1280,1024,880,390]){
  await page.setViewportSize({width,height:740});assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth+1))
 }
 console.log('PASS counter search, initials, edit preview, interrupted save and retry, automatic slot, outstanding payment, guest, duplicate and new member');
},{demo:false,entry:'--counter',width:1366,height:850});
