import {deskTest,temp,upload} from './fixture.mjs';
import {launch} from './run.mjs';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';

const folder=temp('dated-');
const sql=(date,note='새 주소',name='templeDB')=>`-- MySQL dump 10.13
USE ${name};
INSERT INTO sindo1(mcode,daeju,juso) VALUES ('0001','연습해주','${note}');
${date?'-- Dump completed on '+date:''}
`;
const first='2026-12-12 06:40:00',old='2026-12-09 08:30:00';
await deskTest(async({api,state})=>{
 const read=(contents,status=200)=>api('bridge/file',upload(contents,'backup_오늘.sql'),status);
 const preview=await read(sql(first));
 assert.equal(preview.dumpedAt,first);assert.equal(preview.reviewDate,false);
 assert(!JSON.stringify(preview).includes('templeDB'));
 await api('bridge/apply',{ticket:preview.ticket});
 const copy=await state();assert.equal(copy.bridge.dumpedAt,first);
 assert.equal(copy.bridge.fileId,preview.fileId);
 const mixed=await read(sql(first,'다른 장부','differentDB'),409);
 assert(!JSON.stringify(mixed).includes('differentDB'));
 const stale=await read(sql(old,'오래된 주소'));
 assert(stale.earlier&&stale.reviewDate&&!stale.incomplete);assert.equal(stale.priorDate,first);
 await api('bridge/apply',{ticket:stale.ticket},409);
 assert.deepEqual(await state(),copy);
 // MariaDB dumps can pad a single-digit hour with a space.
 for(const hour of [' 0',' 4',' 8',' 9','0','4','8','9','09','10','23']){
  const raw=sql('2026-12-09 '+hour+':30:00','이전 주소').replace('MySQL dump','MariaDB dump');
  const padded=await api('bridge/file',upload(gzipSync(raw),'morning.sql.gz'));
  assert.equal(padded.dumpedAt,'2026-12-09 '+hour.trim().padStart(2,'0')+':30:00');
  assert(padded.earlier&&padded.reviewDate&&!padded.incomplete);
  await api('bridge/apply',{ticket:padded.ticket},409);
 }
 for(const bad of ['2026-02-29  4:40:00','2026-12-11 24:00:00','2026-12-11  9:60:00',
                    '2026-12-11  9:00:60','2026-12-11 04:00:00Z','2026-12-11 4:0:00']){
  const unknown=await read(sql(bad,'시각 미확인'));
  assert.equal(unknown.dumpedAt,undefined);
 }
 assert.deepEqual(await state(),copy);
 const partial=await read(sql(null,'완료표시 없음'));
 assert(partial.incomplete&&partial.reviewDate);
 await api('bridge/apply',{ticket:partial.ticket},409);
 assert.deepEqual(await state(),copy);
 await api('bridge/apply',{ticket:partial.ticket,checkedDate:true});
 assert.equal((await state()).bridge.lastDatedSource,first);
},{folder});
await deskTest(async({api,state})=>{
 const p=await api('bridge/file',upload(sql(old,'오래된 주소'),'today.sql'));
 assert(p.earlier&&p.reviewDate);
 await api('bridge/apply',{ticket:p.ticket,checkedDate:true});
 const snap=await state();
 assert.equal(snap.bridge.lastDatedSource,first);assert.equal(snap.bridge.dumpedAt,old);
 const same=await api('bridge/file',upload(sql(old,'오래된 주소'),'today.sql'));
 assert(same.earlier&&!same.reviewDate&&same.same===1);
 console.log('PASS actual SQL footer, incomplete export, different schema, explicit review and saved date after restart');
},{folder});
await launch(async page=>{
 const click=s=>page.locator(s).first().click();
 const open=async contents=>{
  await click('.bridgeFlow [data-fn=bridgeFile]');
  await page.locator('input[type=file]').setInputFiles({name:'backup_오늘.sql',mimeType:'text/plain',buffer:Buffer.from(contents)});
  const agree=page.locator('#layer input[type=checkbox][required]');
  if(await agree.count())await agree.check();
  await click('#layer [type=submit]');await page.locator('[name=verified]').waitFor();
 };
 await open(sql(first));await page.locator('[name=verified]').check();await click('#layer [type=submit]');
 await page.locator('.bridgeStatus').waitFor();assert.match(await page.locator('.bridgeStatus').innerText(),/06:40:00/);
 await open(sql(old.replace('08:',' 8:'),'오래된 주소'));
 assert.match(await page.locator('#layer').innerText(),/더 오래된 사본/);
 assert(await page.locator('[name=checkedDate]').evaluate(el=>el.required&&!el.checked));
 await page.screenshot({path:'artifacts/older.png'});
 await page.evaluate(()=>{window.print=()=>window.didPrint=true});
 await click('#printProof');
 const report=await page.locator('#paper').textContent();
 assert(report.includes(first)&&report.includes(old));assert.match(report,/더 오래된 사본/);assert(!/연습해주|오래된 주소/.test(report));
 if(process.env.PRINT_CHECK){
  await page.emulateMedia({media:'print'});
  await page.pdf({path:'artifacts/print-proof.pdf',format:'A4',printBackground:true,preferCSSPageSize:true});
  await page.emulateMedia({media:'screen'})
 }
 await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
 await page.locator('[name=verified]').check();await click('#layer [type=submit]');
 assert(await page.locator('[name=checkedDate]').isVisible());
 console.log('PASS Korea date on transition page and older-copy review before applying');
},{entry:'--transition',demo:false});
