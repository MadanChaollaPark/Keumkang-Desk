import {launch} from './run.mjs';
import {deskTest} from './fixture.mjs';
import assert from 'node:assert/strict';
let id;
const seed=folder=>deskTest(async({save,state})=>{
 const m=await save({kind:'member',name:'연습 신도'});
 const r=await save({kind:'request',name:'접수 변경 확인',amount:90000,link:m.id,day:(await state()).today});
 id=r.id
},{folder});
await launch(async(page,errors,root,url)=>{
 const other=await page.context().newPage();
 other.setDefaultTimeout(6000);
 await other.goto(url.href);await other.locator('.hero').waitFor();
 const open=async p=>{
  await p.evaluate(id=>details(id),id);
  await p.locator('#layer [data-fn=pay]').click();
  assert.match(await p.locator('#record').innerText(),/90,000원/);
  await p.fill('#field-amount','10000')
 };
 await Promise.all([open(page),open(other)]);
 const submit=async p=>p.locator('#record button[type=submit]').click();
 await submit(other);await other.locator('#window-title').filter({hasText:'회계 상세'}).waitFor();
 // Refresh the current balance while an operator is still looking at an old form.
 await page.evaluate(()=>sync(true));
 await submit(page);
 await page.locator('#layer .alert:not([hidden])').waitFor();
 assert.match(await page.locator('#layer .alert').innerText(),/미납액/);
 await page.screenshot({path:'artifacts/partial-payment-guard.png'});
 const index=errors.findIndex(e=>e.includes('409'));if(index>=0)errors.splice(index,1);
 await page.reload();await page.locator('.hero').waitFor();
 assert.equal(await page.evaluate(()=>rows('ledger').length),1);
 await page.evaluate(id=>details(id),id);
 await page.locator('#layer [data-fn=edit]').click();
 assert.match(await page.locator('#paidApplicant').innerText(),/연습 신도/);
 assert.equal(await page.locator('#pick-link').count(),0);
 await page.fill('#field-note','대조 완료');await submit(page);
 await page.locator('#window-title').filter({hasText:'접수 상세'}).waitFor();
 await page.locator('#layer [data-fn=pay]').click();
 assert.match(await page.locator('#record').innerText(),/80,000원/);
 await page.fill('#field-amount','5000');await submit(page);
 await page.locator('#window-title').filter({hasText:'회계 상세'}).waitFor();
 assert.equal(await page.evaluate(id=>balance(find(id)),id),75000);await other.close();
 console.log('PASS overlapping forms held stale partial payment despite a background refresh. Payee was locked, note stayed editable, reopened payment used new balance.')
},{seed,demo:false,width:1240,height:810});
