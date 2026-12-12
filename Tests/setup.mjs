import {launch} from './run.mjs';
import {launchDesk,temp,upload} from './fixture.mjs';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const fake=(f,name)=>fs.writeFileSync(path.join(f,'fixture.ini'),`[local]\nSERVER=shared.example.invalid\nPORT=3306\nDB=${name}\n`);
const office=temp('setup-');fake(office,'practice_one');
await launch(async page=>{
 assert.match(await page.locator('#page').innerText(),/주 PC/);
 await page.screenshot({path:'artifacts/setup.png',fullPage:true});
 await page.evaluate(()=>window.print=()=>{});await page.locator('[data-fn=printDesks]').first().click();
 assert.equal(await page.locator('#paper tbody tr').count(),20);
 assert(!((await page.locator('#paper').innerText()).includes(await page.evaluate(()=>S.today))));
 const file='artifacts/print-checklist.pdf';await page.pdf({path:file,preferCSSPageSize:true});
 if(process.env.PRINT_CHECK==='1')assert.match(execFileSync('pdfinfo',[file],{encoding:'utf8',windowsHide:true}),/Pages:\s+1/);
 await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
 await page.locator('.setupBody [data-go=bridge]').first().click();await page.locator('.bridgeFlow').waitFor();
 assert((await page.locator('[data-fn=bridgeFile]').count())>0);
 console.log('PASS --setup printable 20-seat checklist and primary transition link');
},{demo:false,entry:'--setup',width:1370,height:930});
await launch(async page=>{assert.equal(await page.locator('.bridgeFlow').count(),1);console.log('PASS --transition direct launch')},{demo:false,entry:'--transition'});
const host=await launchDesk({folder:office,lan:true});
try{
 await host.api('network',{op:'start',address:'127.0.0.1'});
 const issue=async name=>(await host.api('network',{op:'invite',name})).ticket;
 const invitation=await issue('창구 02');assert.match(JSON.parse(invitation).sourceCode,/^[A-F0-9-]{14}$/);
 await launch(async page=>{
  const fill=async()=>{
   await page.locator('#layer [name=file]').setInputFiles({name:'test.kdesk',mimeType:'application/json',buffer:Buffer.from(invitation)});
   await page.check('#layer [type=checkbox]')
  };
  await fill();let warning;
  page.once('dialog',async d=>{warning=d.message();await d.dismiss()});
  await page.click('#layer [type=submit]');await page.waitForFunction(()=>!document.querySelector('#layer [type=submit]').disabled);
  assert.match(warning,/장부 코드가 다릅니다/);assert.equal((await host.api('status')).network.waiting,1);
  page.once('dialog',d=>d.accept());
  await page.click('#layer [type=submit]');await page.locator('.hero').waitFor();
  await page.locator('#nav [data-go=network]').click();await page.locator('[data-fn=testDesk]').click();
  assert.match(await page.locator('#page').innerText(),/다름/);
  const paired=(await host.api('status')).network.peers[0];assert.equal(paired.bookCheck,'different');assert(paired.recent)
 },{demo:false,entry:'--connect',seed:f=>fake(f,'practice_other'),lan:true});
 for(const check of ['match','unknown']){
  const folder=temp('setup-');if(check==='match')fake(folder,'practice_one');
  const client=await launchDesk({folder,lan:true});
  try{
   await client.api('network',{op:'connect',data:await issue('테스트 '+check)});
   assert.equal((await client.api('status')).network.bookCheck,check);
   assert.equal((await host.api('status')).network.peers.at(-1).bookCheck,check);
  }finally{await client.stop()}
 }
 const file='INSERT INTO sindo1(mcode,daeju) VALUES (1,\'모의 가구\');';
 const probe=async installed=>{
  const p=await host.api('bridge/file',upload(file,'comparison.sql',{installed:installed?'yes':'no'}));
  await host.api('bridge/apply',{ticket:p.ticket});
  return JSON.parse(await issue('자료 확인 '+(installed?'연결':'미확인')))
 };
 const unlinked=await probe(false);assert.equal(unlinked.sourceCode,undefined);
 const linked=await probe(true);assert.equal(linked.sourceCode,JSON.parse(invitation).sourceCode);
 console.log('PASS unlinked SQL backup did not inherit an installed office code. Confirmed link supplied the expected code.');
 console.log('PASS --connect route, differing source warning before using token, recent seat and match, different or unknown indicators from local metadata only');
}finally{await host.stop()}
