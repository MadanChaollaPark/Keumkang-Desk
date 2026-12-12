import assert from 'node:assert/strict';
import {launch} from './run.mjs';
import {nonce} from './fixture.mjs';
await launch(async(page,errors,root,url)=>{
 const headers={Authorization:'Bearer '+url.hash.slice(1)},state=async()=>await (await fetch(url.origin+'/api/state',{headers})).json();
 const click=selector=>page.locator(selector).first().click();
 const open=async()=>{
  await click('#page [data-fn=new][data-arg=income]');
  await page.fill('#field-name','일일 보시');await page.fill('#field-amount','32500')
 };
 const submit=()=>click('#record [type=submit]');
 await click('#nav [data-go=ledger]');await open();await submit();
 await page.locator('#window-title').filter({hasText:'회계 상세'}).waitFor();await click('#layer [data-fn=close]');
 const first=await state(),entry=first.rows.find(x=>x.kind==='ledger');
 await open();
 let warning;
 page.once('dialog',async d=>{warning=d.message();await d.dismiss()});await submit();
 await page.locator('#record [type=submit]:enabled').waitFor();
 assert(warning.includes(entry.code)&&warning.includes('32,500원'));assert.equal((await state()).version,first.version);
 const competing=async()=>{
  const res=await fetch(url.origin+'/api/save',{method:'POST',headers:{...headers,'Content-Type':'application/json','X-Desk-Instance':first.instance},
   body:JSON.stringify({op:'save',nonce:nonce(),similarRev:entry.rev,row:{kind:'ledger',flow:'in',name:entry.name,amount:32500,day:first.today}})});
  assert(res.ok)
 };
 page.once('dialog',async d=>{await competing();await d.accept()});
 const conflict=page.waitForResponse(res=>res.url().endsWith('/api/save')&&res.status()===409);
 await submit();await conflict;await page.locator('#record .alert').filter({hasText:'기존 내역'}).waitFor();
 assert.equal((await state()).rows.length,2);assert.equal(await page.inputValue('#field-amount'),'32500');
 if(errors.length===1&&errors[0].includes('409'))errors.shift();
 page.once('dialog',async d=>{warning=d.message();await d.accept()});await submit();
 await page.locator('#window-title').filter({hasText:'회계 상세'}).waitFor();
 assert(warning.includes('2건'));assert.equal((await state()).rows.length,3);
 console.log('PASS standard income form displays prior number and amount. Cancelling preserves the form. A second desk posting during review prevents a stale confirmation.')
},{demo:false,width:1250,height:800});
