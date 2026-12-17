// A single changed balance is a clean diff. Keep the old amount, suspend
// collection, and wait for a human to fetch and approve the current value.
import assert from 'node:assert/strict';
import {withMaria} from './maria-fixture.mjs';
import {launch} from './run.mjs';

await withMaria(async({seed,query})=>{
 await launch(async page=>{
  page.setDefaultTimeout(15000);
  const state=()=>page.evaluate(()=>api('state'));
  const balance=s=>s.rows.find(r=>r.category==='이전 행사');
  const submit=()=>page.click('#utility [type=submit]');
  await page.click('.hero [data-go=bridge]');
  await page.click('[data-fn=bridgeConnect]');
  await page.click('.advanced summary');await page.check('[name=localPlain]');await submit();
  await page.check('[name=remember]');await page.selectOption('#field-minutes','5');
  await page.check('[name=verified]');await submit();
  await page.locator('.bridgeLabel').filter({hasText:'자동 확인'}).waitFor();
  const initial=await state();assert.equal(balance(initial).legacyDue,4000);
  query('UPDATE haengsa SET misu=2000;');
  const notice=page.locator('#sourceCheck');
  await notice.waitFor({timeout:390000});
  assert.match(await notice.innerText(),/변경 1건/);
  const held=await state();assert(held.sourceAttention);
  assert.equal(balance(held).legacyDue,4000);assert(balance(held).sourceHeld);
  assert.deepEqual(held.bridge,initial.bridge);
  query('UPDATE haengsa SET misu=1500;');
  await page.click('[data-fn=bridgeRefresh]');
  await page.locator('[name=verified]').waitFor();
  assert.equal(balance(await state()).legacyDue,4000);
  await page.check('[name=verified]');await submit();
  await notice.waitFor({state:'detached'});
  const confirmed=await state();
  assert.equal(balance(confirmed).legacyDue,1500);assert(!balance(confirmed).sourceHeld);
  assert(!confirmed.sourceAttention);
  console.log('PASS real scheduled balance warning, collection hold and manual approval of a fresh read');
 },{demo:false,seed});
});
