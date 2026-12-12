import {launch} from './run.mjs';
import {deskTest,launchDesk,temp} from './fixture.mjs';
import {createServer} from 'node:net';
import assert from 'node:assert/strict';
await launch(async(page,errors,root,url)=>{
 const tab=await page.context().newPage();await tab.goto(url.href);await tab.locator('.hero').waitFor();
 await page.click('#bar [data-fn=screenOptions]');await page.selectOption('#field-idleMinutes','15');
 await page.click('#utility [type=submit]');await page.locator('#utility').waitFor({state:'hidden'});
 const auth={Authorization:'Bearer '+url.hash.slice(1)};
 assert.equal((await (await fetch(url.origin+'/api/status',{headers:auth})).json()).idleMinutes,15);
 await page.click('#bar [data-fn=screenOptions]');page.once('dialog',d=>d.accept());
 await page.click('[data-fn=endSession]');await page.waitForURL('**/signed-out.html');await tab.waitForURL('**/signed-out.html');
 for(const p of [tab,page]){
  assert.equal(await p.evaluate(()=>sessionStorage.getItem('deskSession')),null);
  assert.equal(await p.locator('#shell').count(),0)
 }
 assert.equal((await fetch(url.origin+'/api/state',{headers:auth})).status,401);
 const next=await page.context().newPage();await next.goto(url.origin);await next.waitForURL('**/signed-out.html');
 console.log('PASS manual logout closed two browser views, erased local session handles and rejected former and absent authorizations');
},{demo:false});
const listen=createServer();await new Promise(ok=>listen.listen(0,'127.0.0.1',ok));
const port=listen.address().port;await new Promise(ok=>listen.close(ok));assert(port>=49152);
const options={lan:true,port,folder:temp('screen-')};
await deskTest(async({api,state})=>{
 await api('screen',{op:'set',minutes:4},400);
 await api('screen',{op:'set',minutes:5});
 await api('network',{op:'start',address:'127.0.0.1'});
 const invite=await api('network',{op:'invite',name:'공유 유지 확인'});
 const client=await launchDesk({lan:true,port});
 try{
  await client.api('network',{op:'connect',data:invite.ticket});await client.state();
  await api('screen',{op:'end'});await api('status',undefined,401);
  await client.save({kind:'member',name:'로그아웃 뒤 새 접수'});
  assert.equal((await client.state()).rows.length,1)
 }finally{await client.stop()}
},options);
await deskTest(async({api,state})=>{
 const status=await api('status');assert.equal(status.idleMinutes,5);
 assert.equal((await state()).rows[0].name,'로그아웃 뒤 새 접수');
 await api('network',{op:'stop'});console.log('PASS logout at the primary did not stop paired posting, and timer preference and new work survived restart');
},options);
