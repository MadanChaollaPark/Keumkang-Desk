// Stop only the private fixture server and keep both Haeju processes running.
import {launch} from './run.mjs';
import {deskTest,upload} from './fixture.mjs';
import {withMaria} from './maria-fixture.mjs';
import assert from 'node:assert/strict';

await deskTest(async main=>{
 let backup,secret,initial,admin;
 await withMaria(async({client,pin,query,dump})=>{
  secret=[client.password,client.user,client.database,pin];
  const preview=await main.api('bridge/preview',{...client,pin});
  await main.api('bridge/apply',{ticket:preview.ticket,remember:true});
  const r=(await main.state()).rows.find(x=>x.category==='이전 행사');
  await main.command('carry',{id:r.id,rev:r.rev,amount:10000,due:4000});
  initial=await main.state();assert.equal(initial.sourceAttention,false);
  backup=dump(true);assert.equal(query('SELECT COUNT(*) FROM suib'),'1')
 },{tls:true});
 await main.api('network',{op:'start',address:'127.0.0.1'});
 const {ticket}=await main.api('network',{op:'invite',name:'창구 시범',counterOnly:true,maskContacts:true});
 await launch(async(page,errors,root,url)=>{
  page.setDefaultTimeout(12000);
  const click=s=>page.locator(s).first().click(),submit=()=>click('#layer [type=submit]');
  await page.locator('#layer [name=file]').setInputFiles({name:'example.kdesk',mimeType:'application/json',buffer:Buffer.from(ticket)});
  await page.check('#layer [type=checkbox]');await submit();
  await page.fill('#counterFind','0101');await click('#counterMatches button');
  await page.locator('[data-fn=counterPay]').waitFor();
  assert.equal(await page.locator('.sourceAttention').count(),0);
  await main.api('bridge/refresh',{},503);
  admin=await main.api('status');assert(admin.bridgeOptions.attention);
  const after=await main.state();
  assert(after.sourceAttention);
  assert.deepEqual(initial.rows,after.rows);assert.equal(initial.version,after.version);
  await click('[data-fn=refresh]');
  await page.locator('.counterSource .sourceAttention').waitFor();
  assert.match(await page.innerText('.counterSource'),/금강 갱신 확인 필요/);
  const state=async path=>(await fetch(url.origin+'/api/'+path,{headers:{Authorization:'Bearer '+url.hash.slice(1)}})).json();
  const response=await state('state?limit=2&since='+after.version+'&instance='+after.instance);
  assert(response.sourceAttention);assert.equal(response.rows.length,0);
  assert.equal((await state('status')).bridgeOptions,undefined);
  assert((await state('state')).sourceAttention);
  for(const s of secret)assert(!JSON.stringify(response).includes(s));
  await click('[data-fn=counterPay]');assert.match(await page.innerText('#layer'),/금강 갱신 확인 필요/);
  await click('[data-quick=all]');await submit();
  assert.match(await page.innerText('#layer .sourceAttention'),/원본을 대조/);
  page.once('dialog',d=>d.accept());await click('#layer [data-fn=close]');
  const file=await main.api('bridge/file',upload(backup,'backup.sql'));
  assert((await main.state()).sourceAttention,'A preview cannot clear the warning');
  await main.api('bridge/apply',{ticket:file.ticket,checkedDate:true});
  assert(!(await main.state()).sourceAttention);
  await click('[data-fn=refresh]');await page.waitForFunction(()=>S.bridge?.mode==='file'&&!S.sourceAttention);
  assert(!/금강 갱신 확인 필요/.test(await page.innerText('.counterSource')));
  await click('[data-fn=counterPay]');await click('[data-quick=all]');await submit();
  await page.check('#layer [name=confirmed]');await submit();
  await page.locator('.counterComplete').waitFor();
  const saved=(await main.state()).rows.filter(x=>x.kind==='ledger');
  assert.equal(saved.length,1);assert.equal(saved[0].amount,4000);
  console.log('PASS lost saved TLS server, masked desk sees only a flag with unchanged book version. SQL preview keeps alert, applied backup clears it and one verified balance posts')
 },{demo:false,entry:'--connect',lan:true,width:1120,height:800})
},{lan:true});
