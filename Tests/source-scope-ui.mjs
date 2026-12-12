import {launch} from './run.mjs';
import assert from 'node:assert/strict';
const sql=`INSERT INTO sindo1(mcode,daeju) VALUES ('A01','연습대주');
INSERT INTO suib(mcode,num,nalja,keum,suji) VALUES ('A01',15,'20260312',10000,'1'),('A01',16,'2025-04-06',22000,'2');
INSERT INTO haengsa(mcode,num,hnum,hcode,misu,keum,s_date) VALUES ('A01',2,1,'8',5000,30000,'20240101');`;
await launch(async page=>{
 const click=s=>page.locator(s).first().click();
 const file=async scope=>{
  await click('.bridgeFlow [data-fn=bridgeFile]');
  await page.locator('input[type=file]').setInputFiles({name:'backup_연습.sql',mimeType:'text/plain',buffer:Buffer.from(sql)});
  const match=page.locator('#layer [type=checkbox][required]');if(await match.count())await match.check();
  await page.selectOption('#field-scope',scope)
 };
 const apply=async()=>{
  await page.check('#layer [name=verified]');await click('#layer [type=submit]');
  await page.locator('#layer .modal').waitFor({state:'hidden'})
 };
 await file('desk');assert(await page.isHidden('#field-scopeYear'));await click('#layer [type=submit]');
 const proof=page.locator('.proofNumbers');await proof.waitFor();
 assert.match(await proof.innerText(),/창구 우선/);assert.match(await proof.innerText(),/5,000원/);assert.doesNotMatch(await proof.innerText(),/구분된 수입/);
 await apply();await file('year');
 await page.fill('#field-scopeYear','2025');await click('#layer [type=submit]');
 await proof.waitFor();assert.match(await proof.innerText(),/2025년/);assert.match(await proof.innerText(),/22,000원/);assert.doesNotMatch(await proof.innerText(),/10,000원/);
 await apply();assert.match(await page.locator('.bridgeStatus').innerText(),/2025년/);
 await click('.bridgeFlow [data-fn=bridgeConnect]');
 assert.equal(await page.inputValue('#field-scopeYear'),'2025');
 await page.selectOption('#field-scope','all');assert(await page.isDisabled('#field-scopeYear'));
 console.log('PASS browser archive scope, partial totals visibly labelled, chosen year saved for live read and disabled when switched to full');
},{demo:false,entry:'--transition'});
