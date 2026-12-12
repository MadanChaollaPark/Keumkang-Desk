import assert from 'node:assert/strict';
import {deskTest,temp} from './fixture.mjs';
import {launch} from './run.mjs';
import {createServer} from 'node:net';
const s=createServer();await new Promise(ok=>s.listen(0,'127.0.0.1',ok));
const port=s.address().port;await new Promise(ok=>s.close(ok));assert(port>=49152);
const main='127.0.0.1',other='127.0.0.2',opts={lan:true,port};
await deskTest(async ({api,state,save})=>{
 const move=(desk,address,status=200)=>desk.api('network',{op:'move',address},status);
 const start=address=>api('network',{op:'start',address});
 await save({kind:'member',name:'가상 주PC 신도'});
 const original=await state();
 const stop=()=>api('network',{op:'stop'});
 await start(main);
 await api('network',{op:'move',address:main},400);
 const invitation=await api('network',{op:'invite',name:'조회 창구',viewOnly:true});
 const local=temp('relocated-');
 await deskTest(async desk=>{
  await desk.api('network',{op:'connect',data:invitation.ticket});await desk.state();
  for(const value of ['example.invalid','127.0.0.1:999','127.1','192.168.1.1','127.0.0.3','127.0.0.1/','::1'])await move(desk,value,400);
  await deskTest(async stranger=>{
   await stranger.api('network',{op:'start',address:other});
   await move(desk,other,503);
   assert.equal((await desk.api('status')).network.address,main);
   assert.equal((await desk.state()).instance,original.instance)
  },opts);
  await stop();await start(other);
  const change=await move(desk,other);
  assert.equal(change.address,other);assert.equal(change.viewOnly,true);
  assert.equal((await desk.state()).instance,original.instance);
  await desk.save({kind:'member',name:'조회 테스트'},{},403);
 },{...opts,folder:local});
 await deskTest(async desk=>{
  const status=await desk.api('status');
  assert.equal(status.network.address,other);assert.equal(status.network.viewOnly,true);
  assert.equal((await desk.state()).instance,original.instance);
 },{...opts,folder:local});
 console.log('PASS new private host address tested on loopback, wrong host refused, same pinned identity accepted, saved address and read-only role after restart');
 await stop();await start(main);
 const invitation2=await api('network',{op:'invite',name:'접수 05'});
 const prepare=async folder=>{
  await deskTest(async desk=>{await desk.api('network',{op:'connect',data:invitation2.ticket})},{...opts,folder});
  await stop()
 };
 await launch(async (page,errors)=>{
  const click=sel=>page.locator(sel).first().click();
  assert(!await page.locator('#lookup').count());
  await page.screenshot({path:'artifacts/offline.png'});
  assert.match(await page.locator('.offlineDesk').innerText(),/다른 장부에 다시 입력하지 마세요/);
  await click('.offlineDesk [data-fn=blankForms]');await page.locator('#field-seats').waitFor();
  await click('#layer [data-fn=close]');
  await start(main);
  await page.locator('#counterFind').waitFor({timeout:18000});
  await page.fill('#counterFind','가상');assert.match(await page.locator('#counterMatches').innerText(),/주PC 신도/);
  await page.locator('#counterFind').blur();
  await stop();await start(other);
  await page.locator('.offlineDesk').waitFor({timeout:22000});
  assert(!await page.locator('#lookup').count());
  await click('.offlineDesk [data-fn=moveHost]');
  await page.fill('#field-address',other);
  await click('#layer [type=submit]');await page.locator('#counterFind').waitFor({timeout:12000});
  assert.match(await page.locator('.counterTop').innerText(),/접수 05/);
  await page.fill('#counterFind','가상');assert.match(await page.locator('#counterMatches').innerText(),/주PC 신도/);
  for(let i=errors.length-1;i>=0;i--)if(errors[i].includes('503'))errors.splice(i,1);
  assert.deepEqual(await state(),original);
  console.log('PASS disconnected at startup, local emergency sheet, automatic recovery into simple counter, later outage and address change without re-pairing');
 },{...opts,entry:'--counter',demo:false,offline:true,seed:prepare});
},opts);
