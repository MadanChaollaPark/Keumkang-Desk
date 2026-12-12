import {launchDesk,deskTest,nonce,upload} from './fixture.mjs';
import {launch} from './run.mjs';
import {createServer} from 'node:net';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const probe=createServer();
await new Promise(ok=>probe.listen(0,'127.0.0.1',ok));
const port=probe.address().port;await new Promise(ok=>probe.close(ok));assert(port>=49152);
const options={lan:true,port},password=nonce(),key=nonce();
const link=async(d,host)=>{
 await host.api('network',{op:'start',address:'127.0.0.1'});
 const invite=await host.api('network',{op:'invite',name:'임시 창구 2',counterOnly:true});
 await d.api('network',{op:'connect',data:invite.ticket});return d.state()
};
let host,source,after,payment;
try{
 const seed=async folder=>{
  const original=await launchDesk(options);
  let file;
  try{
   await deskTest(async d=>{
    const s=await link(d,original);source=s.instance;
    await d.api('counter-watch',{op:'begin',nonce:key});
    const saved=await d.command('counter',{nonce:key,mode:'gift',guest:'연습 보살',category:'시주',
      day:s.today,method:'현금',name:'비상 연습',amount:37000});
    payment=saved.code;
    file=await original.api('backup',{password},200,true)
   },{...options,folder})
  }finally{await original.stop()}
  const tag=createHash('sha256').update('haeju-counter-v1|'+source+'|'+key).digest('hex');
  await deskTest(async d=>{
   await d.api('network',{op:'disconnect'});
   await deskTest(async stranger=>{
    await link(d,stranger);
    assert.equal((await d.command('lookupCounter',{nonce:key,restoreTag:tag})).found,false);
    assert((await d.api('status')).counterWatch.pending);
    await d.api('network',{op:'disconnect'})
   },options);
   await deskTest(async spare=>{
    await spare.api('restore',upload(file,'first.kdb',{password,confirm:'yes'}));
    await spare.state();
    assert.equal((await spare.command('lookupCounter',{restoreTag:tag})).code,payment);
    file=await spare.api('backup',{password},200,true)
   });
   host=await launchDesk(options);
   await host.api('restore',upload(file,'second.kdb',{password,confirm:'yes'}));
   after=await link(d,host);
   assert.notEqual(after.instance,source);
   const wrong=createHash('sha256').update('haeju-counter-v1|'+after.instance+'|'+key).digest('hex');
   assert.equal((await d.command('lookupCounter',{nonce:key,restoreTag:wrong})).found,false);
   await d.command('lookupCounter',{restoreTag:'not a reference'},400);
   assert.equal((await d.command('lookupCounter',{restoreTag:tag})).code,payment)
  },{...options,folder,offline:true})
 };
 await launch(async(page,errors,root,url)=>{
  const marker=page.locator('#counterWatchBanner');await marker.waitFor();
  let sent=0;
  await page.route('**/api/work',async r=>{
   const arg=r.request().postDataJSON();
   assert.equal(arg.op,'lookupCounter');assert.match(arg.restoreTag,/^[a-f0-9]{64}$/);
   assert(!JSON.stringify(arg).includes(key));assert(!JSON.stringify(arg).includes(source));sent++;
   return r.continue()
  });
  await marker.locator('[data-fn=lastCounter]').click();
  await page.locator('#restoredCounter').waitFor();
  assert.match(await page.locator('#lastCounterProof').innerText(),/37,000원/);
  assert((await page.locator('#lastCounterProof').innerText()).includes(payment));
  await page.screenshot({path:'artifacts/restored-counter.png'});
  await page.click('#acknowledgeCounter');await marker.waitFor({state:'hidden'});
  assert.equal(sent,1);assert.deepEqual((await host.state()).rows,after.rows);
  assert.equal((await host.state()).version,after.version);
  console.log('PASS old desk re-paired to restored primary after two transfers. Only a matching book confirms the original receipt, without sending the old operation ID or entering a payment.')
 },{...options,seed,entry:'--counter',demo:false,width:1110,height:760});
}finally{if(host)await host.stop()}
