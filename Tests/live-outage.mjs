// Keep two Haeju processes open while only the disposable source is stopped.
import {withMaria} from './maria-fixture.mjs';
import {deskTest,upload,nonce} from './fixture.mjs';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const settings={lan:true};
let archive,final;
const password=nonce();
await deskTest(async main=>await deskTest(async desk=>{
 await main.api('network',{op:'start',address:'127.0.0.1'});
 const {ticket}=await main.api('network',{op:'invite',name:'모의 창구'});
 await desk.api('network',{op:'connect',data:ticket});await desk.state();
 const peer=(await main.api('status')).network.peers[0];
 let id,handle,copy,before;
 await withMaria(async({seed,dump})=>{
  seed(main.folder);
  const ini=path.join(main.folder,'fixture.ini');
  fs.writeFileSync(ini,fs.readFileSync(ini,'utf8').replace('[local]','[DB]'));
  const check=await main.api('bridge/check',{installed:true});
  const opened=await main.api('bridge/live-open',{ticket:check.offer.ticket,confirmRisk:true});id=opened.live.id;
  const view=await main.api('bridge/live-preview',{id});
  await main.api('bridge/apply',{ticket:view.ticket});
  await main.api('bridge/live-share',{id,desks:[peer.id],confirm:true});
  handle=(await desk.api('live-desk',{mode:'status'})).live.id;
  const match=await desk.api('live-desk',{id:handle,mode:'name',term:'연습구름'});
  assert.equal(match.groups[0].rows[0].mcode,'001');
  before=await desk.state();assert(!before.sourceAttention);assert.equal(before.rows.length,6);
  copy=dump(true);
 },{disableTls:true});
 const failure=await desk.api('live-desk',{id:handle,mode:'name',term:'연습구름'},503);
 assert(!failure.groups);assert(!/연습구름|127\.0\.0\.1|kg_test|kg_reader/.test(JSON.stringify(failure)));
 for(const d of [main,desk]){
  const state=await d.state();
  assert(state.sourceAttention);assert.equal(state.version,before.version);
  assert.deepEqual(state.rows,before.rows)
 }
 await main.api('bridge/live-preview',{id},503);
 const member=before.rows.find(r=>r.kind==='member'&&r.name==='연습구름');
 const operation=nonce();
 const payment={nonce:operation,id:member.id,rev:member.rev,mode:'join',day:before.today,category:'기도',name:'독립 접수',method:'현금',amount:8400,paid:8400};
 await desk.command('counter',payment);
 assert((await desk.command('counter',payment)).repeated);
 const p=await main.api('bridge/file',upload(copy,'backup.sql'));
 assert((await desk.state()).sourceAttention);
 await main.api('bridge/apply',{ticket:p.ticket,checkedDate:true,confirmMatches:true});
 assert(!(await main.api('status')).bridgeOptions.live);assert(!(await desk.api('live-desk',{mode:'status'})).live);
 await desk.api('live-desk',{id:handle,mode:'number',term:'001'},409);
 final=await main.state();assert(!final.sourceAttention);
 assert.equal(final.rows.filter(r=>r.kind==='member').length,2);
 assert.equal(final.rows.filter(r=>r.kind==='ledger').length,1);
 assert.equal(final.rows.find(r=>r.kind==='ledger').amount,8400);
 assert.deepEqual((await desk.state()).rows,final.rows);
 archive=await main.api('backup',{password},200,true);
 console.log('PASS lost live source at a desk, both warned, reviewed rows retained, new payment retried exactly once, verified export closed grants');
},{...settings,exe:process.env.HAEJU_ALT_DESK||process.env.EXE}),settings);
await deskTest(async d=>{
 const preview=await d.api('restore',upload(archive,'result.kdb',{password}));
 await d.api('restore',upload(archive,'result.kdb',{password,confirm:'yes',fingerprint:preview.fingerprint}));
 assert.deepEqual((await d.state()).rows,final.rows);
 const status=await d.api('status');
 assert(!status.bridgeOptions.live&&!status.bridgeOptions.saved&&!status.network.hosting);
 assert(!fs.existsSync(path.join(d.folder,'source.dpapi')));
 console.log('PASS encrypted backup after outage contains the reviewed book and payment, no live access or hosting');
});
