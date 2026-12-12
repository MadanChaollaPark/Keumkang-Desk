// Both places where an operator can open a SQL file must use the same proof and hold review.
import {launch} from './run.mjs';
import {zip} from './archive-fixture.mjs';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
const sql=`-- MySQL dump 10.13
USE training_book;
INSERT INTO sindo1(mcode,daeju) VALUES ('01','연습대주');
INSERT INTO sindo2(mcode,rcode,irum,famiry) VALUES ('01','1','연습대주','대주'),('01','2','연습가족','자녀');
INSERT INTO suib(num,mcode,nalja,suji,keum) VALUES (1,'01','2026-12-12',1,5000),(2,'01','2025-09-02',1,26000);
-- Dump completed on 2026-12-12 12:12:15
`;
await launch(async(page,errors,root,url)=>{
 const click=s=>page.locator(s).first().click(),submit=()=>click('#layer [type=submit]');
 const state=async()=>await (await fetch(url.origin+'/api/state',{headers:{Authorization:'Bearer '+url.hash.slice(1)}})).json();
 const file=(name,buffer=Buffer.from(sql))=>page.locator('#utility [type=file]').setInputFiles({name,mimeType:'application/octet-stream',buffer});
 let generic=0;
 page.on('request',request=>{if(request.url()===url.origin+'/api/import')generic++});
 const open=async()=>{
  await click('#nav [data-go=data]');await click('#page [data-fn=import]');
 };
 await open();await file('연습.SQL');
 await page.selectOption('#field-scope','year');await page.fill('#field-scopeYear','2025');
 await file('다른 명부.csv',Buffer.from('이름\n예시'));
 assert.equal(await page.locator('#field-scope').count(),0);
 await file('연습.sql');await page.selectOption('#field-scope','year');await page.fill('#field-scopeYear','2026');
 await submit();
 const proof=page.locator('.proofNumbers');await proof.waitFor();
 assert.match(await proof.innerText(),/5,000원/);assert.doesNotMatch(await proof.innerText(),/26,000원/);
 await page.fill('[name=proofTerm]','연습가족');await click('#findProof');await page.locator('.proofHit').waitFor();
 assert.match(await page.locator('.proofHit').innerText(),/연습대주/);
 await submit();assert.equal((await state()).rows.length,0);
 const accept=async()=>{
  await page.check('#layer [name=verified]');await submit();
  await page.locator('#layer .modal').waitFor({state:'hidden'});
 };
 await accept();const first=await state();assert.equal(first.rows.length,3);assert.equal(first.bridge.scope,'year-2026');
 for(const [name,data] of [['자료.SQL.GZ',gzipSync(sql)],['자료.ZIP',zip([['사본/금강.sql',sql]])]]){
  await open();await file(name,data);
  const same=page.locator('#sqlOptions [type=checkbox][required]');await same.waitFor();
  assert(!await same.isChecked());await submit();assert.equal(await proof.count(),0);
  await same.check();await page.selectOption('#field-scope','all');await submit();await proof.waitFor();
  assert.match(await proof.innerText(),/31,000원/);
  await accept();const after=await state();assert.equal(after.rows.length,4);assert.equal(after.bridge.scope,'all');
 }
 assert.equal(generic,0);
 console.log('PASS data tools require full transition proof, 2026 selection, family search, verified SQL, ZIP, GZIP, no generic route and idempotent refresh');
},{demo:false,width:1024,height:690});
