// Live lookup remains useful even if a full reviewed transfer is too large.
import {withMaria} from './maria-fixture.mjs';
import {deskTest,temp} from './fixture.mjs';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
await withMaria(async({seed,query})=>{
 const folder=temp('live-large-');seed(folder);
 const f=path.join(folder,'fixture.ini');
 fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace('[local]','[DB]'));
 query(`INSERT INTO suib(mcode,rcode,num,irum,nalja,keum,ghm)
  SELECT IF(seq>200000,'001','200'),'01',seq+100,'다른 연습','2025-01-02',seq,1 FROM seq_1_to_200030;
  CREATE INDEX household_date ON suib(mcode,nalja,num); ANALYZE TABLE suib;`);
 const count=()=>query("SELECT COUNT(*) FROM suib");
 assert.equal(count(),'200031');
 await deskTest(async({api,state})=>{
  const open=async scope=>{
   const {offer}=await api('bridge/check',{installed:true,scope});
   const {live,check}=await api('bridge/live-open',{ticket:offer.ticket,confirmRisk:true});
   assert(live,check.message);assert.equal(live.scope,scope);return live
  };
  const ask=(id,more,status=200)=>api('bridge/live-find',{id,...more},status);
  const family=async id=>{
   const hit=(await ask(id,{mode:'number',term:'001'})).groups[0].rows[0];assert.equal(hit.mcode,'001');
   return ask(id,{mode:'family',pick:hit.pick});
  };
  const ledger=detail=>detail.groups.find(g=>g.table==='suib');
  const due=detail=>detail.groups.find(g=>g.table==='haengsa').rows[0].misu;
  const before=await state(),full=await open('all');
  const page=ledger(await family(full.id));
  assert(page.more);assert.equal(page.rows.length,20);assert(page.rows.every(r=>r.mcode==='001'));
  assert.equal(page.rows[0].keum,'6000');assert.equal(page.rows[1].keum,'200030');
  const failed=await api('bridge/live-preview',{id:full.id},400);
  assert.match(failed.error,/20만/);assert(!failed.ticket);assert.deepEqual((await state()).rows,before.rows);
  query('UPDATE haengsa SET misu=1500');
  assert.equal(due(await family(full.id)),'1500');
  const annual=await open('year-2026');
  await ask(full.id,{mode:'name',term:'연습구름'},409);
  const current=ledger(await family(annual.id));
  assert(!current.more);assert.equal(current.rows.length,1);assert.equal(current.rows[0].keum,'6000');
  const desk=await open('desk');assert(!ledger(await family(desk.id)));
  const view=await api('bridge/live-preview',{id:desk.id});assert.equal(view.proof.due,'1500');assert.equal(view.proof.ledger,0);
  await api('bridge/apply',{ticket:view.ticket});
  const profile=await state();assert.equal(profile.rows.length,5);assert(!profile.rows.some(r=>r.kind==='ledger'));
  assert.equal(count(),'200031');
  console.log('PASS 200,031 source postings, bounded newest-first live history, no partial write from a full transfer, fresh lookup and narrower year or desk options');
 },{folder});
},{disableTls:true});
