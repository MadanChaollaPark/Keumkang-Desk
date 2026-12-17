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
 query(`INSERT INTO haengsa VALUES
 ('012','001','01','17','2026-12-14','2027-12-14','1002','연습구름',10000,4000,'연습 둘'),
 ('012','001','01','18','2026-12-14','2027-12-14','1003','연습구름',10000,4000,'연습 셋');`);
 await deskTest(async({api,state,command})=>{
  const preview=await api('bridge/preview',{installed:true,localPlain:true,scope:'all'});
  await api('bridge/apply',{ticket:preview.ticket,remember:true,minutes:2},400);
  await api('bridge/apply',{ticket:preview.ticket,remember:true,minutes:5});
  assert.equal((await api('status')).bridgeOptions.minutes,5);
  for(const source of (await state()).rows.filter(x=>x.category==='이전 행사')){
   await command('carry',{id:source.id,rev:source.rev,amount:10000,due:4000})
  }
  assert.equal((await state()).rows.filter(x=>x.kind==='request').length,3);
 },{folder});
 await deskTest(async({api,state,save})=>{
  const options=async()=>(await api('status')).bridgeOptions;
  assert.equal((await options()).minutes,5);
  const before=await state();
  query("UPDATE sindo2 SET birum='확인할 법명' WHERE rcode='01';");
  query("INSERT INTO sindo2(mcode,rcode,irum,famiry) VALUES ('001','03','연습가족','자녀');");
  console.log(new Date().toISOString(),'Waiting on opted-in 5 minute check after restart');
  await until(async()=> (await options()).lastCheck?.changed);
  const checked=await options(),after=await state();
  assert.equal(checked.minutes,5);assert(checked.attention&&after.sourceAttention);
  assert.equal(checked.lastCheck.added,1);assert.equal(checked.lastCheck.updated,1);
  assert(!checked.lastCheck.conflict);assert(!JSON.stringify(checked).includes('확인할 법명'));
  assert.equal(before.version,after.version);assert.deepEqual(before.rows,after.rows);assert.deepEqual(before.bridge,after.bridge);
  assert(!(await api('copies')).some(x=>x.name.includes('-auto-')));
  console.log(new Date().toISOString(),'PASS clean diff only notifies, checking restart and manual approval');
 },{folder});
 await deskTest(async({api,state,save})=>{
  const options=async()=>(await api('status')).bridgeOptions;
  assert((await options()).lastCheck.changed);assert((await state()).sourceAttention);
  const member=async()=> (await state()).rows.find(r=>r.external==='sindo:001/01');
  const preview=await api('bridge/refresh',{});
  await api('bridge/cancel',{ticket:preview.ticket});
  await api('bridge/apply',{ticket:preview.ticket},409);
  assert.equal((await member()).dharma,'정진');assert((await state()).sourceAttention);
  query("UPDATE sindo2 SET birum='확인 후 반영' WHERE rcode='01';");
  const fresh=await api('bridge/refresh',{});
  const {result}=await api('bridge/apply',{ticket:fresh.ticket,remember:true,minutes:5});
  assert.match(result.checkpoint,/-bridge-/);
  assert.equal((await member()).dharma,'확인 후 반영');assert(!(await state()).sourceAttention);
  assert(!(await options()).lastCheck);
  assert.equal((await options()).minutes,5);
  console.log(new Date().toISOString(),'PASS cancel, fresh preview and approved change, checking simultaneous edits');
  await save({...await member(),note:'로컬 변경'});
  query("UPDATE sindo2 SET bigo='서버 변경' WHERE rcode='01'; UPDATE haengsa SET misu=2000 WHERE hcode='16'; DELETE FROM haengsa WHERE hcode='17';");
  await until(async()=> (await options()).lastCheck?.conflict);
  assert.equal((await options()).lastCheck.collectionsPaused,2);
  assert((await api('copies')).some(x=>x.name.includes('-auto-')));
  assert.equal((await options()).minutes,0);
  assert.equal((await member()).note,'로컬 변경');
  assert.equal(query("SELECT bigo FROM sindo2 WHERE rcode='01';"),'서버 변경');
  const current=await state(),original=current.rows.filter(r=>r.category==='이전 행사');
  assert.equal(original.length,3);assert(original.every(r=>r.legacyDue===4000),'no unreviewed source edit was applied');
  assert.deepEqual(original.filter(x=>x.sourceHeld).map(x=>x.place).sort(),['16','17']);
  assert.equal((await api('office-check',{})).source.heldBalances,2);
  for(const r of current.rows.filter(x=>x.kind==='request')){
   await save({kind:'ledger',flow:'in',amount:1000,name:'간편 입금',day:current.today,requestId:r.id},
    {expectedDue:4000,requestRev:r.rev},r.place==='18'?200:409)
  }
  assert.equal((await state()).rows.filter(r=>r.kind==='ledger').length,1);
  // No manual pause. The conflict itself must turn off automatic checks across restarts.
  console.log(new Date().toISOString(),'PASS automatic pause when local and source records diverge');
 },{folder});
 await deskTest(async({api,state})=>{
  assert.equal((await api('status')).bridgeOptions.minutes,0);
  assert((await api('status')).bridgeOptions.lastCheck.conflict);assert((await state()).sourceAttention);
  assert.equal((await state()).rows.filter(x=>x.sourceHeld).length,2);
  assert.equal((await api('office-check',{})).source.reviewed,2);
  assert.equal((await api('bridge/refresh',{})).held,1);
  await api('bridge/forget',{});
  console.log('PASS missing and changed collections suspended, unchanged cashier payment accepted, paused state persisted, manual reconciliation available');
 },{folder});
});
