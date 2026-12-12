// Deliberate real-clock integration test; allow up to 13 minutes.
import {withMaria} from './maria-fixture.mjs';
import {deskTest,temp} from './fixture.mjs';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
async function until(fn){
 const end=Date.now()+385000;
 while(Date.now()<end){if(await fn())return;await wait(4000)}
 throw Error('Periodic check did not complete');
}
await withMaria(async({seed,query})=>{
 const folder=temp('periodic-');seed(folder);
 await deskTest(async({api})=>{
  const preview=await api('bridge/preview',{installed:true,localPlain:true,scope:'people'});
  await api('bridge/apply',{ticket:preview.ticket,remember:true,minutes:2},400);
  await api('bridge/apply',{ticket:preview.ticket,remember:true,minutes:5});
  assert.equal((await api('status')).bridgeOptions.minutes,5);
 },{folder});
 await deskTest(async({api,state,save})=>{
  const options=async()=>(await api('status')).bridgeOptions;
  assert.equal((await options()).minutes,5);
  query("UPDATE sindo2 SET birum='첫 자동 반영' WHERE rcode='01';");
  const member=async()=> (await state()).rows.find(r=>r.external==='sindo:001/01');
  console.log(new Date().toISOString(),'Waiting on opted-in 5 minute refresh after restart');
  await until(async()=> (await member()).dharma==='첫 자동 반영');
  assert.equal((await options()).minutes,5);
  console.log(new Date().toISOString(),'PASS first scheduled change, checking simultaneous edits');
  await save({...await member(),note:'로컬 변경'});
  query("UPDATE sindo2 SET bigo='서버 변경' WHERE rcode='01';");
  await until(async()=>!!(await options()).issue);
  assert.equal((await options()).minutes,0);
  assert.equal((await member()).note,'로컬 변경');
  assert.equal(query("SELECT bigo FROM sindo2 WHERE rcode='01';"),'서버 변경');
  // No manual pause. The conflict itself must turn off automatic refresh across restarts.
  console.log(new Date().toISOString(),'PASS automatic pause when local and source records diverge');
 },{folder});
 await deskTest(async({api})=>{
  assert.equal((await api('status')).bridgeOptions.minutes,0);
  assert.equal((await api('bridge/refresh',{})).held,1);
  await api('bridge/forget',{});
  console.log('PASS paused state persisted, manual reconciliation available');
 },{folder});
});
