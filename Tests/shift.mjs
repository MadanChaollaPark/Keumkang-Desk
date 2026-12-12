// Simulates only the time-limited host request. Headless apps never acquire OS power holds.
import {launchDesk,temp} from './fixture.mjs';
import {launch} from './run.mjs';
import {createServer} from 'node:net';
import assert from 'node:assert/strict';
const s=createServer();await new Promise(ok=>s.listen(0,'127.0.0.1',ok));const port=s.address().port;assert(port>=49152);
await new Promise(ok=>s.close(ok));
const net={lan:true,port},profile={folder:temp('shift-'),...net};
let host=await launchDesk(profile),client;
try{
 const request=(hours,status=200)=>host.api('shift',{hours},status);
 const mode=() => host.api('status').then(x=>x.shift);
 await request(8,403);
 assert.deepEqual(await mode(),{hours:0});
 const share=()=>host.api('network',{op:'start',address:'127.0.0.1'});
 await share();
 for(const invalid of [null,1,-1,18,120])await request(invalid,400);
 assert.deepEqual(await mode(),{hours:0});
 for(const hours of [2,4,8,12]){
  const response=await request(hours);
  assert.equal(response.hours,hours);assert.match(response.until,/^\d{4}-\d\d-\d\d \d\d:\d\d$/);
  const end=Date.parse(response.until.replace(' ','T')+':00+09:00');
  assert(Math.abs(end-Date.now()-hours*3600000)<61000);assert.deepEqual(await mode(),response)
 }
 await request(0);assert.deepEqual(await mode(),{hours:0});
 assert((await host.api('status')).network.hosting);
 await request(8);client=await launchDesk(net);
 const {ticket}=await host.api('network',{op:'invite',name:'연습 접수대'});
 await client.api('network',{op:'connect',data:ticket});await client.api('shift',{hours:0},403);
 assert.equal((await mode()).hours,8);await client.stop();
 await host.api('network',{op:'stop'});assert.deepEqual(await mode(),{hours:0});
 await share();await request(4);await host.stop();
 host=await launchDesk(profile);assert((await host.api('status')).network.hosting);
 assert.deepEqual(await mode(),{hours:0});assert.deepEqual((await host.state()).rows,[]);
 console.log('PASS isolated shift simulation, host only, durations, off by default, independent of sharing, released on stop and restart')
}finally{await client?.stop();await host.stop()}
await launch(async p=>{
 const action=k=>p.locator('[data-fn='+k+']').first().click(),submit=()=>p.click('#layer [type=submit]');
 await p.click('#nav [data-go=network]');assert.equal(await p.locator('.shiftPanel').count(),0);
 await action('startShare');await p.check('#layer [type=checkbox]');await submit();
 await action('chooseShift');await p.selectOption('#field-shiftHours','4');await submit();
 await p.locator('.shiftPanel [data-fn=stopShift]').waitFor();
 assert.match(await p.locator('.shiftPanel').innerText(),/자동 절전 방지 중/);
 await p.screenshot({path:'artifacts/shift-ongoing.png'});
 await action('stopShift');await p.locator('.shiftPanel [data-fn=chooseShift]').waitFor();
 assert.equal(await p.evaluate(()=>S.status.network.hosting),true);
 p.once('dialog',d=>d.accept());await action('stopShare');await p.locator('[data-fn=startShare]').waitFor();
 assert.equal(await p.locator('.shiftPanel').count(),0);
 console.log('PASS explicit sharing screen choice, feedback, release without disconnecting counters')
},{...net,demo:false,width:1280,height:840});
