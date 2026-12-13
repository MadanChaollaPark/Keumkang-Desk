// Change between installed live lookup, an offline export and a newly
// confirmed live connection without losing or duplicating a desk payment.
import {withMaria} from './maria-fixture.mjs';
import {deskTest,nonce,temp,upload} from './fixture.mjs';
import {gzipSync} from 'node:zlib';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';

await withMaria(async({seed,query,dump})=>{
 query('ALTER TABLE haengsa ADD COLUMN num int AUTO_INCREMENT PRIMARY KEY');
 const install=folder=>{
  seed(folder);const file=path.join(folder,'fixture.ini');
  fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('[local]','[DB]'));
 };
 const open=async d=>{
  const {offer}=await d.api('bridge/check',{installed:true});assert(offer.legacy);
  const {live,check}=await d.api('bridge/live-open',{ticket:offer.ticket,confirmRisk:true});
  assert(live,check.message);return live.id
 };
 let image,original,action,receipt;
 const password=nonce();
 const verify=async(d,due)=>{
  const s=await d.state();
  const posted=s.rows.filter(r=>r.kind==='ledger');
  assert.equal(posted.length,1);assert.equal(posted[0].amount,8300);
  assert.equal(s.rows.filter(r=>r.kind==='request').length,1);
  assert.equal(s.rows.find(r=>r.category==='이전 행사').legacyDue,due);
  assert.deepEqual(s.rows.map(r=>r.id).sort(),original);
  assert.deepEqual(await d.command('lookupCounter',{nonce:action.nonce}),receipt)
 };
 const folder=temp('return-live-');install(folder);
 await deskTest(async main=>await deskTest(async desk=>{
  const transfer=p=>main.api('bridge/apply',{ticket:p.ticket,checkedDate:true,confirmMatches:true,recheck:true});
  const first=await open(main);
  const start=await main.api('bridge/live-preview',{id:first});assert.equal(start.proof.due,'4000');
  await transfer(start);
  await main.api('network',{op:'start',address:'127.0.0.1'});
  const {ticket}=await main.api('network',{op:'invite',name:'대조 창구'});
  await desk.api('network',{op:'connect',data:ticket});
  const s=await desk.state(),member=s.rows.find(r=>r.name==='연습구름'&&r.kind==='member');
  const peer=(await main.api('status')).network.peers[0].id;
  const allow=id=>main.api('bridge/live-share',{id,desks:[peer],confirm:true});
  const access=async()=>(await desk.api('live-desk',{mode:'status'})).live?.id;
  await allow(first);const old=await access();assert(old);
  action={nonce:nonce(),id:member.id,rev:member.rev,mode:'join',day:s.today,category:'기도',name:'연습 접수',method:'현금',amount:8300,paid:8300};
  await desk.command('counter',action);
  receipt=await desk.command('lookupCounter',{nonce:action.nonce});
  original=(await main.state()).rows.map(r=>r.id).sort();
  await verify(main,4000);
  query('UPDATE haengsa SET misu=3700');
  const offline=await main.api('bridge/file',upload(gzipSync(dump(true)),'backup_연습.sql.gz'));
  assert.equal(offline.updated,1);assert.equal(offline.added+offline.absent+offline.held,0);
  await transfer(offline);
  assert(!await access());await main.api('bridge/live-preview',{id:first},409);
  await verify(desk,3700);
  query('UPDATE haengsa SET misu=2300');
  const again=await open(main);assert.notEqual(again,first);assert(!await access());
  await allow(again);const id=await access();assert(id&&id!==old);
  await desk.api('live-desk',{mode:'name',term:'연습구름',id:old},409);
  const hits=await desk.api('live-desk',{mode:'number',term:'001',id});
  const card=await desk.api('live-desk',{mode:'family',id,pick:hits.groups[0].rows[0].pick});
  assert.equal(card.groups.find(g=>g.table==='haengsa').rows[0].misu,'2300');
  await verify(desk,3700);
  const refresh=await main.api('bridge/live-preview',{id:again});
  assert.equal(refresh.updated,1);assert.equal(refresh.held+refresh.absent+refresh.added,0);
  await transfer(refresh);
  assert((await desk.command('counter',action)).repeated);
  await verify(main,2300);await verify(desk,2300);
  assert.equal(query('SELECT COUNT(*) FROM suib'),'1');assert.equal(query('SELECT keum FROM suib'),'6000');
  image=await main.api('backup',{password},200,true);
  console.log('PASS installed live to compressed SQL to newly approved live. Desk saw the current balance before review, stable IDs and exactly one local payment after retry');
 },{lan:true,exe:process.env.HAEJU_ALT_DESK||process.env.EXE}),{lan:true,folder});
 const spare=temp('return-spare-');install(spare);
 await deskTest(async d=>{
  const restore=extra=>d.api('restore',upload(image,'roundtrip.kdb',{password,...extra}));
  const proof=await restore();await restore({confirm:'yes',fingerprint:proof.fingerprint});
  await verify(d,2300);
  const status=await d.api('status');assert(!status.bridgeOptions.live&&!status.bridgeOptions.saved&&!status.network.hosting);
  const id=await open(d),review=await d.api('bridge/live-preview',{id});
  assert.equal(review.same,6);assert.equal(review.held+review.absent+review.added+review.updated,0);
  await verify(d,2300);
  console.log('PASS encrypted spare restored the same transaction history. Fresh approval compared the original source with no new changes');
 },{folder:spare,exe:process.env.HAEJU_ALT_DESK||process.env.EXE});
},{disableTls:true});
