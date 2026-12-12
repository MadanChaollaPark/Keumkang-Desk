// Run both routes from a declined connection through a second desk's payment.
// Only the generated SQL, certificates, profiles and loopback servers are used.
import {withMaria} from './maria-fixture.mjs';
import {launch} from './run.mjs';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import {gzipSync} from 'node:zlib';

const alternate=process.env.HAEJU_ALT_DESK;
assert(alternate,'Set HAEJU_ALT_DESK to the other Windows release');
const opts={lan:true,demo:false,width:1366,height:900};
const action=(page,button)=>page.locator('[data-fn="'+button+'"]').first().click();
const submit=page=>page.locator('#layer button[type=submit]').click();
const waitClosed=page=>page.locator('#layer .modal').waitFor({state:'hidden'});
const picture=async(page,selector,name)=>{
 const area=page.locator(selector).first();
 await area.waitFor();
 await area.screenshot({path:'artifacts/transition-'+name+'.png',animations:'disabled'});
};
function snapshot(db){
 return ['sindo1','sindo2','youngga','hmaster','haengsa','suib','outside_scope']
  .map(t=>db.query('SELECT * FROM '+t+(t==='sindo2'?' ORDER BY 1,2;':' ORDER BY 1;'),true));
}
async function lookup(page){
 await page.fill('#counterFind','0101');
 await page.locator('#counterMatches button').filter({hasText:'연습구름'}).first().click();
 await page.locator('.counterSource').waitFor();
 assert.match(await page.locator('.counterSource').innerText(),/4,000원/);
 await action(page,'previousCounter');
 const review=await page.locator('.counterPrior').innerText();
 assert.match(review,/6,000원/);
 assert.match(review,/4,000원/);
}
async function exercise(legacy,protectedSource){
 const route=protectedSource?'tls':'sql';
 const db=protectedSource||legacy;
 const before=snapshot(legacy);
 if(protectedSource)assert.deepEqual(snapshot(protectedSource),before);
 await launch(async(page,errors,root,url)=>{
  page.setDefaultTimeout(15000);
  const headers={Authorization:'Bearer '+url.hash.slice(1)};
  async function api(target,body){
   const init=body?{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)}:{headers};
   const r=await fetch(url.origin+'/api/'+target,init);
   assert.equal(r.status,200,target);
   return r.json();
  }
  const book=()=>api('state');
  const cash=async()=>(await book()).rows.filter(r=>r.kind==='ledger').map(r=>r.amount);
  headers['X-Desk-Instance']=(await book()).instance;
  assert.equal((await book()).rows.length,0);
  await picture(page,'.bridgeFlow',route+'-entry');
  // Use the settings of the old server only for a compatibility check.
  await action(page,'checkInstalled');
  await page.locator('#layer').getByText(/TLS.*제공하지/).waitFor();
  assert.equal((await book()).rows.length,0);
  assert(!(await page.locator('#layer').innerText()).includes(legacy.client.password));
  await picture(page,'#layer .modal',route+'-declined');
  let expectedDate;
  if(protectedSource){
   await page.click('#layer footer [data-fn=bridgeConnect]');
   await page.selectOption('#field-source','manual');
   for(const k of ['server','port','database','user','password'])await page.fill('#field-'+k,String(db.client[k]));
   await page.click('.advanced summary');
   await page.fill('#field-pin',db.pin);
   await page.click('#checkSourceForm');
   await page.locator('#sourceResult').getByText(/인식한 표.*6개/).first().waitFor();
   assert.match(await page.locator('#sourceResult').innerText(),/지문 확인/);
   await picture(page,'#sourceResult',route+'-check');
  }else{
   await page.click('#layer [data-fn=bridgeFile]');
   const backup=legacy.dump(true);
   const stamp=/-- Dump completed on (\d{4}-\d\d-\d\d) +([0-9]{1,2}:[0-9]{2}:[0-9]{2})\s*$/.exec(backup.toString());
   assert(stamp,'Use a complete test dump with a completion timestamp');
   expectedDate=stamp[1]+' '+stamp[2].padStart(8,'0');
   const file={name:'training.sql.gz',mimeType:'application/gzip',buffer:gzipSync(backup)};
   await page.locator('#layer input[type=file]').setInputFiles(file);
   await picture(page,'#layer .modal',route+'-choose');
  }
  assert.equal((await book()).rows.length,0);
  await submit(page);
  await page.locator('#layer [name=verified]').waitFor();
  assert.equal(await page.isChecked('#layer [name=verified]'),false);
  if(expectedDate)assert((await page.locator('#layer').innerText()).includes(expectedDate));
  await page.fill('[name=proofTerm]','연습바다');
  await page.click('#findProof');
  await page.locator('.proofHit').filter({hasText:'연습바다'}).first().waitFor();
  await page.fill('[name=proofTerm]','연습구름');
  await page.click('#findProof');
  await page.locator('.proofHit').first().waitFor();
  assert.match(await page.locator('.proofHit').first().innerText(),/연습구름/);
  assert.match(await page.locator('.proofNumbers').innerText(),/2026-12-11/);
  await picture(page,'.proofHit',route+'-household');
  await picture(page,'.proofNumbers',route+'-numbers');
  assert.equal(await page.inputValue('#proofDay'),'2026-12-11');
  await page.fill('#proofAmount','4000');await page.click('#inspectDay');
  await page.locator('#proofDayResult').getByText(/찾지 못했습니다/).first().waitFor();
  await page.fill('#proofAmount','6000');await page.click('#inspectDay');
  await page.locator('#proofDayResult tbody tr').first().waitFor();
  const hit=page.locator('#proofDayResult tbody');
  assert.equal(await hit.locator('tr').count(),1);
  assert.match(await hit.innerText(),/수입.*A1.*현금.*6,000/);
  await picture(page,'#proofDayResult',route+'-receipt');
  assert.equal((await book()).rows.length,0);
  await page.check('#layer [name=verified]');
  await submit(page);await waitClosed(page);
  assert.equal((await book()).rows.length,7);
  if(expectedDate)assert.equal((await book()).bridge.dumpedAt,expectedDate);
  assert.deepEqual(await cash(),[]);
  assert(!fs.existsSync(path.join(root,'source.dpapi')));

  // Only the primary can approve the old balance. Only new cash should post.
  await api('network',{op:'start',address:'127.0.0.1'});
  const {ticket}=await api('network',{op:'invite',counterOnly:true,name:'연습 창구 02'});
  await action(page,'refresh');
  await page.waitForFunction(()=>S.bridge&&rows('member').length===3&&!document.querySelector('[data-fn=refresh]').disabled);
  await page.click('#nav [data-go=home]');
  await page.click('.hero [data-go=counter]');
  await lookup(page);
  assert.equal(await page.locator('.counterPrior [data-fn=carry]').count(),1);
  await picture(page,'.counterPrior',route+'-primary');
  await launch(async desk=>{
   desk.setDefaultTimeout(15000);
   await desk.locator('#layer [name=file]').setInputFiles({name:'desk02.kdesk',mimeType:'application/json',buffer:Buffer.from(ticket)});
   await desk.check('#layer [type=checkbox]');await submit(desk);
   await lookup(desk);
   assert.equal(await desk.locator('[data-fn=carry]').count(),0);
   assert.match(await desk.locator('.counterPrior').innerText(),/담당자/);
   const visible=await desk.locator('body').innerText();
   for(const item of ['010-0000-0101','연습동 1',db.client.password,db.client.user,legacy.client.password])assert(!visible.includes(item));
   await picture(desk,'.counterPrior',route+'-limited');
   await desk.click('#layer footer [data-fn=close]');
   await page.click('.counterPrior [data-fn=carry]');
   await picture(page,'#layer .modal',route+'-carry');
   await page.check('#layer [type=checkbox]');await submit(page);
   await page.locator('[data-fn=counterPay]').waitFor();
   assert.deepEqual(await cash(),[]);
   await action(desk,'refresh');
   await desk.locator('[data-fn=counterPay]').waitFor();
   assert.match(await desk.locator('.counterDue').innerText(),/금강 이월/);
   await action(desk,'counterPay');
   await desk.click('[data-quick=all]');await submit(desk);
   const info=await desk.locator('.counterCheck').innerText();
   assert.match(info,/6,000원/);assert.match(info,/4,000원/);
   await picture(desk,'.counterCheck',route+'-check-payment');
   await desk.check('[name=confirmed]');await submit(desk);
   await desk.locator('.counterComplete').waitFor();
   await picture(desk,'.counterComplete',route+'-paid');
   assert.deepEqual(await cash(),[4000]);
   await action(page,'refresh');
   await page.locator('.counterDue [data-fn=counterPay]').waitFor({state:'hidden'});
   assert.deepEqual(await cash(),[4000]);
  },{...opts,entry:'--connect',exe:alternate});
  assert(!fs.existsSync(path.join(root,'source.dpapi')));
  assert.deepEqual(snapshot(legacy),before);
  if(protectedSource)assert.deepEqual(snapshot(protectedSource),before);
  console.log('PASS',route,'from declined connection to reviewed source, masked second desk, one 4000 payment, unchanged source and no saved credentials');
 },{...opts,entry:'--transition',seed:legacy.seed});
}
// The shared fixture lacks a direction code for its sample receipt. Provide a
// known cash receipt and an unrelated second household for the operator checks.
function prepare(db){
 db.query("ALTER TABLE suib ADD suji CHAR(1); UPDATE suib SET suji='1',si_gb='2',ghm='A1',nalja='2026-12-11';UPDATE haengsa SET s_date='2026-12-11';"+
  "INSERT INTO sindo1(mcode,daeju) VALUES ('002','연습바다');"+
  "INSERT INTO sindo2(mcode,rcode,irum,famiry) VALUES ('002','01','연습바다','본인');");
}
await withMaria(async legacy=>{
 prepare(legacy);
 await exercise(legacy,null);
 await withMaria(async source=>{
  prepare(source);
  await exercise(legacy,source);
 },{tls:true});
},{disableTls:true});
