import {launchDesk,deskTest,nonce,upload} from './fixture.mjs';
import {launch} from './run.mjs';
import {testPort} from './loopback.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const options={lan:true,port:await testPort(0)},password=nonce(),network={op:'start',address:'127.0.0.1'};
const risk='개인정보미전송';
const tagsOf=entries=>entries.map(x=>x.tag);
const hits=(desk,tags,status=200)=>desk.api('check-receipts',{tags},status);
const read=(d,day)=>d.api('desk-receipts',{day});
const pair=async(c,h)=>{const t=await h.api('network',{op:'invite',name:'모의창구',counterOnly:true,maskContacts:true});await c.api('network',{op:'connect',data:t.ticket});return c.state()};
const mark=(d,op,key,code,status=200)=>d.api('counter-watch',{op,nonce:key,code},status);
const proofs=[];
let saved,late,day,old,host,finalRows,oldLocal;
try{
 const seed=async folder=>{
  const source=await launchDesk(options);
  let backup;
  try{
   await source.api('network',network);
   await deskTest(async d=>{
    const state=await pair(d,source);
    old=state.instance;day=state.today;
    const post=async(n,amount)=>{
     const receipt=nonce();
     const action={mode:'gift',nonce:receipt,guest:risk+n,category:'시주',day,method:'현금',amount,name:'확인'};
     await mark(d,'begin',receipt);
     const debit=await d.command('counter',action);
     if(n===0){
      await mark(d,'confirmed',receipt,'상태오류',400);
      assert((await d.api('status')).counterWatch.pending);
      assert.equal((await read(d,day)).entries.length,0)
     }
     await mark(d,'confirmed',receipt,debit.code);await mark(d,'confirmed',receipt,debit.code);
     assert((await d.command('counter',action)).repeated);
     proofs.push(receipt);return debit
    };
    saved=await post(0,31234);
    const first=await read(d,day);
    assert.equal(first.entries.length,1);assert.equal(first.entries[0].code,saved.code);
    assert.equal((await hits(d,tagsOf(first.entries))).results[0].received,31234);
    const cancel=await post(1,823);
    const row=(await source.state()).rows.find(x=>x.id===cancel.id);
    await source.api('save',{op:'void',row,nonce:nonce(),reason:'중단 테스트'});
    backup=await source.api('backup',{password},200,true);
    late=await post(2,76234);await post(3,456);
    oldLocal=await read(d,day);assert.equal(oldLocal.entries.length,4);
    const localText=JSON.stringify(oldLocal);
    for(const word of [old,risk,...proofs])assert(!localText.includes(word));
    for(const e of oldLocal.entries)assert.deepEqual(Object.keys(e).sort(),['at','book','code','tag']);
    assert.deepEqual(tagsOf(oldLocal.entries),proofs.map(key=>createHash('sha256').update('haeju-counter-v1|'+old+'|'+key).digest('hex').toUpperCase()));
    const check=await hits(d,tagsOf(oldLocal.entries));
    assert.deepEqual(check.results.map(r=>r.found),[true,true,true,true]);
    assert(check.results[1].cancelled);assert.equal(check.results[2].received,76234);
    await d.api('desk-receipts',{day:'12-14'},400);
    assert.equal((await read(d,'1900-02-28')).entries.length,0);
    for(const t of [[],['wrong'],[oldLocal.entries[0].tag,oldLocal.entries[0].tag],Array(251).fill('A'.repeat(64))])
     await hits(d,t,400);
    assert.equal((await read(source,day)).entries.length,0)
   },{...options,folder});
  }finally{await source.stop()}
  host=await launchDesk(options);
  await host.api('restore',upload(backup,'earlier.kdb',{password,confirm:'yes'}));
  await host.state();
  assert.equal((await read(host,day)).entries.length,0);
  const fresh=await host.save({kind:'ledger',name:'다른 수입',day,flow:'in',guest:'연습',amount:1111,method:'현금'});
  assert.equal(fresh.code,late.code,'recovery should reuse a number from the unbacked-up period');
  await host.api('network',network);
  await deskTest(async c=>{
   assert.deepEqual(await read(c,day),oldLocal);
   await c.api('network',{op:'disconnect'});
   const state=await pair(c,host);assert.notEqual(state.instance,old);
   const matches=await hits(c,tagsOf(oldLocal.entries));
   assert.deepEqual(matches.results.map(p=>p.found),[true,true,false,false]);
   assert(matches.results[1].cancelled);
   assert.equal(matches.results[0].received,31234);
   assert(!JSON.stringify(matches).includes(risk));assert.deepEqual(matches.results[2],{found:false});
   finalRows=(await host.state()).rows
  },{...options,folder,offline:true})
 };
 await launch(async(page,errors,root,url)=>{
  const seen=[];const headers={Authorization:'Bearer '+url.hash.slice(1)};
  page.on('request',r=>{if(r.url().endsWith('/api/check-receipts'))seen.push(r.postDataJSON())});
  const click=s=>page.locator(s).first().click(),act=k=>click('[data-fn='+k+']');
  await act('paperMenu');await act('trail');await click('#utility [type=submit]');
  const output=page.locator('#trailReport');await page.locator('#trailRows').waitFor();
  const report=await output.innerText();
  assert.match(report,/일치 1건.*취소 있음 1건.*확인 필요 2건/);
  assert.match(report,/같은 번호 · 확인 필요/);assert.match(report,/확인 안 됨/);assert.match(report,/31,234원/);
  assert(!report.includes('1,111원'));assert(!report.includes(risk));
  assert.deepEqual(seen,[{tags:tagsOf(oldLocal.entries)}]);
  await page.screenshot({path:'artifacts/trail-report.png'});
  await page.evaluate(()=>{window.print=()=>{}});
  await click('#trailPrint');assert.match(await page.locator('#paper').textContent(),/같은 번호 · 확인 필요/);
  await page.fill('#field-trailDay','2020-01-01');await click('#utility [type=submit]');
  await page.getByText('이 날짜에 남은 저장 확인 정보가 없습니다.').waitFor();
  assert.equal(seen.length,1);
  const res=await fetch(url.origin+'/api/state',{headers});assert.equal((await res.json()).rows.length,finalRows.length);
  assert.deepEqual((await host.state()).rows,finalRows);
  console.log('PASS confirmed four, restored two, cancelled one, reused a receipt number and found both missing. Nothing re-posted. Only digests sent, printable report, no personal details.')
 },{...options,demo:false,entry:'--counter',seed,width:1160,height:865})
}finally{if(host)await host.stop()}
await launch(async(page,errors,root,url)=>{
 const click=s=>page.locator(s).first().click(),act=k=>click('[data-fn='+k+']');
 await act('counterGuest');await page.fill('#field-guest','입금연습');await click('#layer [type=submit]');
 await act('counterGift');await click('[data-quick="10000"]');await click('#layer [type=submit]');
 await page.check('#layer [name=confirmed]');await click('#layer [type=submit]');
 await page.locator('.counterComplete').waitFor();await act('counterReset');
 await act('lastCounter');await act('trail');await click('#utility [type=submit]');
 await page.locator('#trailRows').waitFor();
 assert.match(await page.locator('#trailTotals').innerText(),/일치 1건/);
 assert.match(await page.locator('#trailRows').innerText(),/10,000원/);
 console.log('PASS new browser payment captured automatically, one confirmation despite reopening current receipt')
},{demo:false,entry:'--counter'})
