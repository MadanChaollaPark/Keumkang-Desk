// Only temporary local servers and fictional households.
import {withMaria} from './maria-fixture.mjs';
import {launch} from './run.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

await withMaria(async({seed,client})=>{
 await launch(async(page,errors,root)=>{
  page.setDefaultTimeout(12000);
  const click=s=>page.locator(s).first().click();
  await click('[data-fn=checkInstalled]');
  await page.locator('#layer').getByText(/TLS.*제공하지/).waitFor();
  const msg=await page.locator('#layer').innerText();
  for(const x of [client.password,client.user,client.database,client.server,'연습구름','연습동'])assert(!msg.includes(x));
  assert.match(msg,/외부백업/);assert.match(msg,/엑셀 임시 조회/);
  await click('#layer [data-fn=bridgeFile]');
  await page.locator('#layer input[type=file]').waitFor();
  assert(!fs.existsSync(path.join(root,'source.dpapi')));
  console.log('PASS installed no-TLS server stopped. SQL copy offered without opening a live record');
 },{demo:false,seed,entry:'--transition',width:1060,height:720});
},{disableTls:true});

await withMaria(async({seed,client,pin,query})=>{
 const before=query('SELECT * FROM sindo2 ORDER BY rcode');
 await launch(async(page,errors,root,url)=>{
  page.setDefaultTimeout(14500);
  const click=s=>page.locator(s).first().click(),btn='#checkSourceForm';
  const output=page.locator('#sourceResult');
  const shown=async t=>output.getByText(t).first().waitFor();
  const state=async()=>await (await fetch(url.origin+'/api/state',{headers:{Authorization:'Bearer '+url.hash.slice(1)}})).json();
  const original=await state();
  await click('[data-fn=bridgeConnect]');
  await click(btn);await shown(/발급 경로/);
  await click('.advanced summary');
  await page.fill('#field-pin','A'.repeat(64));assert.equal(await output.innerText(),'');
  await click(btn);await shown(/지문이 일치하지/);
  await page.fill('#field-pin',pin);await click(btn);await shown(/지문 확인/);await shown(/인식한 표.*6개/);
  let text=await output.innerText();assert.match(text,/권한 없음/);
  for(const x of [client.password,client.user,client.database,client.server,'연습구름','연습동',pin])assert(!text.includes(x));
  query('ALTER TABLE suib CHANGE COLUMN keum old_amount INT;');
  await click(btn);await shown(/필수 열 불일치/);assert.match(await output.innerText(),/이전 회계/);
  await page.selectOption('#field-scope','people');assert.equal(await output.innerText(),'');
  await click(btn);await shown(/인식한 표.*3개/);assert(!/이전 회계/.test(await output.innerText()));
  await page.selectOption('#field-source','manual');
  for(const k of ['server','port','database','user','password'])await page.fill('#field-'+k,String(client[k]));
  await click(btn);await shown(/인식한 표.*3개/);
  // Discard a result if the operator changed the scope during the check.
  let resolve,seen;const hold=new Promise(r=>resolve=r),request=new Promise(r=>seen=r);
  await page.route('**/api/bridge/check',async route=>{seen();await hold;await route.continue()},{times:1});
  await click(btn);await request;assert(await page.locator('#utility [type=submit]').isDisabled());
  await page.selectOption('#field-scope','all');resolve();
  await page.waitForFunction(()=>!document.querySelector('#checkSourceForm').disabled);
  assert.equal(await output.innerText(),'');
  assert.deepEqual((await state()).rows,original.rows);
  assert(!fs.existsSync(path.join(root,'source.dpapi')));
  query('ALTER TABLE suib CHANGE COLUMN old_amount keum INT;');
  await click(btn);await shown(/인식한 표.*6개/);
  await click('#layer [type=submit]');await page.locator('[name=verified]').check();await click('#layer [type=submit]');
  await page.locator('#layer .modal').waitFor({state:'hidden'});
  assert.equal((await state()).rows.length,6);
  await click('[data-fn=bridgeConnect]');await page.selectOption('#field-source','manual');
  for(const k of ['server','port','database','user','password'])await page.fill('#field-'+k,k==='database'?'another_book':String(client[k]));
  await click(btn);await shown(/다른 장부/);assert.match(await output.innerText(),/접속하지 않았/);
  assert.equal((await state()).rows.length,6);assert.equal(query('SELECT * FROM sindo2 ORDER BY rcode'),before);
  console.log('PASS installed and manual TLS metadata, malformed income schema held, narrower scope, delayed check, preview then apply. Wrong source refused');
 },{demo:false,seed,entry:'--transition',width:1280,height:785});
},{tls:true});
